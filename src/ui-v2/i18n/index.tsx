import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import en from './catalogues/en.json';
import hi from './catalogues/hi.json';
import kn from './catalogues/kn.json';
import ml from './catalogues/ml.json';
import tcy from './catalogues/tcy.json';
import kok from './catalogues/kok.json';
import {
  getUiLanguage,
  ONBOARDING_PREFERENCES_KEY,
  preloadUiLanguageFont,
  savePreferredLanguage,
  UI_LOCALE_STORAGE_KEY,
  type UiLanguageCode,
} from '../languages';

type Catalogue = { locale: UiLanguageCode; reviewStatus: 'source' | 'draft' | 'not_started' | 'native_reviewed'; reviewedBy?: string; messages: Record<string, string> };
type MessageParams = Record<string, string | number>;

export const UI_CATALOGUES: Record<UiLanguageCode, Catalogue> = {
  en: en as Catalogue,
  hi: hi as Catalogue,
  kn: kn as Catalogue,
  ml: ml as Catalogue,
  tcy: tcy as Catalogue,
  kok: kok as Catalogue,
};

export interface LocaleSummary {
  locale: UiLanguageCode;
  status: Catalogue['reviewStatus'];
  tier: 'stable' | 'beta';
  translatedCount: number;
  fallbackCount: number;
  totalCount: number;
  englishOnly: boolean;
}

interface LocaleContextValue {
  locale: UiLanguageCode;
  setLocale: (locale: UiLanguageCode) => void;
  summary: LocaleSummary;
  translate: (source: string, params?: MessageParams) => string;
}

const localeCodes = new Set<UiLanguageCode>(['en', 'hi', 'kn', 'ml', 'tcy', 'kok']);
const englishMessages = UI_CATALOGUES.en.messages;

function isLocaleCode(value: string | null | undefined): value is UiLanguageCode {
  return Boolean(value && localeCodes.has(value as UiLanguageCode));
}

export function detectLocale(browserLanguage?: string): UiLanguageCode {
  const language = (browserLanguage ?? (typeof navigator === 'undefined' ? 'en' : navigator.language)).toLowerCase();
  if (language.startsWith('hi')) return 'hi';
  if (language.startsWith('kn')) return 'kn';
  if (language.startsWith('ml')) return 'ml';
  if (language.startsWith('tcy')) return 'tcy';
  if (language.startsWith('kok')) return 'kok';
  return 'en';
}

export function getInitialLocale(storage?: Pick<Storage, 'getItem'>, browserLanguage?: string): UiLanguageCode {
  try {
    const stored = storage?.getItem(UI_LOCALE_STORAGE_KEY);
    if (isLocaleCode(stored)) return stored;
    const onboarding = storage?.getItem(ONBOARDING_PREFERENCES_KEY);
    if (onboarding) {
      const preferred = (JSON.parse(onboarding) as { preferredLanguage?: string }).preferredLanguage;
      if (isLocaleCode(preferred)) return preferred;
    }
  } catch {
    // Browser storage can be disabled; use the detected locale instead.
  }
  return detectLocale(browserLanguage);
}

export function getLocaleSummary(locale: UiLanguageCode): LocaleSummary {
  const language = getUiLanguage(locale);
  const catalogue = UI_CATALOGUES[locale];
  const canUseMessages = locale !== 'tcy' && locale !== 'kok' || catalogue.reviewStatus === 'native_reviewed';
  const translatedCount = canUseMessages ? Object.keys(catalogue.messages).length : 0;
  const totalCount = Object.keys(englishMessages).length;
  return {
    locale,
    status: catalogue.reviewStatus,
    tier: language.tier,
    translatedCount,
    fallbackCount: Math.max(0, totalCount - translatedCount),
    totalCount,
    englishOnly: locale !== 'en' && translatedCount === 0,
  };
}

