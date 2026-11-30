import phrasePack from '../../../templates/voice_phrase_pack.template.json';
import enCatalogue from '../../features/voice/i18n/messages.en.json';
import hiCatalogue from '../../features/voice/i18n/messages.hi.json';
import knCatalogue from '../../features/voice/i18n/messages.kn.json';
import mlCatalogue from '../../features/voice/i18n/messages.ml.json';
import type { RouteManeuver } from '../../types/navigation';

export type RouteTextLanguage = 'en' | 'hi' | 'kn' | 'ml' | 'tcy' | 'kok';
type ReviewedLanguage = Exclude<RouteTextLanguage, 'tcy' | 'kok'>;

interface PhraseEntry {
  en: string;
  hi: string | null;
  kn: string | null;
  ml: string | null;
  tcy: string | null;
  kok: string | null;
  context: string;
}

interface PhrasePack {
  meta: { review_status: Record<RouteTextLanguage, string> };
  placeholders: Record<string, string>;
  messages: Record<string, PhraseEntry>;
}

interface SplitCatalogue {
  language: ReviewedLanguage;
  reviewStatus: string;
  messages: Record<string, string>;
}

const catalogue = phrasePack as unknown as PhrasePack;
const splitCatalogues: Record<ReviewedLanguage, SplitCatalogue> = {
  en: enCatalogue as SplitCatalogue,
  hi: hiCatalogue as SplitCatalogue,
  kn: knCatalogue as SplitCatalogue,
  ml: mlCatalogue as SplitCatalogue,
};

export function roundDistanceForSpeech(
  distanceMeters: number | null | undefined,
  quality: RouteManeuver['dimensionQuality']
): number | null {
  if (quality === 'unknown' || distanceMeters == null || !Number.isFinite(distanceMeters) || distanceMeters < 2) return null;
  const step = distanceMeters < 10 ? 1 : distanceMeters <= 50 ? 5 : distanceMeters <= 200 ? 10 : 50;
  return Math.round(distanceMeters / step) * step;
}

export function formatRouteNumber(value: number, language: RouteTextLanguage): string {
  const locale: Record<RouteTextLanguage, string> = {
    en: 'en', hi: 'hi', kn: 'kn-IN', ml: 'ml-IN', tcy: 'kn-IN', kok: 'kn-IN',
  };
  return new Intl.NumberFormat(locale[language], { maximumFractionDigits: 0, useGrouping: false }).format(value);
}

function placeholdersIn(template: string): string[] {
  return [...template.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]);
}

function applySentence(template: string, params: Record<string, string | number>): string | null {
  const names = placeholdersIn(template);
  if (names.some((name) => params[name] === undefined || params[name] === null)) return null;
  return template.replace(/\{([^{}]+)\}/g, (_token, name: string) => String(params[name]));
}

export function validateRoutePhraseCatalogue(): string[] {
  const issues: string[] = [];
  const knownSlots = new Set(Object.keys(catalogue.placeholders));
  for (const [key, entry] of Object.entries(catalogue.messages)) {
    for (const language of ['en', 'hi', 'kn', 'ml', 'tcy', 'kok'] as const) {
      const template = entry[language];
      if (!template) continue;
      for (const slot of placeholdersIn(template)) {
        if (!knownSlots.has(slot)) issues.push(`${key}.${language}: unknown slot {${slot}}`);
      }
    }
    for (const language of ['en', 'hi', 'kn', 'ml'] as const) {
      const split = splitCatalogues[language].messages[key];
      if (entry[language] && split !== entry[language]) issues.push(`${key}.${language}: generated catalogue is out of date`);
      if (!entry[language] && split !== undefined) issues.push(`${key}.${language}: generated catalogue should omit null draft text`);
    }
  }
  return issues;
}

export function localizeRouteMessage(
  messageKey: string,
  language: RouteTextLanguage,
  params: Record<string, string | number>,
  slotOverrides: Record<string, string> = {}
): string | null {
  const entry = catalogue.messages[messageKey];
  if (!entry) return null;
  const actualLanguage: ReviewedLanguage = language === 'tcy' || language === 'kok' ? 'en' : language;
  const mergedParams = { ...params, ...slotOverrides };
  if (typeof mergedParams.distance === 'number') {
    mergedParams.distance = formatRouteNumber(mergedParams.distance, language);
  }
  const localizedTemplate = splitCatalogues[actualLanguage].messages[messageKey] ?? null;
  const localized = localizedTemplate ? applySentence(localizedTemplate, mergedParams) : null;
  if (localized) return localized;
  return applySentence(entry.en, mergedParams);
}

export function getRoutePhraseReviewStatus(language: RouteTextLanguage): string {
  if (language === 'tcy' || language === 'kok') return catalogue.meta.review_status[language];
  return splitCatalogues[language].reviewStatus;
}

export function localizeManeuver(
  maneuver: RouteManeuver,
  language: RouteTextLanguage,
  slotOverrides: Record<string, string> = {}
): string | null {
  const params = { ...maneuver.params };
  if (maneuver.vertical?.floors === 1 && maneuver.vertical.direction !== 'unknown') {
    const forms = {
      en: { up: ['the next floor', 'the next floor'], down: ['the previous floor', 'the previous floor'] },
      hi: { up: ['अगली मंज़िल', 'अगली मंज़िल के लिए'], down: ['पिछली मंज़िल', 'पिछली मंज़िल'] },
      kn: { up: ['ಮುಂದಿನ ಮಹಡಿ', 'ಮುಂದಿನ ಮಹಡಿಗೆ'], down: ['ಹಿಂದಿನ ಮಹಡಿ', 'ಹಿಂದಿನ ಮಹಡಿಗೆ'] },
      ml: { up: ['അടുത്ത നില', 'അടുത്ത നിലയിലേക്ക്'], down: ['മുൻ നില', 'മുൻ നിലയിലേക്ക്'] },
      tcy: { up: ['ಮುಂದಿನ ಮಹಡಿ', 'ಮುಂದಿನ ಮಹಡಿಗೆ'], down: ['ಹಿಂದಿನ ಮಹಡಿ', 'ಹಿಂದಿನ ಮಹಡಿಗೆ'] },
      kok: { up: ['ಮುಂದಿನ ಮಹಡಿ', 'ಮುಂದಿನ ಮಹಡಿಗೆ'], down: ['ಹಿಂದಿನ ಮಹಡಿ', 'ಹಿಂದಿನ ಮಹಡಿಗೆ'] },
    } as const;
    const [floorRef, floorRefDative] = forms[language][maneuver.vertical.direction];
    params.floor_ref = floorRef;
    params.floor_ref_dat = floorRefDative;
  } else if (maneuver.vertical?.floors && maneuver.vertical.floors > 1 && maneuver.vertical.toFloorLabel) {
    params.floor_ref = maneuver.vertical.toFloorLabel;
    delete params.floor_ref_dat;
  }
  return localizeRouteMessage(maneuver.messageKey, language, params, {
    ...(maneuver.localizedSlots?.[language] ?? {}),
    ...slotOverrides,
  });
}

export function getRouteMessageEntry(messageKey: string): PhraseEntry | undefined {
  return catalogue.messages[messageKey];
}
