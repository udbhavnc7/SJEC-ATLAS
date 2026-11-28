import { describe, expect, it } from 'vitest';
import { buildings, departments, floors, places, rooms, searchAliases, staff } from '../../../data';
import { runUniversalSearch } from '../searchEngine';

const index = { buildings, departments, floors, places, rooms, aliases: searchAliases, staff };

describe('SJEC ATLAS Universal Search Engine', () => {
  it('finds Room 3502 by exact room number and lab alias', () => {
    const byRoom = runUniversalSearch(index, { text: '3502' });
    expect(byRoom[0]?.entityId).toBe('rm-ab3-3502');

    const byAlias = runUniversalSearch(index, { text: 'NoSQL Lab' });
    expect(byAlias.some((r) => r.entityId === 'rm-ab3-3502')).toBe(true);
  });

  it('finds Stationery Shop via search-by-need tag "printing"', () => {
    const res = runUniversalSearch(index, { text: 'printing' });
    expect(res.some((r) => r.entityId === 'plc-stationery')).toBe(true);
  });

  it('tolerates minor spelling typos', () => {
    const res = runUniversalSearch(index, { text: 'Prerena' });
    expect(res.some((r) => r.title.includes('Prerana'))).toBe(true);
  });
});
