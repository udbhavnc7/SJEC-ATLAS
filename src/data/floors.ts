import type { Floor } from '../types/atlas';
import { OFFICIAL_SEED_META } from './seedMeta';

export const floors: Floor[] = [
  {
    id: 'flr-ab1-b',
    buildingId: 'bld-ab1',
    label: 'Basement',
    shortLabel: 'B',
    levelOrder: -1,
    svgAssetPath: '/floors/ab1/basement.svg',
    svgViewBox: { width: 800, height: 500 },
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'flr-ab2-5',
    buildingId: 'bld-ab2',
    label: 'Floor 5',
    shortLabel: '5',
    levelOrder: 5,
    svgAssetPath: '/floors/ab2/floor-5.svg',
    svgViewBox: { width: 800, height: 500 },
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'flr-ab3-0',
    buildingId: 'bld-ab3',
    label: 'Ground Floor',
    shortLabel: 'G',
    levelOrder: 0,
    svgAssetPath: '/floors/ab3/ground.svg',
    svgViewBox: { width: 800, height: 500 },
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'flr-ab3-5',
    buildingId: 'bld-ab3',
    label: 'Floor 5',
    shortLabel: '5',
    levelOrder: 5,
    svgAssetPath: '/floors/ab3/floor-5.svg',
    svgViewBox: { width: 800, height: 500 },
    verification: OFFICIAL_SEED_META,
  },
  {
    id: 'flr-ab3-7',
    buildingId: 'bld-ab3',
    label: 'Floor 7',
    shortLabel: '7',
    levelOrder: 7,
    verification: OFFICIAL_SEED_META,
  },
];
