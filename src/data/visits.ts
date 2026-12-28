import { isToday, localIso, type Phrase } from '@/i18n/translate';

import { getFlatReply, getToldAnswer } from './sample';
import type { Company, Expected, FlatAnswer, HelperKind, Parcel, Reason, Visit, Visitor, VisitorAnswer, Why } from './types';

/** The server has the same list (`private.is_company`). */
export const companies = ['Amazon', 'Flipkart', 'Meesho', 'Swiggy', 'Zomato', 'Blinkit', 'Courier or post'] as const satisfies readonly Company[];

type Say = (phrase: Phrase, ...values: string[]) => string;

/** Why someone came, with the company or the cab's number when it is known. */
export const whyOf = (t: Say, { reason, company, plate }: Omit<Why, 'reason'> & { reason: Reason | HelperKind }) =>
  company ? t('Delivery: {0}', t(company)) : plate ? t('Cab, number ending {0}', plate) : t(reason);

/** Who stands at the gate and why, in one line. */
export const whoAndWhy = (t: Say, visitor: Why & { name: string }) => (visitor.reason === 'Repair' ? t('{0}, for a repair', visitor.name) : t('{0}, {1}', visitor.name, whyOf(t, visitor)));

export const expectedName = (t: Say, { company, plate }: Expected) => (company ? t(company) : t('Cab, number ending {0}', plate!));

export const expectedToday = (all: Expected[]) => all.filter((e) => isToday(e.madeAt));

/** Asking twice for the same one changes what the guard should do, and never lets in two. */
export function addExpected(all: Expected[], wanted: Omit<Expected, 'id' | 'madeAt'>): { all: Expected[]; id: string } {
  const same = expectedToday(all).find((e) => e.company === wanted.company && e.plate === wanted.plate);
  const id = same?.id ?? `x${Date.now()}`;
  return { id, all: [{ ...wanted, id, madeAt: localIso(Date.now()) }, ...all.filter((e) => e !== same)] };
}

/** How long the guard waits for the app before phoning the flat. */
export const WAIT_SECONDS = 60;

type Details = Pick<Visit, 'flat' | 'reason' | 'company' | 'plate' | 'name' | 'phone' | 'guardId'>;

/** A new visit. A guest whose code was accepted, and what the flat said it expects, has its answer; anyone else waits for the flat. */
export function newVisit(visits: Visit[], details: Details, code: string | null = null): Visit {
  const now = Date.now();
  const told = !code && getToldAnswer(visits, details);
  return { ...details, id: `v${visits.length + 1}`, code, askedAt: now, answer: code ? { result: 'in', how: 'code', at: now } : told ? { result: told, how: 'told', at: now } : null, done: false, leftAt: null };
}

/** The first answer stands: what is already recorded, or else what the flat has said in the app. */
export const answerOf = (visit: Visit, now: number) => visit.answer ?? getFlatReply(visit, now);

export const secondsLeft = (visit: Visit, now: number) =>
  Math.min(WAIT_SECONDS, Math.max(0, WAIT_SECONDS - Math.floor((now - visit.askedAt) / 1000)));

/** Records what the flat said by phone, unless an answer is already there. */
export const recordCall = (visits: Visit[], id: string, result: FlatAnswer['result'], now: number) =>
  visits.map((v) => (v.id === id ? { ...v, answer: answerOf(v, now) ?? { result, how: 'phone' as const, at: now } } : v));

/** Longer ago than this, a call is not about a wrong tap. */
const CHANGE_MS = 30 * 60_000;

/** Visitors whose answer the flat may still change by phone, newest first. A guest with a code was let in by the code. */
export const canChange = (visits: Visit[], now: number) =>
  visits.filter((v) => v.done && !v.leftAt && v.answer && v.answer.how !== 'code' && now - v.answer.at < CHANGE_MS).sort((a, b) => b.answer!.at - a.answer!.at);

/** The new answer still has to be seen by the guard. */
export const changeAnswer = (visits: Visit[], id: string, result: VisitorAnswer, now: number) =>
  visits.map((v) => (v.id === id && canChange([v], now).length ? { ...v, answer: { result, how: 'phone' as const, at: now }, done: false } : v));

/** The guard has seen the answer. Only then does an allowed visitor count as inside. */
export const finish = (visits: Visit[], id: string, now: number) =>
  visits.map((v) => {
    const answer = answerOf(v, now);
    return v.id === id && answer ? { ...v, answer, done: true } : v;
  });

export const setLeft = (visits: Visit[], id: string, leftAt: number | null) => visits.map((v) => (v.id === id ? { ...v, leftAt } : v));

/** Newest first. */
export const insideNow = (visits: Visit[]) =>
  visits.filter((v) => v.done && v.answer?.result === 'in' && !v.leftAt).sort((a, b) => (b.answer?.at ?? 0) - (a.answer?.at ?? 0));

/** Parcels waiting to be collected, oldest first. */
export const keptParcels = (visits: Visit[]) =>
  visits.filter((v) => v.done && v.answer?.result === 'gate' && !v.leftAt).sort((a, b) => a.answer!.at - b.answer!.at);

/** What to tell the guard. */
export const orders = { in: 'Let them in', out: 'Do not let in', gate: 'Keep the parcel', none: 'Do not let in' } as const satisfies Record<FlatAnswer['result'], string>;

export const newParcel = ({ id, name, company }: Visitor): Parcel => ({ id, name, company, at: localIso(Date.now()) });
