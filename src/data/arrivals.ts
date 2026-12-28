import { addDays, localIso, todayIso } from '@/i18n/translate';

import type { Arrival, ArrivalDay, Person, Visitor, VisitorAnswer } from './types';

// Who came to a home in the last 90 days: visitors and daily help together.

export const ARRIVAL_DAYS = 90;

/** Newest day first, and the newest first within each day. */
export function arrivalDays(arrivals: Arrival[]): ArrivalDay[] {
  const days = new Map<string, Arrival[]>();
  for (const arrival of [...arrivals].sort((a, b) => b.came.localeCompare(a.came))) {
    const date = arrival.came.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), arrival]);
  }
  return [...days].map(([date, those]) => ({ date, arrivals: those }));
}

/** The made-up visitor this person has answered. */
export type Answered = { visitor: Visitor; answer: VisitorAnswer; at: string };
export const newAnswered = (visitor: Visitor, answer: VisitorAnswer): Answered => ({ visitor, answer, at: localIso(Date.now()) });

/** Made up, for a flat in the society that is already running. */
export function sampleArrivals(person: Person, answered: Answered | null): Arrival[] {
  if (person.society === 'new' || person.livesElsewhere) return [];
  const on = (daysAgo: number, clock: string) => `${addDays(todayIso(), -daysAgo)}T${clock}`;
  const past: Arrival[] = [
    { id: 'a1', name: 'Nilima', why: 'Guest', came: on(1, '18:10'), left: on(1, '21:40'), answer: 'in' },
    { id: 'a2', name: 'Jatin', why: 'Repair', came: on(1, '15:32'), left: null, answer: 'out' },
    { id: 'a3', name: 'Ajoy', why: 'Delivery', company: 'Amazon', came: on(2, '13:02'), left: null, answer: 'gate' },
    { id: 'a4', name: 'Bipul', why: 'Cab', plate: '4821', came: on(4, '06:15'), left: on(4, '06:25'), answer: 'in' },
    { id: 'a5', name: 'Ajoy', why: 'Delivery', came: on(9, '11:20'), left: null, answer: 'none' },
  ];
  if (!answered) return past;
  const { visitor, answer, at } = answered;
  return [{ id: visitor.id, name: visitor.name, why: visitor.reason, came: at, left: null, answer }, ...past];
}
