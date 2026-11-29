import type { VerificationMeta } from '../types/atlas';

export const OFFICIAL_SEED_META: VerificationMeta = {
  status: 'needs_review',
  origin: 'official_sjec',
  source: 'SJEC Official Information (PRD Section 19) — pending physical walkthrough',
  updatedAt: '2026-11-28',
};

export const ARCHITECT_DRAWING_META: VerificationMeta = {
  status: 'needs_review',
  origin: 'campus_survey',
  source: 'SJEC Architect Floor Drawings (via sjec-navigator reference) — verify on site',
  updatedAt: '2026-11-29',
};

export const SAMPLE_PLACEHOLDER_META: VerificationMeta = {
  status: 'unverified',
  origin: 'sample_placeholder',
  source: 'Phase 0/1 UI placeholder — replace with campus survey data',
  updatedAt: '2026-11-28',
};
