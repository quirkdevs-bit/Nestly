import { localIso } from '@/i18n/translate';

import { isOwn } from './own';
import { billedTo } from './setup';
import type { CheckedPayment, CheckResult, PaymentState, Person, Receipt, Setup, SocietyPayment } from './types';

// Payments of a society set up in the app. The rules below must also be enforced by the database once there is one.

/** What reached the bank. */
export const reached = (p: SocietyPayment) => (p.result === 'found' ? (p.found ?? p.amount) : 0);

/** What one flat still owes: its bills minus the payments found in the bank. Never stored. */
export function dueFor(setup: Setup, flat: string) {
  const billed = billedTo(setup, flat);
  if (!billed) return null;
  const found = setup.payments.reduce((sum, p) => (p.flat === flat ? sum + reached(p) : sum), 0);
  // Money pays the oldest dues first.
  return billed.amount > found ? { ...billed, amount: billed.amount - found, earlier: Math.max(0, billed.earlier - found) } : null;
}

const latest = ({ payments }: Setup, flat: string) => payments.filter((p) => p.flat === flat).at(-1);

/** What one person sees of it. A payment being checked shows even if the last resident made it, so that nobody pays twice; a missing one is not theirs to answer. */
export function ownPaymentState(setup: Setup, person: Person) {
  const state = paymentState(setup, person.flat);
  return state === 'missing' && !isOwn(person, person.flat, latest(setup, person.flat)!.reportedAt) ? null : state;
}

/** What was looked for and not found. */
export const missingAmount = (setup: Setup, person: Person) => (ownPaymentState(setup, person) === 'missing' ? latest(setup, person.flat)!.amount : null);

/** Where the flat's payment stands. The same for everyone living there, so that nobody pays a second time. */
export function paymentState(setup: Setup, flat: string): PaymentState | null {
  const payment = latest(setup, flat);
  if (payment?.result === 'missing') return 'missing';
  return payment && !payment.result ? (payment.why === 'unsure' ? 'unsure' : 'paid') : null;
}

const closeMissing = (payments: SocietyPayment[], flat: string) =>
  payments.map((p) => (p.flat === flat && p.result === 'missing' ? { ...p, result: 'closed' as const } : p));

/** A resident only reports a payment, for their own flat. One at a time: a second report would be a second payment. */
export function reportPayment(setup: Setup, person: Person, how: 'paid' | 'unsure', now = Date.now()): Setup {
  const due = dueFor(setup, person.flat);
  const state = paymentState(setup, person.flat);
  if (!due || state === 'paid' || state === 'unsure') return setup;
  // Asked to look again: it is still the same payment, whatever is due by now.
  const same = state === 'missing' ? latest(setup, person.flat) : null;
  const payment: SocietyPayment = {
    id: `n${setup.payments.length + 1}`,
    flat: person.flat,
    paidBy: person.name,
    amount: same?.amount ?? due.amount,
    earlier: same?.earlier ?? due.earlier,
    month: same?.month ?? due.month,
    reportedAt: localIso(now),
    reference: null,
    why: state === 'missing' ? 'again' : how === 'unsure' ? 'unsure' : null,
    result: null,
    checkedBy: null,
    receipt: null,
  };
  return { ...setup, payments: [...closeMissing(setup.payments, person.flat), payment] };
}

/** The resident agrees that no money left their account, so they can pay. */
export const acceptMissing = (setup: Setup, person: Person): Setup =>
  paymentState(setup, person.flat) === 'missing' ? { ...setup, payments: closeMissing(setup.payments, person.flat) } : setup;

/** Payments this person may check, oldest first. Never their own flat's. */
export const paymentsFor = ({ payments }: Setup, person: Person) => (person.committee ? payments.filter((p) => !p.result && p.flat !== person.flat) : []);

/** Records what the bank account shows. `null` undoes this person's own answer, unless the flat has already acted on it. */
export function checkPayment(setup: Setup, person: Person, id: string, result: CheckResult | number | null): Setup {
  const payment = setup.payments.find((p) => p.id === id);
  if (!payment || !person.committee || payment.flat === person.flat) return setup;
  if (result ? payment.result : payment.checkedBy !== person.id || payment.result === 'closed' || latest(setup, payment.flat) !== payment) return setup;
  return answer(setup, person, payment, result);
}

function answer(setup: Setup, person: Person, payment: SocietyPayment, said: CheckResult | number | null): Setup {
  const result = typeof said === 'number' ? 'found' : said;
  const last = Math.max(0, ...setup.payments.map((p) => Number(p.receipt?.slice(-4) ?? 0)));
  const receipt = result === 'found' ? `PC-${payment.month.slice(0, 4)}-${String(last + 1).padStart(4, '0')}` : null;
  const answered = { ...payment, result, found: typeof said === 'number' ? said : undefined, checkedBy: result && person.id, receipt };
  return { ...setup, payments: setup.payments.map((p) => (p === payment ? answered : p)) };
}

/** Answers that still stand, newest first. */
export const checkedPayments = (setup: Setup, person: Person, nameOf: (id: string | null) => string): CheckedPayment[] =>
  (person.committee ? setup.payments : [])
    .filter((p) => (p.result === 'found' || p.result === 'missing') && p.flat !== person.flat)
    .reverse()
    .map(({ id, flat, paidBy, amount, found, reportedAt, result, checkedBy }) => ({ id, flat, paidBy, amount: found ?? amount, reportedAt, result: result as CheckResult, checkedBy: nameOf(checkedBy), waiting: setup.payments.some((p) => p.flat === flat && !p.result) }));

/** Puts a wrong answer right, whoever gave it. */
export function correctPayment(setup: Setup, person: Person, id: string, to: CheckResult | number): Setup {
  const wrong = checkedPayments(setup, person, () => '').find((p) => p.id === id);
  return wrong && !wrong.waiting && wrong.result !== to ? answer(setup, person, setup.payments.find((p) => p.id === id)!, to) : setup;
}

export function lastReceipt({ payments }: Setup, flat: string, since = ''): Receipt | null {
  const p = payments.filter((x) => x.flat === flat && x.receipt && x.reportedAt >= since).at(-1);
  return p ? { flat, month: p.month, amount: reached(p), earlier: Math.min(p.earlier, reached(p)), paidBy: p.paidBy, paidOn: p.reportedAt.slice(0, 10), number: p.receipt! } : null;
}
