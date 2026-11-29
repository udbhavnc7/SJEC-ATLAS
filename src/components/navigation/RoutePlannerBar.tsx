import { ArrowUpDown, MapPin, Flag, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import type { RouteNode } from '@/types/atlas';
import type { RoutePreference } from '@/types/navigation';
import { cn } from '@/lib/utils';
import type { DirectionLanguage } from '@/engines/routing/directionTranslations';

interface Props {
  nodes: RouteNode[];
  destinationOptions: Array<{ id: string; label: string; aliases: string[] }>;
  originId: string;
  destinationId: string;
  preference: RoutePreference;
  language?: DirectionLanguage;
  hasCoveredEdges: boolean;
  onChangeOrigin: (nodeId: string) => void;
  onChangeDestination: (nodeId: string) => void;
  onSwap: () => void;
  onChangePreference: (pref: RoutePreference) => void;
  onUseMyLocation: () => void;
}

const labels: Record<DirectionLanguage, {
  origin: string; destination: string; swap: string; location: string; destinationPlaceholder: string;
  fastest: string; noStairs: string; noLifts: string; covered: string; noMatch: (query: string) => string;
  preference: string; preferenceHint: string; unsurveyed: string; from: string;
}> = {
  en: { origin: 'Starting point', destination: 'Destination', swap: 'Swap origin and destination', location: 'Use my current location', destinationPlaceholder: 'Search rooms, offices, buildings…', fastest: 'Fastest', noStairs: 'Avoid stairs', noLifts: 'Avoid lifts', covered: 'Covered', noMatch: (q) => `No mapped room or office matches “${q}”.`, preference: 'Route preference', preferenceHint: 'Avoid stairs prefers a lift; Avoid lifts prefers stairs when those routes are mapped.', unsurveyed: 'unsurveyed', from: 'From' },
  hi: { origin: 'शुरुआती स्थान', destination: 'मंज़िल', swap: 'शुरुआत और मंज़िल बदलें', location: 'मेरी वर्तमान जगह लें', destinationPlaceholder: 'कमरा, कार्यालय या भवन खोजें…', fastest: 'सबसे तेज़', noStairs: 'सीढ़ियाँ न लें', noLifts: 'लिफ्ट न लें', covered: 'ढका हुआ', noMatch: (q) => `“${q}” के लिए मैप किया गया कमरा या कार्यालय नहीं मिला।`, preference: 'मार्ग विकल्प', preferenceHint: 'सीढ़ियाँ न लेने पर लिफ्ट को और लिफ्ट न लेने पर सीढ़ियों को प्राथमिकता मिलेगी, यदि मार्ग मैप है।', unsurveyed: 'जाँच बाकी', from: 'यहाँ से' },
  kn: { origin: 'ಆರಂಭದ ಸ್ಥಳ', destination: 'ಗಮ್ಯಸ್ಥಾನ', swap: 'ಆರಂಭ ಮತ್ತು ಗಮ್ಯಸ್ಥಾನ ಬದಲಿಸಿ', location: 'ನನ್ನ ಈಗಿನ ಸ್ಥಳ ಬಳಸಿ', destinationPlaceholder: 'ಕೊಠಡಿ, ಕಚೇರಿ ಅಥವಾ ಕಟ್ಟಡ ಹುಡುಕಿ…', fastest: 'ಅತಿ ವೇಗ', noStairs: 'ಮೆಟ್ಟಿಲು ಬೇಡ', noLifts: 'ಲಿಫ್ಟ್ ಬೇಡ', covered: 'ಮುಚ್ಚಿದ ದಾರಿ', noMatch: (q) => `“${q}”ಗೆ ಮ್ಯಾಪ್ ಮಾಡಿದ ಕೊಠಡಿ ಅಥವಾ ಕಚೇರಿ ಸಿಗಲಿಲ್ಲ.`, preference: 'ಮಾರ್ಗದ ಆಯ್ಕೆ', preferenceHint: 'ಮೆಟ್ಟಿಲು ಬೇಡ ಎಂದರೆ ಲಿಫ್ಟ್‌ಗೆ; ಲಿಫ್ಟ್ ಬೇಡ ಎಂದರೆ ಮೆಟ್ಟಿಲಿಗೆ ಆದ್ಯತೆ, ಆ ದಾರಿ ಮ್ಯಾಪ್ ಆಗಿದ್ದರೆ.', unsurveyed: 'ಸರ್ವೇ ಬಾಕಿ', from: 'ಇಲ್ಲಿಂದ' },
  ml: { origin: 'തുടങ്ങുന്ന സ്ഥലം', destination: 'ലക്ഷ്യസ്ഥലം', swap: 'തുടക്കവും ലക്ഷ്യവും മാറ്റുക', location: 'എന്റെ ഇപ്പോഴത്തെ സ്ഥലം ഉപയോഗിക്കുക', destinationPlaceholder: 'മുറി, ഓഫീസ്, കെട്ടിടം തിരയുക…', fastest: 'വേഗമേറിയത്', noStairs: 'പടികൾ ഒഴിവാക്കുക', noLifts: 'ലിഫ്റ്റ് ഒഴിവാക്കുക', covered: 'മേൽക്കൂരയുള്ള വഴി', noMatch: (q) => `“${q}” എന്ന പേരിൽ മാപ്പ് ചെയ്ത മുറിയോ ഓഫീസോ ഇല്ല.`, preference: 'വഴി തിരഞ്ഞെടുപ്പ്', preferenceHint: 'പടികൾ ഒഴിവാക്കുമ്പോൾ ലിഫ്റ്റിനും ലിഫ്റ്റ് ഒഴിവാക്കുമ്പോൾ പടികൾക്കും മുൻഗണന; ആ വഴികൾ മാപ്പ് ചെയ്തിട്ടുണ്ടെങ്കിൽ.', unsurveyed: 'പരിശോധിച്ചിട്ടില്ല', from: 'ഇവിടെ നിന്ന്' },
  kok: { origin: 'सुरवातीची सुवात', destination: 'पावपाची सुवात', swap: 'सुरवात आनी ध्येय बदलात', location: 'म्हजी आतांची सुवात वापरात', destinationPlaceholder: 'खोली, ऑफिस वा इमारत सोदात…', fastest: 'वेगवान', noStairs: 'जिणे टाळात', noLifts: 'लिफ्ट टाळात', covered: 'झाकिल्लो रस्तो', noMatch: (q) => `“${q}” खातीर मॅप केल्ली खोली वा ऑफिस मेळ्ळें ना.`, preference: 'रस्त्याची पसंत', preferenceHint: 'जिणे टाळताना लिफ्ट, लिफ्ट टाळताना जिण्यांक प्राधान्य; तो रस्तो मॅप आसल्यार.', unsurveyed: 'तपासणी बाकी', from: 'हांगासावन' },
  tcy: { origin: 'ಸುರುತಿನ ಜಾಗ', destination: 'ಪೋಯಿನ ಜಾಗ', swap: 'ಸುರುತಿನ ಆನಿ ಗುರಿ ಜಾಗಲೆ ಬದಲ್ ಮಲ್ಪುಲೆ', location: 'ಈಗಿನ ಜಾಗನ್ ಬಳಕೆ ಮಲ್ಪುಲೆ', destinationPlaceholder: 'ರೂಂ, ಆಫೀಸ್, ಬಿಲ್ಡಿಂಗ್ ಹುಡುಕುಲೆ…', fastest: 'ಬೇಗದ', noStairs: 'ಮೆಟ್ಟಿಲು ಬೇಡ', noLifts: 'ಲಿಫ್ಟ್ ಬೇಡ', covered: 'ಮುಚ್ಚಿದ ದಾರಿ', noMatch: (q) => `“${q}”ಗ್ ಮ್ಯಾಪ್ ಮಲ್ತಿನ ರೂಂ ಬತ್ತ್ ಆಫೀಸ್ ದೆತಿಜ್ಜಿ.`, preference: 'ದಾರಿದ ಆಯ್ಕೆ', preferenceHint: 'ಮೆಟ್ಟಿಲು ಬೇಡ ಅಂದ್ ಲಿಫ್ಟ್‌ಗ್, ಲಿಫ್ಟ್ ಬೇಡ ಅಂದ್ ಮೆಟ್ಟಿಲುಗ್ ಆದ್ಯತೆ; ಆ ದಾರಿ ಮ್ಯಾಪ್ ಮಲ್ತ್ ಇತ್ತಾಂಡ.', unsurveyed: 'ಸರ್ವೇ ಬಾಕಿ', from: 'ಇಂದ್' },
};

export function RoutePlannerBar({
  nodes,
  destinationOptions,
  originId,
  destinationId,
  preference,
  language = 'en',
  hasCoveredEdges,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onChangePreference,
  onUseMyLocation,
}: Props) {
  const text = labels[language];
  const prefChips: Array<{ value: RoutePreference; label: string }> = [
    { value: 'fastest', label: text.fastest },
    { value: 'avoid_stairs', label: text.noStairs },
    { value: 'avoid_lifts', label: text.noLifts },
    { value: 'covered', label: text.covered },
  ];
  const [destinationQuery, setDestinationQuery] = useState('');
  const destinationLabel = destinationOptions.find((option) => option.id === destinationId)?.label ?? '';
  const matches = destinationOptions.filter((option) =>
    [option.label, ...option.aliases].some((term) => term.toLowerCase().includes(destinationQuery.toLowerCase()))
  );
  const updateDestinationQuery = (value: string) => {
    setDestinationQuery(value);
    const query = value.trim().toLowerCase();
    const exact = destinationOptions.find((option) => option.id === value || [option.label, ...option.aliases].some((term) => term.toLowerCase() === query));
    const byAlias = query ? destinationOptions.find((option) => [option.label, ...option.aliases].some((term) => term.toLowerCase().includes(query))) : undefined;
    if (exact || byAlias) onChangeDestination((exact || byAlias)!.id);
    else onChangeDestination('');
  };
  return (
    <div className="space-y-3 rounded-card border border-subtle bg-surface p-3.5 shadow-sm">
      <div className="flex items-stretch gap-2">
        <div className="flex-1 space-y-2 min-w-0">
          {/* Origin */}
          <div className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 pl-3 pr-1 min-h-[44px]">
            <MapPin className="h-4 w-4 text-atlas-confirmed shrink-0" />
            <label className="sr-only" htmlFor="route-origin">{text.origin}</label>
            <select id="route-origin" aria-label="Starting point" value={originId} onChange={(e) => onChangeOrigin(e.target.value)} className="w-full bg-transparent text-sm text-ink-primary focus:outline-none truncate">
              {nodes.map((n) => <option key={n.id} value={n.id} className="bg-surface text-ink-primary">{text.from}: {n.label}</option>)}
            </select>
            <button type="button" onClick={onUseMyLocation} aria-label={text.location} title={text.location} className="rounded-md p-2 text-atlas-accent hover:bg-surface"><LocateFixed className="h-4 w-4" /></button>
          </div>

          {/* Destination */}
          <label className="flex items-center gap-2 rounded-lg border border-subtle bg-elevated/60 px-3 min-h-[44px]">
            <Flag className="h-4 w-4 text-atlas-accent shrink-0" />
            <span className="sr-only">{text.destination}</span>
            <input aria-label={text.destination} list="route-destinations" value={destinationQuery || destinationLabel} onChange={(e) => updateDestinationQuery(e.target.value)} placeholder={text.destinationPlaceholder} className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none truncate" />
            <datalist id="route-destinations">{(destinationQuery ? matches : destinationOptions).map((option) => <option key={option.id} value={option.label} />)}</datalist>
          </label>
      {destinationQuery.trim() && matches.length === 0 && <p className="px-2 text-xs text-amber-700 dark:text-amber-300">{text.noMatch(destinationQuery)}</p>}
        </div>

        {/* Swap button */}
        <button
          type="button"
          onClick={onSwap}
          aria-label={text.swap}
          className="flex w-11 shrink-0 items-center justify-center rounded-lg border border-subtle bg-elevated hover:bg-surface text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <ArrowUpDown className="h-4 w-4" />
        </button>
      </div>

      {/* Preference Chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-hide" role="group" aria-label={text.preference}>
        {prefChips.map((chip) => {
          const disabled = chip.value === 'covered' && !hasCoveredEdges;
          const active = preference === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              title={disabled ? 'Covered walkways not yet surveyed' : undefined}
              onClick={() => onChangePreference(chip.value)}
              className={cn(
                'shrink-0 rounded-full px-3.5 min-h-[40px] text-xs font-medium transition-colors whitespace-nowrap',
                disabled && 'opacity-50 cursor-not-allowed bg-elevated text-ink-muted border border-subtle',
                !disabled && active && 'bg-atlas-accent text-white shadow-sm',
                !disabled && !active && 'bg-elevated text-ink-secondary border border-subtle hover:bg-surface'
              )}
            >
              {chip.label}
              {disabled ? ` (${text.unsurveyed})` : ''}
            </button>
          );
        })}
      </div>
      <p className="px-1 text-[11px] text-ink-muted">{text.preferenceHint}</p>
    </div>
  );
}
