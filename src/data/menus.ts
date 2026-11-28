import type { MenuCategory, MenuItem } from '../types/atlas';
import { SAMPLE_PLACEHOLDER_META } from './seedMeta';

export const menuCategories: MenuCategory[] = [
  { id: 'mcat-lassi-drinks', placeId: 'plc-lassi-cafe', name: 'Lassi & Drinks', sortOrder: 1 },
  { id: 'mcat-lassi-snacks', placeId: 'plc-lassi-cafe', name: 'Snacks', sortOrder: 2 },
  { id: 'mcat-stat-print', placeId: 'plc-stationery', name: 'Printing & Photocopying', sortOrder: 1 },
  { id: 'mcat-stat-supplies', placeId: 'plc-stationery', name: 'Notebooks & Supplies', sortOrder: 2 },
];

// NOTE: All sample prices are intentionally `null` ("Price not verified") until confirmed with shop operators.
export const menuItems: MenuItem[] = [
  {
    id: 'mitem-sweet-lassi',
    categoryId: 'mcat-lassi-drinks',
    placeId: 'plc-lassi-cafe',
    name: 'Sweet Lassi',
    description: 'Illustrative sample item — verify availability and price with Lassi Cafe.',
    price: null,
    currency: 'INR',
    availability: 'unconfirmed',
    updatedAt: '2026-11-28',
    verification: SAMPLE_PLACEHOLDER_META,
  },
  {
    id: 'mitem-print-bw',
    categoryId: 'mcat-stat-print',
    placeId: 'plc-stationery',
    name: 'A4 Black & White Printout',
    description: 'Illustrative service — confirm rates with Stationery Shop.',
    price: null,
    currency: 'INR',
    availability: 'unconfirmed',
    updatedAt: '2026-11-28',
    verification: SAMPLE_PLACEHOLDER_META,
  },
];
