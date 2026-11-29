import type { SearchAlias } from '../types/atlas';

export const searchAliases: SearchAlias[] = [
  {
    id: 'alias-3502',
    entityType: 'room',
    entityId: 'rm-ab3-3502',
    aliases: ['3502', 'CS01', 'NoSQL Lab', 'SSCD Lab', 'CSE Lab'],
    needTags: ['computer lab', 'nosql', 'sscd'],
  },
  {
    id: 'alias-stationery',
    entityType: 'place',
    entityId: 'plc-stationery',
    aliases: ['Stationery', 'Xerox', 'Bookshop', 'Print Shop'],
    needTags: ['printing', 'photocopy', 'xerox', 'notebooks', 'pen', 'binding'],
  },
  {
    id: 'alias-lassi',
    entityType: 'place',
    entityId: 'plc-lassi-cafe',
    aliases: ['Lassi', 'Juice', 'Cafe'],
    needTags: ['drink', 'something to drink', 'cold drink', 'refreshments', 'shakes'],
  },
  {
    id: 'alias-canteen',
    entityType: 'place',
    entityId: 'plc-canteen',
    aliases: ['Canteen', 'Mess', 'Food Court'],
    needTags: ['lunch', 'breakfast', 'food', 'eat', 'hungry', 'meals'],
  },
  {
    id: 'alias-cse',
    entityType: 'department',
    entityId: 'dept-cse',
    aliases: ['CSE', 'CS', 'Computer Science', 'HOD CSE'],
    needTags: ['contact cse', 'cse office', 'hod office'],
  },
  {
    id: 'alias-ab3',
    entityType: 'building',
    entityId: 'bld-ab3',
    aliases: ['AB3', 'AB-3', 'AB III', 'Block 3'],
    needTags: ['academic block 3'],
  },
  {
    id: 'alias-sanjosh',
    entityType: 'place',
    entityId: 'plc-sanjosh-hall',
    aliases: ['Sanjosh', 'Sanjosh Hall', 'AB1 4th Floor', 'TLC'],
    needTags: ['hall', 'auditorium', 'ab1 fourth floor'],
  },
];
