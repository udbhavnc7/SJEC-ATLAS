import type { VoiceLanguageCode } from '@/engines/voice/languageRegistry';

export interface VoiceAudioRecording {
  phraseKey: string;
  language: VoiceLanguageCode;
  src: string;
  mimeType: string;
  reviewStatus: 'draft' | 'native_reviewed';
}

export interface VoiceAudioManifest {
  schemaVersion: 1;
  recordings: VoiceAudioRecording[];
}
