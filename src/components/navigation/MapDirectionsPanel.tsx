import { useEffect, useState } from 'react';
import { Footprints, Route, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { isFeatureEnabled } from '@/config/flags';
import type { Floor, RouteNode } from '@/types/atlas';
import type { ComputedRoute, RoutePreference } from '@/types/navigation';
import { RoutePlannerBar } from './RoutePlannerBar';
import { DIRECTION_LANGUAGES, getDirectionLanguageInUse, translateRouteInstruction, type DirectionLanguage, type ReviewedDirectionLanguage } from '@/engines/routing/directionTranslations';
import { buildIndoorRouteOverlays, type IndoorRouteOverlay } from '@/engines/mapping/routeOverlay';
import { resolvePublicAssetUrl } from '@/lib/utils';
import { MessageText, useLocale } from '@/ui-v2/i18n';
import { formatRouteNumber } from '@/engines/routing/localizer';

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

const copy: Record<ReviewedDirectionLanguage, { title: string; steps: string; distance: string; minutes: string; floor: (label: string) => string; unavailable: string; survey: string; stairs: string; lift: string; language: string; floorMap: string; translationStatus: string }> = {
  en: { title: 'Campus directions', steps: 'Step-by-step', distance: 'total', minutes: 'min walk', floor: (f) => f, unavailable: 'No connected mapped route is available for this destination yet.', survey: 'Some parts of this route still need an on-campus survey. Check campus signs as you walk.', stairs: 'Stairs', lift: 'Lift', language: 'Directions language', floorMap: 'Indoor floor route', translationStatus: 'Draft route text · verify with campus staff.' },
  hi: { title: 'कैंपस दिशा-निर्देश', steps: 'चरण-दर-चरण', distance: 'कुल', minutes: 'मिनट पैदल', floor: (f) => f, unavailable: 'इस स्थान के लिए अभी जुड़ा हुआ मार्ग उपलब्ध नहीं है।', survey: 'इस मार्ग के कुछ हिस्सों का परिसर में सर्वे बाकी है। चलते समय परिसर के संकेत देखें।', stairs: 'सीढ़ियाँ', lift: 'लिफ्ट', language: 'दिशा-निर्देश की भाषा', floorMap: 'अंदरूनी मंज़िल का मार्ग', translationStatus: 'मार्ग अनुवाद प्रारूप में है · परिसर के कर्मचारियों से पुष्टि करें।' },
  kn: { title: 'ಕ್ಯಾಂಪಸ್ ದಾರಿಗಳು', steps: 'ಹಂತ ಹಂತದ ದಾರಿ', distance: 'ಒಟ್ಟು', minutes: 'ನಿಮಿಷ ನಡಿಗೆ', floor: (f) => f, unavailable: 'ಈ ಸ್ಥಳಕ್ಕೆ ಸಂಪರ್ಕಿತ ಮಾರ್ಗ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.', survey: 'ಈ ಮಾರ್ಗದ ಕೆಲವು ಭಾಗಗಳ ಸಮೀಕ್ಷೆ ಇನ್ನೂ ಆಗಿಲ್ಲ. ನಡೆಯುವಾಗ ಸೂಚನಾ ಫಲಕಗಳನ್ನು ಗಮನಿಸಿ.', stairs: 'ಮೆಟ್ಟಿಲು', lift: 'ಲಿಫ್ಟ್', language: 'ದಾರಿ ಸೂಚನೆಯ ಭಾಷೆ', floorMap: 'ಒಳಾಂಗಣ ಮಹಡಿಯ ದಾರಿ', translationStatus: 'ದಾರಿ ಅನುವಾದ ಕರಡು · ಕ್ಯಾಂಪಸ್ ಸಿಬ್ಬಂದಿಯಿಂದ ದೃಢಪಡಿಸಿ.' },
  ml: { title: 'ക്യാമ്പസ് വഴികൾ', steps: 'ഓരോ ഘട്ടവും', distance: 'ആകെ', minutes: 'മിനിറ്റ് നടത്തം', floor: (f) => f, unavailable: 'ഈ സ്ഥലത്തേക്ക് ബന്ധിപ്പിച്ച വഴി ഇപ്പോൾ ലഭ്യമല്ല.', survey: 'ഈ വഴിയിലെ ചില ഭാഗങ്ങൾ ക്യാമ്പസിൽ സർവേ ചെയ്യേണ്ടതുണ്ട്. നടക്കുമ്പോൾ അടയാളങ്ങൾ ശ്രദ്ധിക്കുക.', stairs: 'പടികൾ', lift: 'ലിഫ്റ്റ്', language: 'ദിശാ നിർദ്ദേശങ്ങളുടെ ഭാഷ', floorMap: 'അകത്തെ നിലയിലേക്കുള്ള വഴി', translationStatus: 'വഴി വിവർത്തനം കരടിലാണ് · ക്യാമ്പസ് ജീവനക്കാരുമായി സ്ഥിരീകരിക്കുക.' },
};

function IndoorFloorRoutePreview({ floor, overlay }: { floor: Floor; overlay: IndoorRouteOverlay }) {
  const [svgMarkup, setSvgMarkup] = useState('');
  useEffect(() => {
    let cancelled = false;
    fetch(resolvePublicAssetUrl(floor.svgAssetPath ?? ''))
      .then((response) => response.ok ? response.text() : '')
      .then((markup) => {
        if (cancelled || !markup) return;
        const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
        parsed.setAttribute('width', '100%');
        parsed.setAttribute('height', '100%');
        setSvgMarkup(parsed.outerHTML);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [floor.svgAssetPath]);

  const viewBox = floor.svgViewBox ? `0 0 ${floor.svgViewBox.width} ${floor.svgViewBox.height}` : '0 0 400 500';
  const points = overlay.points.map((point) => `${point.x},${point.y}`).join(' ');
  const start = overlay.points[0];
  const end = overlay.points.at(-1);

  return (
    <div className="overflow-hidden rounded-xl border border-subtle bg-white shadow-sm">
      <div className="px-3 py-2 text-xs font-semibold text-ink-primary">{floor.label}</div>
      <div className="relative w-full bg-slate-50" style={{ aspectRatio: `${floor.svgViewBox?.width ?? 400}/${floor.svgViewBox?.height ?? 500}` }}>
        {svgMarkup && <div className="absolute inset-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svgMarkup }} />}
        {overlay.points.length > 0 && <svg aria-label={`${floor.label} indoor route`} className="absolute inset-0 h-full w-full" viewBox={viewBox} preserveAspectRatio="none">
          {overlay.points.length > 1 && <>
            <polyline points={points} fill="none" stroke="#fff" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points={points} fill="none" stroke="#e11d48" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            {start && <circle cx={start.x} cy={start.y} r="9" fill="#22c55e" stroke="#fff" strokeWidth="3" />}
            {end && <circle cx={end.x} cy={end.y} r="9" fill="#e11d48" stroke="#fff" strokeWidth="3" />}
          </>}
          {overlay.points.length === 1 && start && <circle cx={start.x} cy={start.y} r="9" fill="#0ea5e9" stroke="#fff" strokeWidth="3" />}
        </svg>}
      </div>
    </div>
  );
}

export function MapDirectionsPanel({
  nodes, floors, destinations, originId, destinationId, preference, route, language,
  onOriginChange, onDestinationChange, onPreferenceChange, onLanguageChange,
  onUseMyLocation, onClose,
}: Props) {
  const location = useLocation();
  const walkModeEnabled = isFeatureEnabled('walk_mode', location.search);
  const walkParams = new URLSearchParams({
    from: originId,
    to: destinationId,
    mode: preference,
  });
  for (const flag of new URLSearchParams(location.search).getAll('flags')) {
    walkParams.append('flags', flag);
  }
  const walkHref = `/walk?${walkParams.toString()}`;
  const { locale: interfaceLocale } = useLocale();
  const actualLanguage = getDirectionLanguageInUse(language);
  const text = copy[actualLanguage];
  const isEnglishReviewFallback = language === 'tcy' || language === 'kok'
    || (language === 'en' && (interfaceLocale === 'tcy' || interfaceLocale === 'kok'));
  const floorLabels = new Map(floors.map((floor) => [floor.id, floor.shortLabel || floor.label]));
  const hasCoveredEdges = route?.edges.some((edge) => edge.covered) ?? false;
  const indoorRouteMaps = route?.status === 'ok'
    ? buildIndoorRouteOverlays(route, nodes).filter((overlay) => overlay.points.length > 0)
    : [];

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

      {isEnglishReviewFallback ? (
        <p role="status" className="border-b border-subtle bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
          <MessageText source={'This language has no native-reviewed route instructions yet. Showing English instructions.'} />
        </p>
      ) : language !== 'en' ? (
        <p role="status" className="border-b border-subtle bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">{text.translationStatus}</p>
      ) : null}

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
              <p className="text-2xl font-bold tabular-nums text-ink-primary">{route.totalDistanceMeters} <MessageText source={"m"} /></p>
              <p className="text-[11px] text-ink-muted">{text.distance} · {route.estimatedWalkMinutes ?? '—'} {text.minutes}</p>
            </div>
            <span className="rounded-full bg-atlas-accent/10 px-2.5 py-1 text-[11px] font-semibold text-atlas-accent">{route.steps.length} {text.steps}</span>
          </div>
          {walkModeEnabled && (
            <Link
              to={walkHref}
              className="mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-atlas-accent px-4 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              <Footprints className="h-4 w-4" aria-hidden="true" />
              <MessageText source="Walk with me" />
            </Link>
          )}
          {route.hasUnverifiedSegments && <p className="mb-3 rounded-lg border border-amber-300/60 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">{text.survey}</p>}
          {indoorRouteMaps.length > 0 && <section className="mb-4 space-y-2">
            <h3 className="text-xs font-bold text-ink-primary">{text.floorMap}</h3>
            {indoorRouteMaps.map((overlay) => {
              const floor = floors.find((item) => item.id === overlay.floorId);
              return floor ? <IndoorFloorRoutePreview key={overlay.floorId} floor={floor} overlay={overlay} /> : null;
            })}
          </section>}
          <ol className="space-y-2">
            {route.steps.map((step) => (
              <li key={step.index} className="flex items-start gap-3 rounded-xl border border-subtle bg-surface p-3 shadow-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-atlas-accent/10 text-sm font-bold text-atlas-accent">{step.index}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-relaxed text-ink-primary">{translateRouteInstruction(step, language)}</p>
                  {step.maneuver?.confidence === 'low' && <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300"><MessageText source={'Connector direction is not fully surveyed. Follow the floor signs.'} /></p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    {(() => {
                      const distance = step.maneuver ? step.maneuver.distanceMeters : step.distanceMeters;
                      return distance && distance > 0
                        ? <span>{formatRouteNumber(distance, language)} <MessageText source={"m"} /></span>
                        : null;
                    })()}
                    {step.floorId && <span>· {text.floor(floorLabels.get(step.floorId) ?? '')}</span>}
                    {step.transitionType === 'floor_change' && <span className="rounded-full bg-elevated px-2 py-0.5">{step.connectionType === 'stairs' ? text.stairs : text.lift}</span>}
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
