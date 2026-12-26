import { addDays } from '@/i18n/translate';

import type { Extras, Person, SafetyItem } from './types';

// Things that must be renewed or checked by a date. The database must enforce the same rules once there is one.

export const safetyKinds = ['Fire extinguisher', 'Fire alarm', 'Fire pump and hoses', 'Lift', 'Generator', 'Electrical check', 'Water tank cleaning', 'First aid box', 'Something else'] as const;

/** The committee is told this many days before a date. */
const WARN_DAYS = 30;

export type SafetyState = 'passed' | 'close' | 'fine';
export const safetyState = ({ dueOn }: SafetyItem, today: string): SafetyState => (dueOn < today ? 'passed' : dueOn <= addDays(today, WARN_DAYS) ? 'close' : 'fine');

/** Soonest date first, so anything overdue is at the top. */
export const safetyList = ({ safety }: Extras) => [...safety].sort((a, b) => a.dueOn.localeCompare(b.dueOn));

/** What the committee is alerted about, most urgent first. */
export const safetyAlerts = (extras: Extras, person: Person, today: string) =>
  person.committee ? safetyList(extras).filter((item) => safetyState(item, today) !== 'fine') : [];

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
  return { ...extras, safety: [...extras.safety, { ...item, id, renewed: null }] };
}

/** Only a new date that is still to come clears an alert. */
export const renewSafetyItem = (extras: Extras, person: Person, id: string, dueOn: string, today: string): Extras =>
  person.committee && dueOn > today && extras.safety.some((s) => s.id === id)
    ? { ...extras, safety: extras.safety.map((s) => (s.id === id ? { ...s, dueOn, renewed: { by: person.name, on: today } } : s)) }
    : extras;

export const removeSafetyItem = (extras: Extras, person: Person, id: string): Extras =>
  person.committee ? { ...extras, safety: extras.safety.filter((s) => s.id !== id) } : extras;
