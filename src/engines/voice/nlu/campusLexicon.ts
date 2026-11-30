import { buildings } from '../../../data/buildings';
import { departments } from '../../../data/departments';
import { places } from '../../../data/places';
import { rooms } from '../../../data/rooms';
import { routeNodes } from '../../../data/routeGraph';
import { searchAliases } from '../../../data/aliases';
import { buildVoiceLexicon, type VoiceLexicon } from './lexicon';
import type { VoiceLexiconEntry } from './types';

/**
 * The lexicon is rebuilt from canonical campus modules each time the bundle is
 * built. No place name, alias, room number or entrance is maintained twice.
 */
export const campusLexicon: VoiceLexicon = buildVoiceLexicon({
  places,
  buildings,
  rooms,
  departments,
  aliases: searchAliases,
  nodes: routeNodes,
});

/** Guaranteed touch targets for command-level languages (Tulu/Konkani). */
export const VOICE_TOUCH_CHIP_IDS = [
  'place:plc-sanjosh-hall',
  'place:plc-central-library',
  'place:plc-canteen',
  'building:bld-admin',
] as const;

export function getVoiceTouchChips(lexicon: VoiceLexicon = campusLexicon): VoiceLexiconEntry[] {
  return VOICE_TOUCH_CHIP_IDS
    .map((id) => lexicon.byId.get(id))
    .filter((entry): entry is VoiceLexiconEntry => Boolean(entry));
}
