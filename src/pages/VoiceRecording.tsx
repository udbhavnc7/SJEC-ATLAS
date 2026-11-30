import { useEffect, useRef, useState } from 'react';
import { Download, Mic, MicOff, Trash2 } from 'lucide-react';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { MessageText } from '@/ui-v2/i18n';
import { VOICE_LANGUAGE_ORDER, getVoiceLanguage, type VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { getFeatureFlags } from '@/config/flags';

export default function VoiceRecordingPage() {
  const enabled = getFeatureFlags().voice;
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const [language, setLanguage] = useState<VoiceLanguageCode>('en');
  const [phraseId, setPhraseId] = useState('');
  const [phraseText, setPhraseText] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  const clearRecording = () => {
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    setAudioUrl(null);
    setFileName('');
    setError(null);
  };

  const startRecording = async () => {
    setError(null);
    clearRecording();
    if (!phraseId.trim() || !phraseText.trim()) {
      setError('Enter a clip ID and the exact phrase supplied by a native speaker first.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Local audio recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (!mountedRef.current) return;
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          setAudioUrl(url);
          const safeId = phraseId.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'clip';
          const extension = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
          setFileName(`${language}-${safeId}.${extension}`);
        } else {
          setError('The browser did not produce an audio recording. Try again.');
        }
        setRecording(false);
      };
      recorder.start();
      setRecording(true);
    } catch (cause) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (!mountedRef.current) return;
      const name = cause instanceof DOMException ? cause.name : '';
      setError(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Microphone access was not granted. Allow it in browser settings and try again.'
        : 'Could not access the microphone. Check its connection and try again.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  if (!enabled) {
    return <div className="mx-auto max-w-2xl p-4"><Card className="space-y-2"><h1 className="text-lg font-bold text-ink-primary"><MessageText source="Local voice recorder" /></h1><p className="text-sm text-ink-secondary"><MessageText source="Voice features are off. Enable them in Settings to open the local recorder." /></p></Card></div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold text-ink-primary"><MessageText source="Local voice recorder" /></h1>
        <p className="mt-1 text-sm text-ink-muted"><MessageText source="Record exact phrases provided by native speakers. Do not machine-translate or change their wording." /></p>
      </div>
      <Card className="space-y-4">
        <p className="rounded-lg bg-elevated/70 p-3 text-xs leading-relaxed text-ink-secondary"><MessageText source="Microphone access is requested only when you press Record. Audio stays in this page's memory; ATLAS does not upload or automatically save it. Download is an explicit save to this device. Clear the clip or leave this page to remove the in-memory preview." /></p>
        <label className="block space-y-1">
          <span className="text-sm font-medium text-ink-primary"><MessageText source="Recording language" /></span>
          <select value={language} onChange={(event) => setLanguage(event.currentTarget.value as VoiceLanguageCode)} disabled={recording} className="atlas-v2-select w-full">
            {VOICE_LANGUAGE_ORDER.map((code) => <option key={code} value={code}>{getVoiceLanguage(code).nativeName} · {getVoiceLanguage(code).englishName}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium text-ink-primary"><MessageText source="Clip ID" /></span>
          <input value={phraseId} onChange={(event) => setPhraseId(event.currentTarget.value)} disabled={recording} maxLength={80} placeholder="e.g. arrival.sanjosh" className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-sm text-ink-primary" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium text-ink-primary"><MessageText source="Exact phrase from the native speaker" /></span>
          <textarea value={phraseText} onChange={(event) => setPhraseText(event.currentTarget.value)} disabled={recording} rows={3} maxLength={500} className="w-full resize-y rounded-lg border border-subtle bg-surface px-3 py-2 text-sm text-ink-primary" />
        </label>
        <div className="flex flex-wrap gap-2">
          {recording ? (
            <Button variant="outline" className="border-rose-500/50 text-rose-700 dark:text-rose-200" onClick={stopRecording}><MicOff className="h-4 w-4" /><MessageText source="Stop recording" /></Button>
          ) : (
            <Button onClick={() => void startRecording()}><Mic className="h-4 w-4" /><MessageText source="Record" /></Button>
          )}
          {audioUrl && <a href={audioUrl} download={fileName} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-atlas-accent px-3 text-sm font-semibold text-white"><Download className="h-4 w-4" /><MessageText source="Download recording" /></a>}
          {audioUrl && <Button variant="outline" onClick={clearRecording}><Trash2 className="h-4 w-4" /><MessageText source="Clear clip" /></Button>}
        </div>
        {recording && <p className="text-xs text-rose-700 dark:text-rose-200" role="status"><MessageText source="Recording on this device…" /></p>}
        {audioUrl && <div className="space-y-2"><audio controls src={audioUrl} className="w-full" aria-label="Recorded voice clip preview" /><p className="text-xs text-ink-muted"><MessageText source="Preview ready" /> · {fileName}</p></div>}
        {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><MessageText source={error} /></p>}
      </Card>
    </div>
  );
}
