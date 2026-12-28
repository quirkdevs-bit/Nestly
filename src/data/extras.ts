import { addDays, formatDay } from '@/i18n/translate';

import sampleBill from '../../assets/sample-bill.png';
import type { Expense, Extras, Person } from './types';
import { noWater, sampleWater } from './water';

const none = { hall: { on: false, charge: 0, bookings: [] }, safety: [], fireNotNeeded: [], water: noWater, moves: [], problems: [], notices: [], expenses: [], credits: [], books: { opening: null, statements: [] }, tenantsSeeAccounts: false };

const spent: [Expense['kind'], number, string][] = [
  ['Security guards', 180000, '2026-11-05'],
  ['Cleaning', 72000, '2026-11-06'],
  ['Lights and lifts', 96500, '2026-11-12'],
  ['Water tankers', 30000, '2026-11-10'],
  ['Water tankers', 24000, '2026-11-22'],
  ['Lift service', 42000, '2026-11-18'],
  ['Repairs', 60000, '2026-11-25'],
  ['Security guards', 180000, '2026-12-05'],
  ['Water tankers', 18000, '2026-12-08'],
  ['Water tankers', 18000, '2026-12-16'],
  ['Repairs', 7500, '2026-12-19'],
];

// MADE-UP DATA. The dates move with today, so there is always something to be alerted about.
export const newExtras = (today: string): Record<Exclude<Person['society'], 'online'>, Extras> => ({
  running: {
    ...none,
    safety: [
      { id: 'f1', kind: 'Fire extinguisher', place: 'Block A, ground floor', dueOn: addDays(today, -4), renewed: null },
      { id: 'f2', kind: 'Fire extinguisher', place: 'Block C, sixth floor', dueOn: addDays(today, 12), renewed: null },
      { id: 'f3', kind: 'Lift', place: 'Block B, lift room', dueOn: addDays(today, 75), renewed: null },
      { id: 'f4', kind: 'Water tank cleaning', place: 'Terrace, Block A', dueOn: addDays(today, 140), renewed: null },
      { id: 'f5', kind: 'Fire certificate', place: 'The whole society', dueOn: addDays(today, 150), renewed: null },
      { id: 'f6', kind: 'Fire alarm', place: 'All blocks', dueOn: addDays(today, 200), renewed: null },
      { id: 'f7', kind: 'Electrical check', place: 'Meter room', dueOn: addDays(today, 95), renewed: null },
    ],
    water: sampleWater(today, Date.now()),
    notices: [{ id: 'n1', words: `No water on ${formatDay('en', addDays(today, 1))} from 9 to 12 in the morning. The tank is being repaired. Please store some water the evening before.`, by: 'Mr Das', at: `${today}T07:00`, readBy: [], takenDownBy: null }],
    books: { opening: { month: '2026-11', amount: 297400, by: 'Mr Das' }, statements: [] },
    credits: [
      { id: 'c1', flat: 'A-102', name: 'Omar', phone: '9800000201', amount: 1000, paidOn: addDays(today, -20), heldOn: null, paidBack: null },
      { id: 'c2', flat: 'B-104', name: 'Dev', phone: '9800000202', amount: 500, paidOn: addDays(today, -21), heldOn: null, paidBack: null },
    ],
    // Fixed months, to match the made-up maintenance.
    expenses: spent.map(([kind, amount, paidOn], i) => ({ id: `e${i + 1}`, kind, words: '', amount, paidOn, bill: sampleBill, addedBy: 'Mr Das', addedOn: paidOn, cancelled: null })),
    problems: [
      {
        id: 'b1', flat: 'B-503', name: 'Meera', kind: 'Lights', where: 'shared', words: 'Block B, third floor stairs', photo: null, seen: true,
        steps: [
          { state: 'new', at: `${addDays(today, -3)}T19:20`, by: 'x1' },
          { state: 'coming', at: `${addDays(today, -2)}T10:05`, by: 'x2' },
        ],
      },
      { id: 'b2', flat: 'C-1103', name: 'Rina', kind: 'Water', where: 'flat', words: '', photo: null, seen: true, steps: [{ state: 'new', at: `${addDays(today, -1)}T18:40`, by: 'x3' }] },
    ],
  },
  new: none,
});
