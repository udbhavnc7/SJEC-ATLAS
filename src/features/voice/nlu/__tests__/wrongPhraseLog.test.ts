import { describe, expect, it } from 'vitest';
import {
  clearWrongPhraseReports,
  exportWrongPhraseReports,
  readWrongPhraseReports,
  recordWrongPhrase,
  removeWrongPhrase,
  WRONG_PHRASE_LIMIT,
  WRONG_PHRASE_STORAGE_KEY,
  type StorageLike,
} from '../wrongPhraseLog';

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const baseInput = {
  transcript: 'take me to sanjosh hall',
  normalized: 'take me to sanjosh hall',
  language: 'en' as const,
  intent: 'navigate',
  confidence: 0.94,
};

describe('WO-09 local wrong-phrase log', () => {
  it('records transcripts only, never audio', () => {
    const storage = new MemoryStorage();
    const report = recordWrongPhrase(baseInput, storage, new Date('2026-01-01T10:00:00Z'));
    expect(report).toMatchObject({
      transcript: baseInput.transcript,
      normalized: baseInput.normalized,
      language: 'en',
      intent: 'navigate',
      confidence: 0.94,
    });
    expect(Object.keys(report ?? {})).not.toContain('audio');
    expect(readWrongPhraseReports(storage)).toHaveLength(1);
  });

  it('ignores empty transcripts', () => {
    const storage = new MemoryStorage();
    expect(recordWrongPhrase({ ...baseInput, transcript: '   ' }, storage)).toBeUndefined();
    expect(readWrongPhraseReports(storage)).toEqual([]);
  });

  it('deduplicates the same transcript and language', () => {
    const storage = new MemoryStorage();
    const first = recordWrongPhrase(baseInput, storage, new Date('2026-01-01T10:00:00Z'));
    const second = recordWrongPhrase(
      { ...baseInput, intent: 'place_info', confidence: 0.4 },
      storage,
      new Date('2026-01-01T11:00:00Z')
    );
    expect(second?.id).toBe(first?.id);
    expect(readWrongPhraseReports(storage)).toHaveLength(1);
    expect(readWrongPhraseReports(storage)[0]).toMatchObject({
      intent: 'place_info',
      confidence: 0.4,
      createdAt: '2026-01-01T11:00:00.000Z',
    });
  });

  it('keeps the newest reports and caps the log', () => {
    const storage = new MemoryStorage();
    for (let index = 0; index < WRONG_PHRASE_LIMIT + 5; index += 1) {
      recordWrongPhrase(
        {
          ...baseInput,
          transcript: `phrase ${index}`,
          normalized: `phrase ${index}`,
        },
        storage,
        new Date(2026, 0, 1, 10, index)
      );
    }
    const reports = readWrongPhraseReports(storage);
    expect(reports).toHaveLength(WRONG_PHRASE_LIMIT);
    expect(reports[0]?.transcript).toBe(`phrase ${WRONG_PHRASE_LIMIT + 4}`);
    expect(reports.at(-1)?.transcript).toBe('phrase 5');
  });

  it('removes one report and clears all reports', () => {
    const storage = new MemoryStorage();
    const first = recordWrongPhrase({ ...baseInput, transcript: 'first' }, storage);
    recordWrongPhrase({ ...baseInput, transcript: 'second' }, storage);
    const remaining = removeWrongPhrase(first!.id, storage);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.transcript).toBe('second');

    clearWrongPhraseReports(storage);
    expect(storage.getItem(WRONG_PHRASE_STORAGE_KEY)).toBeNull();
    expect(readWrongPhraseReports(storage)).toEqual([]);
  });

  it('recovers from corrupted local data', () => {
    const storage = new MemoryStorage();
    storage.setItem(WRONG_PHRASE_STORAGE_KEY, '{not json');
    expect(readWrongPhraseReports(storage)).toEqual([]);

    storage.setItem(WRONG_PHRASE_STORAGE_KEY, JSON.stringify({ nope: true }));
    expect(readWrongPhraseReports(storage)).toEqual([]);
  });

  it('exports a local-only transcript payload', () => {
    const storage = new MemoryStorage();
    recordWrongPhrase(baseInput, storage);
    const exported = JSON.parse(exportWrongPhraseReports(storage)) as {
      schema: number;
      note: string;
      reports: Array<{ transcript: string }>;
    };
    expect(exported.schema).toBe(1);
    expect(exported.note).toContain('no audio');
    expect(exported.reports[0]?.transcript).toBe(baseInput.transcript);
  });
});
