import { Route, X } from 'lucide-react';
import type { Floor, RouteNode } from '@/types/atlas';
import type { ComputedRoute, RoutePreference } from '@/types/navigation';
import { RoutePlannerBar } from './RoutePlannerBar';
import { DIRECTION_LANGUAGES, translateRouteInstruction, type DirectionLanguage } from '@/engines/routing/directionTranslations';

interface DestinationOption { id: string; label: string; aliases: string[] }

interface Props {
  nodes: RouteNode[];
  floors: Floor[];
  destinations: DestinationOption[];
  originId: string;
  destinationId: string;
  preference: RoutePreference;
  route: ComputedRoute | null;
  language: DirectionLanguage;
  onOriginChange: (id: string) => void;
  onDestinationChange: (id: string) => void;
  onPreferenceChange: (preference: RoutePreference) => void;
  onLanguageChange: (language: DirectionLanguage) => void;
  onUseMyLocation: () => void;
  onClose: () => void;
}

const copy: Record<DirectionLanguage, { title: string; steps: string; distance: string; minutes: string; floor: (label: string) => string; unavailable: string; survey: string; stairs: string; lift: string; language: string }> = {
  en: { title: 'Campus directions', steps: 'Step-by-step', distance: 'total', minutes: 'min walk', floor: (f) => f, unavailable: 'No connected mapped route is available for this destination yet.', survey: 'Some parts of this route still need an on-campus survey. Check campus signs as you walk.', stairs: 'Stairs', lift: 'Lift', language: 'Directions language' },
  hi: { title: 'कैंपस दिशा-निर्देश', steps: 'चरण-दर-चरण', distance: 'कुल', minutes: 'मिनट पैदल', floor: (f) => f, unavailable: 'इस स्थान के लिए अभी जुड़ा हुआ मार्ग उपलब्ध नहीं है।', survey: 'इस मार्ग के कुछ हिस्सों का परिसर में सर्वे बाकी है। चलते समय परिसर के संकेत देखें।', stairs: 'सीढ़ियाँ', lift: 'लिफ्ट', language: 'दिशा-निर्देश की भाषा' },
  kn: { title: 'ಕ್ಯಾಂಪಸ್ ದಾರಿಗಳು', steps: 'ಹಂತ ಹಂತದ ದಾರಿ', distance: 'ಒಟ್ಟು', minutes: 'ನಿಮಿಷ ನಡಿಗೆ', floor: (f) => f, unavailable: 'ಈ ಸ್ಥಳಕ್ಕೆ ಸಂಪರ್ಕಿತ ಮಾರ್ಗ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.', survey: 'ಈ ಮಾರ್ಗದ ಕೆಲವು ಭಾಗಗಳ ಸಮೀಕ್ಷೆ ಇನ್ನೂ ಆಗಿಲ್ಲ. ನಡೆಯುವಾಗ ಸೂಚನಾ ಫಲಕಗಳನ್ನು ಗಮನಿಸಿ.', stairs: 'ಮೆಟ್ಟಿಲು', lift: 'ಲಿಫ್ಟ್', language: 'ದಾರಿ ಸೂಚನೆಯ ಭಾಷೆ' },
  ml: { title: 'ക്യാമ്പസ് വഴികൾ', steps: 'ഓരോ ഘട്ടവും', distance: 'ആകെ', minutes: 'മിനിറ്റ് നടത്തം', floor: (f) => f, unavailable: 'ഈ സ്ഥലത്തേക്ക് ബന്ധിപ്പിച്ച വഴി ഇപ്പോൾ ലഭ്യമല്ല.', survey: 'ഈ വഴിയിലെ ചില ഭാഗങ്ങൾ ക്യാമ്പസിൽ സർവേ ചെയ്യേണ്ടതുണ്ട്. നടക്കുമ്പോൾ അടയാളങ്ങൾ ശ്രദ്ധിക്കുക.', stairs: 'പടികൾ', lift: 'ലിഫ്റ്റ്', language: 'ദിശാ നിർദ്ദേശങ്ങളുടെ ഭാഷ' },
  kok: { title: 'कॅम्पसाचो रस्तो', steps: 'पावलां-पावलांनी', distance: 'एकूण', minutes: 'मिनटां चलप', floor: (f) => f, unavailable: 'ह्या सुवातेर जोडिल्लो रस्तो अजून उपलब्ध ना.', survey: 'ह्या रस्त्याचो कांय भाग अजून सर्वे करपाक जाय. चलताना कॅम्पसाचीं चिन्हां पळयात.', stairs: 'जिणे', lift: 'लिफ्ट', language: 'दिशा भाषेची निवड' },
  tcy: { title: 'ಕ್ಯಾಂಪಸ್ ದಾರಿ', steps: 'ಒಂಜಿ ಒಂಜಿ ಹೆಜ್ಜೆ', distance: 'ಮಾತ', minutes: 'ನಡತ್ ನಿಮಿಷ', floor: (f) => f, unavailable: 'ಈ ಜಾಗೊಗು ಸಂಪರ್ಕದ ದಾರಿ ಇನಿ ಲಭ್ಯ ಇಜ್ಜಿ.', survey: 'ಈ ದಾರಿದ ಕೆಲ ಭಾಗೊಲೆ ಸರ್ವೇ ಮಲ್ಪುಲೆ ಬಾಕಿ ಉಂಡು. ನಡಪುನಗ ಸೂಚನಾ ಫಲಕಲೆ ಗಮನಿಸಲೆ.', stairs: 'ಮೆಟ್ಟಿಲು', lift: 'ಲಿಫ್ಟ್', language: 'ದಾರಿ ಸೂಚನೆದ ಬಾಸೆ' },
};

