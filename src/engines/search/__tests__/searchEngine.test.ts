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

  it('finds CSE department and AB-III building by abbreviations', () => {
    const cse = runUniversalSearch(index, { text: 'CSE' });
    expect(cse.some((r) => r.entityType === 'department' && r.entityId === 'dept-cse')).toBe(true);

    const ab3 = runUniversalSearch(index, { text: 'AB3' });
    expect(ab3.some((r) => r.entityType === 'building' && r.entityId === 'bld-ab3')).toBe(true);
  });

  it('matches reviewed Unicode place names instead of stripping non-Latin letters', () => {
    const target = places[0]!;
    const localizedIndex = {
      ...index,
      places: [{ ...target, name: 'ಗ್ರಂಥಾಲಯ' }],
    };
    const results = runUniversalSearch(localizedIndex, { text: 'ಗ್ರಂಥಾಲಯ', entityFilter: 'place' });
    expect(results[0]?.entityId).toBe(target.id);
    expect(results[0]?.title).toBe('ಗ್ರಂಥಾಲಯ');
  });

  it('finds destinations via search-by-need tags ("printing", "lunch", "something to drink", "contact CSE")', () => {
    expect(runUniversalSearch(index, { text: 'printing' }).some((r) => r.entityId === 'plc-stationery')).toBe(true);
    expect(runUniversalSearch(index, { text: 'lunch' }).some((r) => r.entityId === 'plc-canteen')).toBe(true);
    expect(runUniversalSearch(index, { text: 'something to drink' }).some((r) => r.entityId === 'plc-lassi-cafe')).toBe(true);
    expect(runUniversalSearch(index, { text: 'contact CSE' }).some((r) => r.entityId === 'dept-cse')).toBe(true);
  });

  it('tolerates minor spelling typos ("lasii", "auditorum", "statonery", "Prerena")', () => {
    expect(runUniversalSearch(index, { text: 'lasii' }).some((r) => r.entityId === 'plc-lassi-cafe')).toBe(true);
    expect(runUniversalSearch(index, { text: 'auditorum' }).some((r) => r.entityId === 'plc-kalam-auditorium')).toBe(true);
    expect(runUniversalSearch(index, { text: 'statonery' }).some((r) => r.entityId === 'plc-stationery')).toBe(true);
    expect(runUniversalSearch(index, { text: 'Prerena' }).some((r) => r.title.includes('Prerana'))).toBe(true);
  });

  it('respects entityFilter and categoryFilter', () => {
    const onlyBuildings = runUniversalSearch(index, { text: 'AB', entityFilter: 'building' });
    expect(onlyBuildings.every((r) => r.entityType === 'building')).toBe(true);

    const onlyFood = runUniversalSearch(index, { text: 'lassi', entityFilter: 'place', categoryFilter: ['food'] });
    expect(onlyFood.every((r) => r.category === 'food')).toBe(true);

    const emptyFood = runUniversalSearch(index, { text: 'stationery', entityFilter: 'place', categoryFilter: ['food'] });
    expect(emptyFood).toEqual([]);
  });
});
