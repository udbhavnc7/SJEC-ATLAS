import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { normalizeRoomsCsv, normalizeShopsCsv } from '../../../scripts/import-survey';

describe('SJEC ATLAS Campus Survey Import Pipeline', () => {
  it('parses rooms_survey.csv with accurate verification statuses', () => {
    const csv = fs.readFileSync(path.resolve(process.cwd(), 'survey-templates/rooms_survey.csv'), 'utf-8');
    const rows = normalizeRoomsCsv(csv);
    expect(rows.length).toBe(5);
    const room3502 = rows.find((r) => r.id === 'rm-ab3-3502');
    expect(room3502?.roomNumber).toBe('3502');
    expect(room3502?.aliases).toContain('NoSQL');
    expect(room3502?.verification.status).toBe('needs_review');
  });

  it('enforces price: null for blank shop prices in shops_menus_survey.csv', () => {
    const csv = fs.readFileSync(path.resolve(process.cwd(), 'survey-templates/shops_menus_survey.csv'), 'utf-8');
    const rows = normalizeShopsCsv(csv);
    expect(rows.length).toBe(2);
    expect(rows.every((r) => r.price === null)).toBe(true);
    expect(rows.every((r) => r.verificationStatus === 'unverified')).toBe(true);
  });

  it('parses numeric INR price when explicitly confirmed', () => {
    const sample = [
      'place_id,shop_name,category,landmark,approved_phone,approved_whatsapp,hours_mon_sat,menu_category,item_name,verified_price_inr,availability,verification_status,verified_by,verified_date',
      'plc-lassi-cafe,Lassi Cafe,food,Near AB-II,,,08:30-17:00,Lassi,Sweet Lassi,40,available,verified,Tester,2026-11-29',
    ].join('\n');
    const rows = normalizeShopsCsv(sample);
    expect(rows[0]?.price).toBe(40);
    expect(rows[0]?.verificationStatus).toBe('verified');
  });
});
