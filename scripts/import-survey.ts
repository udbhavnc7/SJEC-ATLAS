import fs from 'fs';
import path from 'path';
import { VerificationStatusSchema } from '../src/types/schemas';

function parseCsvLines(raw: string): Array<Record<string, string>> {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const splitRow = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitRow(line);
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = vals[idx] ?? '';
    });
    return rec;
  });
}

export function normalizeRoomsCsv(raw: string) {
  const rows = parseCsvLines(raw);
  return rows.map((row) => ({
    id: row.room_id,
    buildingId: row.building_id,
    floorId: row.floor_id,
    roomNumber: row.room_number || undefined,
    name: row.official_name,
    type: row.room_type || 'classroom',
    svgElementId: row.svg_element_id || undefined,
    entranceNodeId: row.entrance_node_id || undefined,
    aliases: row.aliases ? row.aliases.split(',').map((s) => s.trim()).filter(Boolean) : [],
    verification: {
      status: VerificationStatusSchema.parse(row.verification_status || 'unverified'),
      origin: row.verification_status === 'verified' ? 'campus_survey' : 'official_sjec',
      source: row.source || 'CSV Survey Import',
      updatedAt: new Date().toISOString().slice(0, 10),
    },
  }));
}

export function normalizeShopsCsv(raw: string) {
  const rows = parseCsvLines(raw);
  return rows.map((row) => {
    const rawPrice = row.verified_price_inr?.trim();
    const parsedPrice = rawPrice ? Number(rawPrice) : null;
    const price = parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedPrice >= 0 ? parsedPrice : null;

    return {
      placeId: row.place_id,
      shopName: row.shop_name,
      category: row.category,
      landmark: row.landmark || undefined,
      approvedPhone: row.approved_phone || undefined,
      approvedWhatsapp: row.approved_whatsapp || undefined,
      menuCategory: row.menu_category || undefined,
      itemName: row.item_name || undefined,
      price,
      availability: row.availability || 'unconfirmed',
      verificationStatus: VerificationStatusSchema.parse(row.verification_status || 'unverified'),
    };
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('import-survey.ts')) {
  const target = process.argv[2] ?? 'survey-templates/rooms_survey.csv';
  const abs = path.resolve(process.cwd(), target);
  if (!fs.existsSync(abs)) {
    console.error(`Survey CSV not found: ${abs}`);
    process.exit(1);
  }
  const content = fs.readFileSync(abs, 'utf-8');
  const isShop = target.includes('shop');
  const parsed = isShop ? normalizeShopsCsv(content) : normalizeRoomsCsv(content);
  console.log(`Parsed ${parsed.length} rows from ${target}:`);
  console.log(JSON.stringify(parsed, null, 2));
}
