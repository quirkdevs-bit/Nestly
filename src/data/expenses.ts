import { addMonths } from '@/i18n/translate';

import type { Expense, Extras, Person, SpentKind } from './types';

// What the society spent. The database must enforce the same rules once there is one.

export const expenseKinds = ['Security guards', 'Cleaning', 'Lights and lifts', 'Water tankers', 'Lift service', 'Plumbing', 'Gardening', 'Repairs', 'Something else'] as const;
export const cancelReasons = ['The amount was wrong', 'It was added twice', 'Something else'] as const;

/** The months the accounts show: two before this one, and this one. */
export const accountMonths = (today: string) => [-2, -1, 0].map((n) => addMonths(today.slice(0, 7), n));
export const canBePaidOn = (date: string, today: string) => date <= today && accountMonths(today).includes(date.slice(0, 7));

const inMonth = ({ expenses }: Extras, month: string) => expenses.filter((e) => e.paidOn.startsWith(month));
const total = (expenses: Expense[]) => expenses.reduce((sum, e) => (e.cancelled ? sum : sum + e.amount), 0);

/** A month's spending. A cancelled expense stays in the list but is not counted. Credit paid back has no bill, and never shows whose it was. */
export function spentIn(extras: Extras, month: string) {
  const all = inMonth(extras, month);
  const returned = extras.credits.reduce((sum, c) => (c.paidBack?.on.startsWith(month) ? sum + c.amount : sum), 0);
  const kinds: { kind: SpentKind; amount: number; expenses: Expense[] }[] = expenseKinds
    .map((kind) => ({ kind, expenses: all.filter((e) => e.kind === kind).sort((a, b) => b.paidOn.localeCompare(a.paidOn)) }))
    .filter((k) => k.expenses.length)
    .map((k) => ({ ...k, amount: total(k.expenses) }));
  if (returned) kinds.push({ kind: 'Credit paid back', amount: returned, expenses: [] });
  return { amount: total(all) + returned, kinds: kinds.sort((a, b) => b.amount - a.amount) };
}

export const findExpense = ({ expenses }: Extras, id: string) => expenses.find((e) => e.id === id) ?? null;

type NewExpense = Pick<Expense, 'kind' | 'words' | 'amount' | 'paidOn'> & { bill: string | null };

export const canSeeAccounts = (extras: Extras, person: Person) => person.committee || person.ownHome || extras.tenantsSeeAccounts;

export const setTenantsSeeAccounts = (extras: Extras, person: Person, on: boolean): Extras => (person.committee ? { ...extras, tenantsSeeAccounts: on } : extras);

/** Every expense needs an amount, a day and what it was for. One without a bill says so to everyone. */
export function addExpense(extras: Extras, person: Person, expense: NewExpense, today: string): Extras {
  const { kind, words, amount, paidOn, bill } = expense;
  const complete = Number.isInteger(amount) && amount > 0 && bill !== '' && canBePaidOn(paidOn, today) && (kind !== 'Something else' || !!words.trim());
  if (!person.committee || !complete) return extras;
  const { expenses } = extras;
  return { ...extras, expenses: [...expenses, { ...expense, words: words.trim(), id: `e${expenses.length + 1}`, addedBy: person.name, addedOn: today, cancelled: null }] };
}

/** Cancelled with a reason, never deleted, so residents can see that it was there. */
export const cancelExpense = (extras: Extras, person: Person, id: string, reason: (typeof cancelReasons)[number], today: string): Extras =>
  person.committee && findExpense(extras, id)?.cancelled === null
    ? { ...extras, expenses: extras.expenses.map((e) => (e.id === id ? { ...e, cancelled: { by: person.name, on: today, reason } } : e)) }
    : extras;
