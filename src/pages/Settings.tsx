import { Download, Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { RoutePreference } from '@/types/navigation';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { usePreferences } from '@/hooks/usePreferences';
import { cn } from '@/lib/utils';
import { UI_LANGUAGES } from '@/ui-v2/languages';
import { useUiV2Shell } from '@/ui-v2/ShellContext';
import { getLocaleSummary, LocaleUseIndicator, MessageText, useLocale } from '@/ui-v2/i18n';
import { getFeatureFlags, setFeatureFlagOverride } from '@/config/flags';
import { isSpeechRecognitionSupported, isSpeechSynthesisSupported, listSynthesisVoices } from '@/services/voiceRecognition';
import { VOICE_LANGUAGE_ORDER, getVoiceLanguage } from '@/engines/voice/languageRegistry';
import { useVoicePreferences } from '@/hooks/useVoicePreferences';
import {
  clearWrongPhraseReports,
  exportWrongPhraseReports,
  readWrongPhraseReports,
  WRONG_PHRASE_LIMIT,
} from '@/features/voice/nlu/wrongPhraseLog';

const routeOptions: Array<{ value: RoutePreference; label: string; description: string }> = [
  { value: 'fastest', label: 'Fastest', description: 'Shortest walking time across campus paths' },
  { value: 'avoid_stairs', label: 'Avoid stairs', description: 'Prefer lifts & ramps (step-free where verified)' },
  { value: 'avoid_lifts', label: 'Avoid lifts', description: 'Use staircases during peak class hours or outages' },
  { value: 'covered', label: 'Covered', description: 'Prefer covered walkways where verified' },
];

export default function SettingsPage() {
  const { prefs, setDefaultRoutePreference, setStepLengthMeters, setReducedMotion } = usePreferences();
  const { preferences: voicePreferences, update: updateVoicePreferences } = useVoicePreferences();
  const inUiV2Shell = useUiV2Shell();
  const { locale, setLocale, translate } = useLocale();
  const [voiceEnabled, setVoiceEnabled] = useState(() => getFeatureFlags().voice);
  const [walkModeEnabled, setWalkModeEnabled] = useState(() => getFeatureFlags().walk_mode);
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [wrongPhraseCount, setWrongPhraseCount] = useState(0);

  useEffect(() => {
    const loadVoices = () => setDeviceVoices(listSynthesisVoices());
    loadVoices();
    if (!isSpeechSynthesisSupported()) return;
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
  }, []);

  useEffect(() => {
    setWrongPhraseCount(readWrongPhraseReports().length);
  }, []);

  const exportWrongPhrases = () => {
    const payload = exportWrongPhraseReports();
    if (typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sjec-atlas-voice-phrase-reports.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const clearWrongPhrases = () => {
    clearWrongPhraseReports();
    setWrongPhraseCount(0);
  };

  const hasDeviceVoice = (code: (typeof VOICE_LANGUAGE_ORDER)[number]) =>
    deviceVoices.some((voice) => voice.lang.toLowerCase().startsWith(getVoiceLanguage(code).bcp47.split('-')[0]));

  return (
    <div className="mx-auto max-w-2xl p-4 space-y-5">
      <h1 className="text-xl font-bold text-ink-primary"><MessageText source={"Settings"} /></h1>

      {/* Appearance & Themes */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Theme &amp; Appearance"} /></h2>
          <p className="text-xs text-ink-muted"><MessageText source={"Pick a campus palette or switch between light, dark, and system mode."} /></p>
        </div>
        <ThemeToggle showPalettes />
      </Card>

      {inUiV2Shell && (
        <Card className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-ink-primary"><MessageText source="Preferred interface and directions language" /></h2>
            <p className="text-xs text-ink-muted"><MessageText source="This preference is used for the interface and campus directions. Untranslated interface text uses English." /></p>
          </div>
          <label className="sr-only" htmlFor="preferred-directions-language"><MessageText source="Preferred interface and directions language" /></label>
          <select
            id="preferred-directions-language"
            value={locale}
            onChange={(event) => {
              setLocale(event.currentTarget.value as typeof locale);
            }}
            className="atlas-v2-select"
          >
            {UI_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>{language.nativeName} · {translate(language.tier === 'stable' ? 'Stable' : 'Beta')}{getLocaleSummary(language.code).status === 'draft' ? ` · ${translate('Draft')}` : ''}{getLocaleSummary(language.code).status === 'not_started' ? ` · ${translate('Not translated yet')}` : ''}{getLocaleSummary(language.code).status === 'native_reviewed' ? ` · ${translate('Native reviewed')}` : ''}</option>
            ))}
          </select>
          <LocaleUseIndicator />
          <p className="text-xs text-ink-muted"><MessageText source="Tulu and Konkani interface text is awaiting native-speaker review." /></p>
          <p className="text-xs text-ink-muted"><MessageText source="Tulu and Konkani route instructions use English until native-reviewed wording is available." /></p>
        </Card>
      )}

      <Card className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source="Voice & speech" /></h2>
          <p className="text-xs text-ink-muted"><MessageText source="Voice is optional. Captions, typed search and touch controls always remain available." /></p>
        </div>
        <label className="flex items-center justify-between gap-4 rounded-lg bg-elevated/60 p-3">
          <span>
            <span className="block text-sm font-medium text-ink-primary"><MessageText source="Enable voice features" /></span>
            <span className="block text-xs text-ink-muted"><MessageText source="Turn on microphone search and spoken route instructions." /></span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={voiceEnabled}
            onChange={(event) => {
              const enabled = event.currentTarget.checked;
              setFeatureFlagOverride('voice', enabled);
              setVoiceEnabled(enabled);
            }}
            aria-label={translate('Enable voice features')}
            className="h-5 w-5 accent-atlas-accent"
          />
        </label>

        <label className="flex items-center justify-between gap-4 rounded-lg bg-elevated/60 p-3">
          <span>
            <span className="block text-sm font-medium text-ink-primary"><MessageText source="Enable Walk-with-me companion" /></span>
            <span className="block text-xs text-ink-muted"><MessageText source="Step-by-step guided walking with checkpoints, voice commands, and resume support." /></span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={walkModeEnabled}
            onChange={(event) => {
              const enabled = event.currentTarget.checked;
              setFeatureFlagOverride('walk_mode', enabled);
              setWalkModeEnabled(enabled);
            }}
            aria-label={translate('Enable Walk-with-me companion')}
            className="h-5 w-5 accent-atlas-accent"
          />
        </label>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-start gap-3 rounded-lg border border-subtle p-3 text-sm">
            <input type="checkbox" checked={voicePreferences.autoSpeakDirections} disabled={!voiceEnabled} onChange={(event) => updateVoicePreferences({ autoSpeakDirections: event.currentTarget.checked })} className="mt-0.5 accent-atlas-accent" />
            <span><span className="block font-medium text-ink-primary"><MessageText source="Speak each route step automatically" /></span><span className="block text-xs text-ink-muted"><MessageText source="Off by default. Captions stay visible while a step is spoken." /></span></span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-subtle p-3 text-sm">
            <input type="checkbox" checked={voicePreferences.captionsOnly} disabled={!voiceEnabled} onChange={(event) => updateVoicePreferences({ captionsOnly: event.currentTarget.checked })} className="mt-0.5 accent-atlas-accent" />
            <span><span className="block font-medium text-ink-primary"><MessageText source="Use captions instead of speech" /></span><span className="block text-xs text-ink-muted"><MessageText source="Useful with a screen reader or in a quiet area." /></span></span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-subtle p-3 text-sm">
            <input type="checkbox" checked={voicePreferences.hapticsEnabled} disabled={!voiceEnabled} onChange={(event) => updateVoicePreferences({ hapticsEnabled: event.currentTarget.checked })} className="mt-0.5 accent-atlas-accent" />
            <span><span className="block font-medium text-ink-primary"><MessageText source="Use haptic turn cues" /></span><span className="block text-xs text-ink-muted"><MessageText source="Left, right and arrival patterns work only on supported devices." /></span></span>
          </label>
          <label className="flex items-start gap-3 rounded-lg border border-subtle p-3 text-sm">
            <input type="checkbox" checked={voicePreferences.keepScreenAwake} disabled={!voiceEnabled} onChange={(event) => updateVoicePreferences({ keepScreenAwake: event.currentTarget.checked })} className="mt-0.5 accent-atlas-accent" />
            <span><span className="block font-medium text-ink-primary"><MessageText source="Keep screen awake during navigation" /></span><span className="block text-xs text-ink-muted"><MessageText source="Uses Screen Wake Lock only while an active route is open, where supported." /></span></span>
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="flex justify-between text-sm font-medium text-ink-primary"><MessageText source="Speech speed" /><span className="tabular-nums">{voicePreferences.speechRate.toFixed(2)}×</span></span>
          <input type="range" min="0.7" max="1.3" step="0.05" value={voicePreferences.speechRate} disabled={!voiceEnabled} onChange={(event) => updateVoicePreferences({ speechRate: Number(event.currentTarget.value) })} aria-label={translate('Speech speed')} className="w-full accent-atlas-accent" />
          <span className="flex justify-between text-[11px] text-ink-muted"><MessageText source="Slower" /><MessageText source="Faster" /></span>
        </label>

        <div className="rounded-lg border border-subtle p-3 text-xs leading-relaxed text-ink-secondary">
          <p><strong><MessageText source="Speech recognition" />:</strong> {isSpeechRecognitionSupported() ? <MessageText source="Available in this browser; language support is confirmed when requested." /> : <MessageText source="Not available in this browser. Type or tap a destination instead." />}</p>
          <p className="mt-1"><strong><MessageText source="Device speech voices" />:</strong> {isSpeechSynthesisSupported() ? <MessageText source="Listed per language below; availability depends on this device." /> : <MessageText source="Speech synthesis is not available in this browser." />}</p>
          <p className="mt-2 text-ink-muted"><MessageText source="Some browser recognition services may send audio to their provider. SJEC ATLAS does not receive or store microphone audio or transcripts. Browsers cannot reliably keep voice listening active with the screen locked." /></p>
          <p className="mt-1 text-ink-muted"><MessageText source="Offline, voice input uses typed search; spoken output requires an installed local device voice." /></p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {VOICE_LANGUAGE_ORDER.map((code) => {
            const language = getVoiceLanguage(code);
            const isBeta = code === 'tcy' || code === 'kok';
            return (
              <div key={code} className="rounded-lg border border-subtle p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-ink-primary">{language.nativeName} · {language.englishName}</span>
                  <span className="rounded-full bg-elevated px-2 py-0.5 text-[10px] text-ink-muted">{translate(isBeta ? 'Beta' : 'Stable')}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted"><strong><MessageText source="Input" />:</strong> {translate(language.recognitionAvailableInBrowsers ? 'Browser may accept this language; support is confirmed on first use.' : 'Browser recognition is not offered for this language yet.')}</p>
                <p className="mt-1 text-xs text-ink-muted"><strong><MessageText source="Output" />:</strong> {translate(hasDeviceVoice(code) ? 'Device speech voice installed.' : 'No matching device voice or reviewed audio pack; captions remain available.')}</p>
              </div>
            );
          })}
        </div>
        <Link to="/voice-recording" className="inline-flex min-h-10 items-center rounded-lg border border-subtle px-3 text-sm font-medium text-atlas-accent hover:bg-elevated"><MessageText source="Open local voice recorder" /></Link>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source="Voice phrase reports" /></h2>
          <p className="text-xs text-ink-muted"><MessageText source="Reports are stored only on this device. They contain transcripts, never audio." /></p>
        </div>
        <p className="text-sm text-ink-secondary">
          <strong className="tabular-nums">{wrongPhraseCount}</strong> / {WRONG_PHRASE_LIMIT} <MessageText source="Saved" />
        </p>
        {wrongPhraseCount === 0 ? (
          <p className="text-xs text-ink-muted"><MessageText source="No reports yet." /></p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportWrongPhrases} className="min-h-[44px]">
              <Download className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Export reports" />
            </Button>
            <Button variant="outline" size="sm" onClick={clearWrongPhrases} className="min-h-[44px]">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Clear reports" />
            </Button>
          </div>
        )}
      </Card>

      {/* Default Routing Preference */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Default Routing Preference"} /></h2>
          <p className="text-xs text-ink-muted"><MessageText source={"Pre-selected when opening campus directions."} /></p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={translate('Default routing preference')}>
          {routeOptions.map((opt) => {
            const active = prefs.defaultRoutePreference === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDefaultRoutePreference(opt.value)}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors min-h-[56px]',
                  active
                    ? 'border-atlas-accent bg-atlas-accent/10'
                    : 'border-subtle bg-elevated/50 hover:bg-elevated'
                )}
              >
                <div className="text-sm font-medium text-ink-primary">{translate(opt.label)}</div>
                <div className="text-xs text-ink-muted mt-0.5">{translate(opt.description)}</div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Step-Length Calibration Preview */}
      <Card className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Step Length Calibration"} /></h2>
          <p className="text-xs text-ink-muted">
            <MessageText source={"Used for optional indoor step-assisted walking estimation (default 0.70 m)."} /></p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            className="min-h-[44px] min-w-[44px]"
            aria-label={translate('Decrease step length')}
            onClick={() => setStepLengthMeters(prefs.stepLengthMeters - 0.05)}
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="tabular-nums text-base font-semibold text-ink-primary min-w-[72px] text-center">
            {prefs.stepLengthMeters.toFixed(2)} <MessageText source={"m"} /></span>
          <Button
            variant="outline"
            size="sm"
            className="min-h-[44px] min-w-[44px]"
            aria-label={translate('Increase step length')}
            onClick={() => setStepLengthMeters(prefs.stepLengthMeters + 0.05)}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {/* Accessibility */}
      <Card className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"Reduced Motion"} /></h2>
          <p className="text-xs text-ink-muted"><MessageText source={"Minimize animations and panel transitions."} /></p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.reducedMotion}
          aria-label={translate('Toggle reduced motion')}
          onClick={() => setReducedMotion(!prefs.reducedMotion)}
          className={cn(
            'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors',
            prefs.reducedMotion ? 'bg-atlas-accent' : 'bg-elevated border border-subtle'
          )}
        >
          <span
            className={cn(
              'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
              prefs.reducedMotion ? 'translate-x-6' : 'translate-x-1'
            )}
          />
        </button>
      </Card>

      {/* About & Data Sources */}
      <Card className="space-y-2.5">
        <h2 className="text-sm font-semibold text-ink-primary"><MessageText source={"About SJEC ATLAS & Data Sources"} /></h2>
        <p className="text-sm text-ink-secondary">
          <strong><MessageText source={"SJEC ATLAS"} /></strong> <MessageText source={"— Every corner of SJEC. One clear direction."} /></p>
        <p className="text-xs text-ink-muted">
          <MessageText source={"Campus map, indoor wayfinding, shop/menu discovery, and official department/staff directory for St Joseph Engineering College (SJEC), Mangaluru."} /></p>
        <div className="rounded-lg bg-elevated p-3 text-xs text-ink-secondary space-y-1">
          <p>
            <strong><MessageText source={"Truthfulness Policy:"} /></strong> <MessageText source={"Records marked"} afterSpace /><em><MessageText source={"Sample data"} /></em> <MessageText source={"or"} afterSpace /><em><MessageText source={"Needs review"} /></em> <MessageText source={"await physical campus survey or official verification. Unconfirmed prices, hours, and private staff numbers are never fabricated."} /></p>
          <p className="text-ink-muted">
            <MessageText source={"Version 0.1.0 · Phase 1 Sprint 1B"} /></p>
        </div>
      </Card>
    </div>
  );
}