function findClosingBrace(source: string, start: number): number {
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function splitTopLevel(source: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') depth -= 1;
    else if (source[index] === ',' && depth === 0) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(source.slice(start).trim());
  return parts;
}

function parseOptions(source: string): Record<string, string> {
  const options: Record<string, string> = {};
  let index = 0;
  while (index < source.length) {
    while (/\s/.test(source[index] ?? '')) index += 1;
    const keyStart = index;
    while (index < source.length && !/[\s{]/.test(source[index]!)) index += 1;
    const key = source.slice(keyStart, index);
    while (/\s/.test(source[index] ?? '')) index += 1;
    if (!key || source[index] !== '{') break;
    const end = findClosingBrace(source, index);
    if (end < 0) break;
    options[key] = source.slice(index + 1, end);
    index = end + 1;
  }
  return options;
}

function formatIcu(source: string, params: MessageParams, locale: UiLanguageCode): string {
  let output = '';
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] !== '{') {
      output += source[index];
      continue;
    }
    const end = findClosingBrace(source, index);
    if (end < 0) {
      output += source[index];
      continue;
    }
    const [name, format, ...styleParts] = splitTopLevel(source.slice(index + 1, end));
    const value = params[name];
    if (!format) {
      output += value === undefined ? `{${name}}` : String(value);
    } else if (format === 'plural' && value !== undefined) {
      const count = Number(value);
      const options = parseOptions(styleParts.join(','));
      const category = new Intl.PluralRules(locale).select(count);
      const choice = options[`=${count}`] ?? options[category] ?? options.other ?? `{${name}}`;
      output += formatIcu(choice.replace(/#/g, new Intl.NumberFormat(locale).format(count)), params, locale);
    } else if (format === 'select' && value !== undefined) {
      const options = parseOptions(styleParts.join(','));
      output += formatIcu(options[String(value)] ?? options.other ?? `{${name}}`, params, locale);
    } else if (format === 'number' && typeof value === 'number') {
      output += new Intl.NumberFormat(locale).format(value);
    } else {
      output += `{${source.slice(index + 1, end)}}`;
    }
    index = end;
  }
  return output;
}

const htmlEntities: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…',
};

function decodeHtmlEntities(source: string): string {
  return source.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    if (name.startsWith('#x') || name.startsWith('#X')) {
      const codepoint = Number.parseInt(name.slice(2), 16);
      return Number.isFinite(codepoint) ? String.fromCodePoint(codepoint) : entity;
    }
    if (name.startsWith('#')) {
      const codepoint = Number.parseInt(name.slice(1), 10);
      return Number.isFinite(codepoint) ? String.fromCodePoint(codepoint) : entity;
    }
    return htmlEntities[name] ?? entity;
  });
}

export function translateMessage(locale: UiLanguageCode, source: string, params: MessageParams = {}): string {
  const phrase = decodeHtmlEntities(source);
  const catalogue = UI_CATALOGUES[locale];
  const mayUseRequested = locale !== 'tcy' && locale !== 'kok' || catalogue.reviewStatus === 'native_reviewed';
  const requested = mayUseRequested ? catalogue.messages[phrase] : undefined;
  const message = requested ?? englishMessages[phrase] ?? phrase;
  const messageLocale = requested === undefined ? 'en' : locale;
  return formatIcu(message, params, messageLocale);
}

const defaultContext: LocaleContextValue = {
  locale: 'en',
  setLocale: () => undefined,
  summary: getLocaleSummary('en'),
  translate: (source, params) => translateMessage('en', source, params),
};
const LocaleContext = createContext<LocaleContextValue>(defaultContext);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState(getBrowserInitialLocale);
  const setLocale = useCallback((next: UiLanguageCode) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(UI_LOCALE_STORAGE_KEY, next);
      savePreferredLanguage(next);
    } catch {
      // The locale remains active for this session when persistence is unavailable.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.atlasLocale = locale;
    return preloadUiLanguageFont(getUiLanguage(locale));
  }, [locale]);

  const summary = useMemo(() => getLocaleSummary(locale), [locale]);
  const translate = useCallback((source: string, params?: MessageParams) => translateMessage(locale, source, params), [locale]);
  const value = useMemo(() => ({ locale, setLocale, summary, translate }), [locale, setLocale, summary, translate]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function getBrowserInitialLocale(): UiLanguageCode {
  try {
    return getInitialLocale(window.localStorage);
  } catch {
    return getInitialLocale(undefined);
  }
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function MessageText({
  source,
  params,
  beforeSpace = false,
  afterSpace = false,
}: {
  source: string;
  params?: MessageParams;
  beforeSpace?: boolean;
  afterSpace?: boolean;
}) {
  const { translate } = useLocale();
  return <>{beforeSpace ? ' ' : ''}{translate(source, params)}{afterSpace ? ' ' : ''}</>;
}

export function LocaleUseIndicator() {
  const { locale, summary, translate } = useLocale();
  const language = getUiLanguage(locale);
  const text = locale === 'en'
    ? `English · ${translate('Stable')}`
    : summary.englishOnly
      ? translate('English is in use until {language} has reviewed interface text.', { language: language.nativeName })
      : summary.fallbackCount === 0 && summary.status === 'native_reviewed'
        ? `${language.nativeName} · ${translate('Native reviewed')}`
        : translate('Mixed {language} and English; {count, plural, one {# catalogue message uses English fallback} other {# catalogue messages use English fallback}}.', {
          language: language.nativeName,
          count: summary.fallbackCount,
        });
  return <span className="atlas-v2-locale-indicator" role="status" aria-live="polite" data-testid="locale-use-indicator">{text}</span>;
}
