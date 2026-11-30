import { VOICE_LANGUAGE_ORDER, type VoiceLanguageCode } from '@/engines/voice/languageRegistry';
import type { VoiceAudioManifest, VoiceAudioRecording } from './types';

const EMPTY_MANIFEST: VoiceAudioManifest = { schemaVersion: 1, recordings: [] };
let manifestRequest: Promise<VoiceAudioManifest> | null = null;

function isLanguage(value: unknown): value is VoiceLanguageCode {
  return typeof value === 'string' && VOICE_LANGUAGE_ORDER.includes(value as VoiceLanguageCode);
}

function isSafeAssetPath(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && !value.startsWith('/')
    && !value.startsWith('//')
    && !value.startsWith('http:')
    && !value.startsWith('https:')
    && !value.includes(':')
    && !value.includes('\\')
    && !value.split('/').includes('..');
}

function parseManifest(value: unknown): VoiceAudioManifest {
  if (!value || typeof value !== 'object') return EMPTY_MANIFEST;
  const candidate = value as Partial<VoiceAudioManifest>;
  if (candidate.schemaVersion !== 1 || !Array.isArray(candidate.recordings)) return EMPTY_MANIFEST;

  const recordings: VoiceAudioRecording[] = candidate.recordings.filter((recording): recording is VoiceAudioRecording => {
    if (!recording || typeof recording !== 'object') return false;
    const item = recording as Partial<VoiceAudioRecording>;
    return typeof item.phraseKey === 'string'
      && isLanguage(item.language)
      && isSafeAssetPath(item.src)
      && typeof item.mimeType === 'string'
      && item.mimeType.startsWith('audio/')
      && (item.reviewStatus === 'draft' || item.reviewStatus === 'native_reviewed');
  });

  return { schemaVersion: 1, recordings };
}

export function loadVoiceAudioManifest(): Promise<VoiceAudioManifest> {
  if (manifestRequest) return manifestRequest;
  if (typeof fetch !== 'function') return Promise.resolve(EMPTY_MANIFEST);

  const base = import.meta.env.BASE_URL || '/';
  const manifestUrl = `${base.endsWith('/') ? base : `${base}/`}audio/manifest.json`;
  manifestRequest = fetch(manifestUrl, { credentials: 'same-origin' })
    .then((response) => response.ok ? response.json() as Promise<unknown> : EMPTY_MANIFEST)
    .then(parseManifest)
    .catch(() => EMPTY_MANIFEST);
  return manifestRequest;
}

export async function findReviewedAudioClip(
  phraseKey: string | undefined,
  language: VoiceLanguageCode
): Promise<VoiceAudioRecording | null> {
  if (!phraseKey) return null;
  const manifest = await loadVoiceAudioManifest();
  return manifest.recordings.find((recording) =>
    recording.phraseKey === phraseKey
    && recording.language === language
    && recording.reviewStatus === 'native_reviewed'
  ) ?? null;
}

export function resolveVoiceAudioAsset(src: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base.endsWith('/') ? base : `${base}/`}${src}`;
}