export function MapDirectionsPanel({
  nodes, floors, destinations, originId, destinationId, preference, route, language,
  onOriginChange, onDestinationChange, onPreferenceChange, onLanguageChange,
  onUseMyLocation, onClose,
}: Props) {
  const text = copy[language];
  const floorLabels = new Map(floors.map((floor) => [floor.id, floor.shortLabel || floor.label]));
  const hasCoveredEdges = route?.edges.some((edge) => edge.covered) ?? false;

  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={text.title}>
      <header className="flex items-center justify-between gap-3 border-b border-subtle px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-atlas-accent/10 text-atlas-accent"><Route className="h-4 w-4" /></span>
          <h2 className="truncate text-sm font-bold text-ink-primary">{text.title}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor="directions-language">{text.language}</label>
          <select id="directions-language" aria-label={text.language} value={language} onChange={(event) => onLanguageChange(event.target.value as DirectionLanguage)} className="min-h-9 max-w-28 rounded-lg border border-subtle bg-surface px-2 text-xs text-ink-primary">
            {DIRECTION_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
          </select>
          <button type="button" aria-label="Close directions" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-elevated"><X className="h-4 w-4" /></button>
        </div>
      </header>

      <div className="shrink-0 border-b border-subtle px-3 py-3">
        <RoutePlannerBar
          nodes={nodes}
          destinationOptions={destinations}
          originId={originId}
          destinationId={destinationId}
          preference={preference}
          language={language}
          hasCoveredEdges={hasCoveredEdges}
          onChangeOrigin={onOriginChange}
          onChangeDestination={onDestinationChange}
          onSwap={() => { onOriginChange(destinationId); onDestinationChange(originId); }}
          onChangePreference={onPreferenceChange}
          onUseMyLocation={onUseMyLocation}
        />
      </div>

      {!route || route.status !== 'ok' ? (
        <p role="status" className="m-4 rounded-xl bg-elevated/70 p-3 text-sm text-ink-secondary">{text.unavailable}</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-2xl font-bold tabular-nums text-ink-primary">{route.totalDistanceMeters} m</p>
              <p className="text-[11px] text-ink-muted">{text.distance} · {route.estimatedWalkMinutes ?? '—'} {text.minutes}</p>
            </div>
            <span className="rounded-full bg-atlas-accent/10 px-2.5 py-1 text-[11px] font-semibold text-atlas-accent">{route.steps.length} {text.steps}</span>
          </div>
          {route.hasUnverifiedSegments && <p className="mb-3 rounded-lg border border-amber-300/60 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">{text.survey}</p>}
          <ol className="space-y-2">
            {route.steps.map((step) => (
              <li key={step.index} className="flex items-start gap-3 rounded-xl border border-subtle bg-surface p-3 shadow-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-atlas-accent/10 text-sm font-bold text-atlas-accent">{step.index}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-relaxed text-ink-primary">{translateRouteInstruction(step, language)}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    <span>{step.distanceMeters} m</span>
                    {step.floorId && <span>· {text.floor(floorLabels.get(step.floorId) ?? '')}</span>}
                    {step.transitionType === 'floor_change' && <span className="rounded-full bg-elevated px-2 py-0.5">{step.instruction.toLowerCase().includes('stairs') ? text.stairs : text.lift}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
