import type { Checks, CommitteeData, PaymentToCheck } from './types';

/** What reached the bank for this payment, as far as the answers say. */
export const foundIn = (checks: Checks, { id, amount }: Pick<PaymentToCheck, 'id' | 'amount'>) => {
  const answer = checks[id];
  return typeof answer === 'number' ? answer : answer === 'found' ? amount : 0;
};

/** The committee's figures after the answers given so far. Only a payment found in the bank lowers what a flat owes. */
export function applyChecks(data: CommitteeData, checks: Checks): CommitteeData {
  return {
    ...data,
    paymentsToCheck: data.paymentsToCheck.filter((p) => !checks[p.id]),
    owing: data.owing
      .map(({ flat, amount }) => ({ flat, amount: data.paymentsToCheck.reduce((left, p) => (p.flat === flat ? left - foundIn(checks, p) : left), amount) }))
      .filter((o) => o.amount > 0),
  };
}

/** Totals for the committee's home. Every flat is billed the same amount, plus what it still owed from before; a flat counts as paid once it owes nothing. */
export function summarise({ blocks, owing, monthlyAmount, earlier }: CommitteeData) {
  const perBlock = blocks.map(({ name, floors, flatsPerFloor, flats = floors * flatsPerFloor }) => {
    return { name, flats, paid: flats - owing.filter((o) => o.flat.startsWith(`${name}-`)).length };
  });
  const flats = perBlock.reduce((sum, b) => sum + b.flats, 0);
  const billed = flats * monthlyAmount + earlier;
  const owed = owing.reduce((sum, o) => sum + o.amount, 0);
  return { flats, paid: flats - owing.length, billed, collected: billed - owed, owed, blocks: perBlock };
}
