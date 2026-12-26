import { addDays, addMonths } from '@/i18n/translate';

import { spentIn } from './expenses';
import type { Extras, OtherMoney, Person, Statement } from './types';

// Monthly statements. The database must enforce the same rules once there is one.

type MoneyIn = (month: string) => number;

export const firstDay = (month: string) => `${month}-01`;
export const lastDay = (month: string) => addDays(firstDay(addMonths(month, 1)), -1);

/** The month whose statement comes next. Null until the opening balance is written. */
export function nextMonth({ books }: Extras) {
  const last = books.statements.at(-1);
  return last ? addMonths(last.month, 1) : (books.opening?.month ?? null);
}

/** A month can be closed only once it has ended. */
export function isReady(extras: Extras, today: string) {
  const month = nextMonth(extras);
  return !!month && month < today.slice(0, 7);
}

export const isPublished = ({ books }: Extras, month: string) => books.statements.some((s) => s.month === month);
export const findStatement = ({ books }: Extras, month: string) => books.statements.find((s) => s.month === month) ?? null;

/** Written once, for the start of the month the society begins with. It can be corrected until the first statement is out. */
export function writeOpening(extras: Extras, person: Person, amount: number, today: string): Extras {
  const { books } = extras;
  if (!person.committee || books.statements.length || !Number.isInteger(amount) || amount < 0) return extras;
  return { ...extras, books: { ...books, opening: { month: books.opening?.month ?? today.slice(0, 7), amount, by: person.name } } };
}

/** The next statement as it stands now. Changes made to months already published are carried in as one correction. */
export function draftStatement(extras: Extras, moneyIn: MoneyIn, other: OtherMoney | null) {
  const month = nextMonth(extras);
  if (!month) return null;
  const { opening: first, statements } = extras.books;
  const opening = statements.at(-1)?.closing ?? first!.amount;
  const correction = statements.reduce((sum, s) => sum + moneyIn(s.month) - spentIn(extras, s.month).amount - (s.received - s.spent + s.correction), 0);
  const received = moneyIn(month);
  const { amount: spent, kinds } = spentIn(extras, month);
  return {
    month, opening, received, other, correction, spent,
    kinds: kinds.filter((k) => k.amount).map(({ kind, amount }) => ({ kind, amount })),
    closing: opening + received + (other?.amount ?? 0) + correction - spent,
  };
}

/** Published for everyone, and never changed afterwards. `month` is the one the person looked at. */
export function publishStatement(extras: Extras, person: Person, month: string, moneyIn: MoneyIn, other: OtherMoney | null, today: string): Extras {
  const draft = draftStatement(extras, moneyIn, other);
  const wrongOther = other && !(Number.isInteger(other.amount) && other.amount > 0 && other.words.trim());
  if (!person.committee || !draft || draft.month !== month || !isReady(extras, today) || wrongOther) return extras;
  const statement: Statement = { ...draft, by: person.name, on: today };
  return { ...extras, books: { ...extras.books, statements: [...extras.books.statements, statement] } };
}
