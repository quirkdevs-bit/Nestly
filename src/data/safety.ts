import { addDays, type Phrase } from '@/i18n/translate';

import type { Extras, Person, SafetyItem } from './types';

// Things that must be renewed or checked by a date. The database must enforce the same rules once there is one.

export const safetyKinds = ['Fire certificate', 'Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Fire drill', 'Stairs and exits', 'Lift', 'Generator', 'Electrical check', 'Water tank cleaning', 'First aid box', 'Something else'] as const;

type Kind = SafetyItem['kind'];
type Say = (phrase: Phrase, ...values: (string | number)[]) => string;

/** The committee is told this many days before a date. A new certificate takes longer to get than a service visit. */
export const warnDays = (kind: Kind) => (kind === 'Fire certificate' ? 60 : 30);

/** Kept in place of what a person types, and so translated. */
export const WHOLE = 'The whole society';
/** Kinds that are often for every building at once. */
export const canBeWhole = (kind: Kind) => kind === 'Fire certificate' || kind === 'Fire drill';
export const placeOf = (t: Say, place: string) => (place === WHOLE ? t(WHOLE) : place);

export type SafetyState = 'passed' | 'close' | 'fine';
export const safetyState = ({ kind, dueOn }: SafetyItem, today: string): SafetyState => (dueOn < today ? 'passed' : dueOn <= addDays(today, warnDays(kind)) ? 'close' : 'fine');

/** Soonest date first, so anything overdue is at the top. */
export const safetyList = ({ safety }: Extras) => [...safety].sort((a, b) => a.dueOn.localeCompare(b.dueOn));

/** What the committee is alerted about, most urgent first. */
export const safetyAlerts = (extras: Extras, person: Person, today: string) =>
  person.committee ? safetyList(extras).filter((item) => safetyState(item, today) !== 'fine') : [];

/** `date` is the item's date, written out. */
export function dueText(t: Say, item: SafetyItem, today: string, date: string) {
  const passed = safetyState(item, today) === 'passed';
  if (item.kind === 'Fire certificate') return t(passed ? 'Ran out on {0}' : 'Valid until {0}', date);
  return t(passed ? 'The date passed on {0}' : 'Due by {0}', date);
}

// Fire safety --------------------------------------------------------------------

/** What fire safety is made of in most buildings. Not what the law asks of this one: Nestly doesn't know that. */
export const fireParts = ['Fire certificate', 'Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Electrical check', 'Fire drill', 'Stairs and exits'] as const satisfies readonly Kind[];

/** `items`: soonest date first, so the first one decides the state. */
export type FirePart = { kind: Kind; state: SafetyState | 'missing' | 'notNeeded'; items: SafetyItem[] };

export const fireList = (extras: Extras, today: string): FirePart[] =>
  fireParts.map((kind) => {
    const items = safetyList(extras).filter((item) => item.kind === kind);
    return { kind, items, state: items.length ? partState(items, today) : extras.fireNotNeeded.includes(kind) ? 'notNeeded' : 'missing' };
  });
const partState = (items: SafetyItem[], today: string) => safetyState(items[0], today);

/** Where the society stands. `empty`: nothing is written down at all. */
export function fireStanding(extras: Extras, today: string) {
  const parts = fireList(extras, today);
  const how = (state: FirePart['state']) => parts.filter((p) => p.state === state).length;
  const [passed, missing, close] = [how('passed'), how('missing'), how('close')];
  const state: 'empty' | 'care' | 'fine' = parts.every((p) => !p.items.length) ? 'empty' : passed || missing ? 'care' : 'fine';
  return { state, passed, missing, close };
}

export const setFireNeeded = (extras: Extras, person: Person, kind: Kind, needed: boolean): Extras =>
  person.committee && (needed || !extras.safety.some((s) => s.kind === kind))
    ? { ...extras, fireNotNeeded: [...extras.fireNotNeeded.filter((k) => k !== kind), ...(needed ? [] : [kind])] }
    : extras;

/** "05012028", as typed from a label, becomes 2028-01-05. Null when there is no such day. */
export function readLabelDate(digits: string): string | null {
  if (!/^\d{8}$/.test(digits)) return null;
  const [day, month, year] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const real = date.getUTCDate() === Number(day) && date.getUTCMonth() === Number(month) - 1;
  return real && Number(year) >= 2020 && Number(year) <= 2060 ? `${year}-${month}-${day}` : null;
}

export function addSafetyItem(extras: Extras, person: Person, item: Pick<SafetyItem, 'kind' | 'place' | 'dueOn'>): Extras {
  if (!person.committee) return extras;
  const id = `f${Math.max(0, ...extras.safety.map((s) => Number(s.id.slice(1)))) + 1}`;
  return { ...extras, safety: [...extras.safety, { ...item, id, renewed: null }], fireNotNeeded: extras.fireNotNeeded.filter((k) => k !== item.kind) };
}

/** Only a new date that is still to come clears an alert. */
export const renewSafetyItem = (extras: Extras, person: Person, id: string, dueOn: string, today: string): Extras =>
  person.committee && dueOn > today && extras.safety.some((s) => s.id === id)
    ? { ...extras, safety: extras.safety.map((s) => (s.id === id ? { ...s, dueOn, renewed: { by: person.name, on: today } } : s)) }
    : extras;

export const removeSafetyItem = (extras: Extras, person: Person, id: string): Extras =>
  person.committee ? { ...extras, safety: extras.safety.filter((s) => s.id !== id) } : extras;
