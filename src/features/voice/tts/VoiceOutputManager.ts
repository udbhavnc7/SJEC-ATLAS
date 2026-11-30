import { getVoiceLanguage, type VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import { findReviewedAudioClip, resolveVoiceAudioAsset } from '../audio/audioPackLoader';

export interface VoiceOutputRequest {
  text: string;
  language: VoiceLanguageCode;
  fallbackText?: string;
  fallbackLanguage?: VoiceLanguageCode;
  phraseKey?: string;
  rate?: number;
}

export interface VoiceOutputResult {
  status: 'device_voice' | 'audio_pack' | 'fallback_voice' | 'captions_only';
  spokenLanguage?: VoiceLanguageCode;
}

interface QueuedRequest {
  request: VoiceOutputRequest;
  epoch: number;
  resolve: (result: VoiceOutputResult) => void;
}

function clampRate(rate: number | undefined): number {
  return Math.max(0.7, Math.min(1.3, rate ?? 1));
}

function getVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

function getVoicesWhenReady(): Promise<SpeechSynthesisVoice[]> {
  const current = getVoices();
  if (current.length || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve(current);
  }
  return new Promise((resolve) => {
    const synthesis = window.speechSynthesis;
    let timeoutId = 0;
    const finish = () => {
      window.clearTimeout(timeoutId);
      synthesis.removeEventListener('voiceschanged', finish);
      resolve(getVoices());
    };
    timeoutId = window.setTimeout(finish, 700);
    synthesis.addEventListener('voiceschanged', finish, { once: true });
  });
}

function findVoice(language: VoiceLanguageCode, voices: SpeechSynthesisVoice[], localOnly = false): SpeechSynthesisVoice | undefined {
  const tag = getVoiceLanguage(language).bcp47.toLowerCase();
  const primary = tag.split('-')[0];
  const candidates = localOnly ? voices.filter((voice) => voice.localService === true) : voices;
  return candidates.find((voice) => voice.lang.toLowerCase() === tag)
    ?? candidates.find((voice) => voice.lang.toLowerCase().split('-')[0] === primary);
}

function speakWithDeviceVoice(
  text: string,
  language: VoiceLanguageCode,
  rate: number,
  voice?: SpeechSynthesisVoice,
  trackFinish?: (finish: ((spoken: boolean) => void) | null) => void
): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    let finishCurrent: ((spoken: boolean) => void) | null = null;
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = voice?.lang ?? getVoiceLanguage(language).bcp47;
      utterance.rate = clampRate(rate);
      if (voice) utterance.voice = voice;
      let settled = false;
      const finish = (spoken: boolean) => {
        if (settled) return;
        settled = true;
        trackFinish?.(null);
        resolve(spoken);
      };
      finishCurrent = finish;
      trackFinish?.(finish);
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      if (finishCurrent) finishCurrent(false);
      else resolve(false);
    }
  });
}

export class VoiceOutputManager {
  private queue: QueuedRequest[] = [];
  private isDraining = false;
  private epoch = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAudioResolve: ((played: boolean) => void) | null = null;
  private activeSpeechFinish: ((spoken: boolean) => void) | null = null;

  speak(request: VoiceOutputRequest): Promise<VoiceOutputResult> {
    const normalized = { ...request, text: request.text.trim(), rate: clampRate(request.rate) };
    if (!normalized.text) return Promise.resolve({ status: 'captions_only' });
    return new Promise((resolve) => {
      this.queue.push({ request: normalized, epoch: this.epoch, resolve });
      void this.drain();
    });
  }

  interrupt(): void {
    this.epoch += 1;
    for (const item of this.queue) item.resolve({ status: 'captions_only' });
    this.queue = [];
    this.activeSpeechFinish?.(false);
    this.activeSpeechFinish = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* Browser teardown is best-effort. */ }
    }
    this.activeAudio?.pause();
    this.activeAudio = null;
    this.activeAudioResolve?.(false);
    this.activeAudioResolve = null;
  }

  pause(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.pause(); } catch { /* Optional browser feature. */ }
    }
    this.activeAudio?.pause();
  }

  resume(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.resume(); } catch { /* Optional browser feature. */ }
    }
    void this.activeAudio?.play().catch(() => undefined);
  }

  private async drain(): Promise<void> {
    if (this.isDraining) return;
    this.isDraining = true;
    while (this.queue.length) {
      const item = this.queue.shift();
      if (!item) continue;
      if (item.epoch !== this.epoch) {
        item.resolve({ status: 'captions_only' });
        continue;
      }
      try {
        item.resolve(await this.perform(item.request, item.epoch));
      } catch {
        item.resolve({ status: 'captions_only' });
      }
    }
    this.isDraining = false;
  }

  private async perform(request: VoiceOutputRequest, epoch: number): Promise<VoiceOutputResult> {
    const voices = await getVoicesWhenReady();
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const requestedVoice = findVoice(request.language, voices, offline);
    if (requestedVoice && await speakWithDeviceVoice(
      request.text,
      request.language,
      request.rate ?? 1,
      requestedVoice,
      (finish) => { this.activeSpeechFinish = finish; }
    )) {
      return epoch === this.epoch
        ? { status: 'device_voice', spokenLanguage: request.language }
        : { status: 'captions_only' };
    }
    if (epoch !== this.epoch) return { status: 'captions_only' };

    if (await this.playReviewedClip(request.phraseKey, request.language, epoch)) {
      return epoch === this.epoch
        ? { status: 'audio_pack', spokenLanguage: request.language }
        : { status: 'captions_only' };
    }
    if (epoch !== this.epoch) return { status: 'captions_only' };

    const fallbackLanguage = request.fallbackLanguage ?? 'en';
    const fallbackVoice = findVoice(fallbackLanguage, voices, offline);
    if (request.fallbackText && fallbackVoice
      && await speakWithDeviceVoice(
        request.fallbackText,
        fallbackLanguage,
        request.rate ?? 1,
        fallbackVoice,
        (finish) => { this.activeSpeechFinish = finish; }
      )) {
      return epoch === this.epoch
        ? { status: 'fallback_voice', spokenLanguage: fallbackLanguage }
        : { status: 'captions_only' };
    }
    return { status: 'captions_only' };
  }

  private async playReviewedClip(
    phraseKey: string | undefined,
    language: VoiceLanguageCode,
    epoch: number
  ): Promise<boolean> {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
    const clip = await findReviewedAudioClip(phraseKey, language);
    if (!clip || epoch !== this.epoch) return false;
    return new Promise((resolve) => {
      const player = new Audio(resolveVoiceAudioAsset(clip.src));
      this.activeAudio = player;
      this.activeAudioResolve = resolve;
      player.onended = () => {
        if (this.activeAudio === player) {
          this.activeAudio = null;
          this.activeAudioResolve = null;
        }
        resolve(true);
      };
      player.onerror = () => {
        if (this.activeAudio === player) {
          this.activeAudio = null;
          this.activeAudioResolve = null;
        }
        resolve(false);
      };
      void player.play().catch(() => {
        if (this.activeAudio === player) {
          this.activeAudio = null;
          this.activeAudioResolve = null;
        }
        resolve(false);
      });
    });
  }
}

export const voiceOutputManager = new VoiceOutputManager();
