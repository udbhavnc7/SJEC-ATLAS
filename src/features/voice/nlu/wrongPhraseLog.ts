import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';

/**
 * Local-only wrong-phrase log.
 *
 * Nothing here is uploaded. A report exists only when the user taps “Report a
 * wrong phrase”; it contains the transcript the browser already produced, never
 * audio. Reports are capped and can be exported or deleted from Settings.
 */

export const WRONG_PHRASE_STORAGE_KEY = 'atlas.voice.wrongPhrases.v1';
export const WRONG_PHRASE_LIMIT = 40;

export interface WrongPhraseReport {
  id: string;
  transcript: string;
  normalized: string;
  language: VoiceLanguageCode;
  intent: string;
  confidence: number;
  createdAt: string;
  note?: string;
}

export interface WrongPhraseInput {
  transcript: string;
  normalized: string;
  language: VoiceLanguageCode;
  intent: string;
  confidence: number;
  note?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): StorageLike | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    return localStorage;
  } catch {
    return undefined;
  }
}

export function readWrongPhraseReports(storage: StorageLike | undefined = browserStorage()): WrongPhraseReport[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(WRONG_PHRASE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is WrongPhraseReport => {
      if (!item || typeof item !== 'object') return false;
      const record = item as Partial<WrongPhraseReport>;
      return (
        typeof record.id === 'string' &&
        typeof record.transcript === 'string' &&
        typeof record.language === 'string' &&
        typeof record.createdAt === 'string'
      );
    });
  } catch {
    return [];
  }
}

function writeReports(reports: WrongPhraseReport[], storage: StorageLike): void {
  storage.setItem(WRONG_PHRASE_STORAGE_KEY, JSON.stringify(reports.slice(0, WRONG_PHRASE_LIMIT)));
}

export function recordWrongPhrase(
  input: WrongPhraseInput,
  storage: StorageLike | undefined = browserStorage(),
  now: Date = new Date()
): WrongPhraseReport | undefined {
  if (!storage) return undefined;
  const transcript = input.transcript.trim();
  if (!transcript) return undefined;
  const reports = readWrongPhraseReports(storage);
  const existing = reports.find(
    (report) => report.transcript === transcript && report.language === input.language
  );
  if (existing) {
    existing.confidence = input.confidence;
    existing.intent = input.intent;
    existing.normalized = input.normalized;
    existing.createdAt = now.toISOString();
    writeReports([existing, ...reports.filter((report) => report.id !== existing.id)], storage);
    return existing;
  }
  const report: WrongPhraseReport = {
    id: `wp-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    transcript,
    normalized: input.normalized,
    language: input.language,
    intent: input.intent,
    confidence: input.confidence,
    createdAt: now.toISOString(),
    ...(input.note ? { note: input.note } : {}),
  };
  writeReports([report, ...reports], storage);
  return report;
}

export function removeWrongPhrase(
  id: string,
  storage: StorageLike | undefined = browserStorage()
): WrongPhraseReport[] {
  if (!storage) return [];
  const reports = readWrongPhraseReports(storage).filter((report) => report.id !== id);
  writeReports(reports, storage);
  return reports;
}

export function clearWrongPhraseReports(storage: StorageLike | undefined = browserStorage()): void {
  if (!storage) return;
  storage.removeItem(WRONG_PHRASE_STORAGE_KEY);
}

export function exportWrongPhraseReports(storage: StorageLike | undefined = browserStorage()): string {
  const reports = readWrongPhraseReports(storage);
  return JSON.stringify(
    {
      schema: 1,
      exportedAt: new Date().toISOString(),
      note: 'Local voice phrase reports. Contains transcripts only; no audio was recorded.',
      reports,
    },
    null,
    2
  );
}
