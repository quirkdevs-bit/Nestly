import type { Credit, Extras, ListedPerson, Person } from './types';

// Credit when someone moves out. The database has the same rules, and more: it knows who paid.

export const creditOf = ({ credits }: Extras, flat: string) => credits.filter((c) => c.flat === flat && !c.heldOn).reduce((sum, c) => sum + c.amount, 0);

/** Someone who already lived there when it was paid keeps it. Someone who came later has no claim to it. */
const keeps = (p: ListedPerson, credit: Credit) => p.flat === credit.flat && (!p.since || p.since.slice(0, 10) < credit.paidOn);
const leaves = (credit: Credit, staying: ListedPerson[], flat: string) => credit.flat === flat && !credit.heldOn && !staying.some((p) => keeps(p, credit));

/** What would have to be paid back if only these people stayed. */
export const creditToHold = ({ credits }: Extras, staying: ListedPerson[], flat: string) => credits.filter((c) => leaves(c, staying, flat)).reduce((sum, c) => sum + c.amount, 0);

/** Takes that credit out of the flat's account. The next resident never gets it. */
export const holdCredit = (extras: Extras, staying: ListedPerson[], flat: string, today: string): Extras =>
  creditToHold(extras, staying, flat) ? { ...extras, credits: extras.credits.map((c) => (leaves(c, staying, flat) ? { ...c, heldOn: today } : c)) } : extras;

/** Held credit, for the committee. What still has to be paid back comes first. */
export const heldCredits = ({ credits }: Extras, person: Person) =>
  person.committee ? credits.filter((c) => c.heldOn).sort((a, b) => Number(!!a.paidBack) - Number(!!b.paidBack) || a.heldOn!.localeCompare(b.heldOn!)) : [];

export const canBePaidBackOn = (credit: Credit, date: string, today: string) => !!credit.heldOn && date >= credit.heldOn && date <= today;

const change = (extras: Extras, id: string, paidBack: Credit['paidBack']): Extras => ({ ...extras, credits: extras.credits.map((c) => (c.id === id ? { ...c, paidBack } : c)) });

/** Never by someone from the same flat. */
export function payBack(extras: Extras, person: Person, id: string, on: string, today: string): Extras {
  const credit = heldCredits(extras, person).find((c) => c.id === id);
  return credit && !credit.paidBack && credit.flat !== person.flat && canBePaidBackOn(credit, on, today) ? change(extras, id, { by: person.name, on }) : extras;
}

export const undoPayBack = (extras: Extras, person: Person, id: string): Extras =>
  heldCredits(extras, person).some((c) => c.id === id && c.paidBack) ? change(extras, id, null) : extras;
