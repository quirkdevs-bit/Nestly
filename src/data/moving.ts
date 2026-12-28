import { addDays, addMonths, localIso } from '@/i18n/translate';

import { isOwn } from './own';
import type { Extras, ListedPerson, MoveOut, Person } from './types';

// Someone says when they leave, and the committee confirms it once they have. The database enforces the same rules.

/** How far ahead a last day may be. */
const LONGEST = 183;
export const canLeaveOn = (date: string, today: string) => date >= today && date <= addDays(today, LONGEST);

/** The days most people leave on: the end of this month and of the next. */
export const monthEnds = (today: string) => [1, 2].map((n) => addDays(`${addMonths(today.slice(0, 7), n)}-01`, -1)).filter((date) => date > today);

/** What this home has told the committee, until it is confirmed. */
export const ownMove = ({ moves }: Extras, person: Person): MoveOut | null => (person.livesElsewhere ? null : (moves.find((m) => !m.closedOn && isOwn(person, m.flat, m.askedAt)) ?? null));

/** For the committee, soonest first. */
export const openMoves = ({ moves }: Extras, person: Person) => (person.committee ? moves.filter((m) => !m.closedOn).sort((a, b) => a.lastDay.localeCompare(b.lastDay)) : []);

/** The last day has come. Never by someone of the same flat. */
export const canConfirm = (person: Person, move: MoveOut, today: string) => person.committee && person.flat !== move.flat && !move.closedOn && move.lastDay <= today;
export const movesToConfirm = (extras: Extras, person: Person, today: string) => openMoves(extras, person).filter((m) => canConfirm(person, m, today));

/** Who leaves with this request. Someone who came after it was sent stays, and so does an owner who lives elsewhere. */
export const leavers = (people: ListedPerson[], move: MoveOut) =>
  people.filter((p) => p.id === move.person || (move.whole && (p.flat === move.flat || !!p.otherFlats?.includes(move.flat)) && !p.elsewhere?.includes(move.flat) && (!p.since || p.since <= move.askedAt)));

/** Where someone who left wanted the money sent, and who wrote that: it may not be the one who paid. */
export const sendTo = ({ moves }: Extras, flat: string, leftOn: string) => moves.find((m) => m.flat === flat && m.closedOn === leftOn && m.payTo)?? null;

// Made-up mode --------------------------------------------------------------------

export function askToMove(extras: Extras, person: Person, { whole, lastDay, payTo }: Pick<MoveOut, 'whole' | 'lastDay' | 'payTo'>, now = Date.now()): Extras {
  if (person.livesElsewhere || ownMove(extras, person) || !canLeaveOn(lastDay, localIso(now).slice(0, 10))) return extras;
  return { ...extras, moves: [...extras.moves, { id: `m${extras.moves.length + 1}`, flat: person.flat, person: person.id, name: person.name, whole, lastDay, payTo, askedAt: localIso(now), closedOn: null }] };
}
export const cancelMove = (extras: Extras, person: Person): Extras => ({ ...extras, moves: extras.moves.filter((m) => m.id !== ownMove(extras, person)?.id) });
export const closeMoves = (extras: Extras, today: string, which: (move: MoveOut) => boolean): Extras => ({ ...extras, moves: extras.moves.map((m) => (!m.closedOn && which(m) ? { ...m, closedOn: today } : m)) });
