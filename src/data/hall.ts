import { addMonths, localIso } from '@/i18n/translate';

import { isOwn } from './own';
import type { Extras, HallBooking, HallPart, Person } from './types';

// The community hall, for societies that turn it on. The database must enforce the same rules once there is one.

export const hallParts: Record<HallPart, { label: 'Morning' | 'Evening' | 'Whole day'; from: string; to: string }> = {
  morning: { label: 'Morning', from: '09:00', to: '14:00' },
  evening: { label: 'Evening', from: '16:00', to: '22:00' },
  whole: { label: 'Whole day', from: '09:00', to: '22:00' },
};
export const hallReasons = ['Family function', 'Birthday', 'Puja or prayer', 'Meeting', 'Something else'] as const;

/** The months residents may ask for: this one and the next two. */
export const hallMonths = (today: string) => [0, 1, 2].map((n) => addMonths(today.slice(0, 7), n));
export const canAskFor = (date: string, today: string) => date >= today && hallMonths(today).includes(date.slice(0, 7));

const holds = (b: HallBooking) => b.state === 'asked' || b.state === 'booked';
export const isOwnBooking = (person: Person, b: HallBooking) => isOwn(person, b.flat, b.askedAt);
const committeeFor = (person: Person, b: HallBooking) => person.committee && person.flat !== b.flat;
const change = (extras: Extras, id: string, to: Partial<HallBooking>): Extras => ({
  ...extras,
  hall: { ...extras.hall, bookings: extras.hall.bookings.map((b) => (b.id === id ? { ...b, ...to } : b)) },
});

/** A request holds its time until it is answered, so two flats never wait for the same one. */
export const isFree = ({ hall }: Extras, date: string, part: HallPart) =>
  !hall.bookings.some((b) => holds(b) && b.date === date && (b.part === part || b.part === 'whole' || part === 'whole'));

export const isFull = (extras: Extras, date: string) => !isFree(extras, date, 'morning') && !isFree(extras, date, 'evening');

/** Bookings from today on, soonest first. */
export const comingBookings = ({ hall }: Extras, today: string) =>
  hall.bookings.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || hallParts[a.part].from.localeCompare(hallParts[b.part].from));

/** What other flats may see: the day and time, never who asked or why. */
export const takenTimes = (extras: Extras, person: Person, today: string) =>
  comingBookings(extras, today).filter((b) => holds(b) && !isOwnBooking(person, b)).map(({ id, date, part, state }) => ({ id, date, part, state }));

export const requestsToAnswer = (extras: Extras, person: Person, today: string) =>
  comingBookings(extras, today).filter((b) => b.state === 'asked' && committeeFor(person, b));

/** One booking, for the flat that asked and for the committee. */
export const findBooking = ({ hall }: Extras, person: Person, id: string) =>
  hall.bookings.find((b) => b.id === id && (isOwnBooking(person, b) || person.committee)) ?? null;

/** A flat holds at most this many times that are still to come, so that others get a turn. */
export const MOST_BOOKINGS = 3;
export const holdsMany = ({ hall }: Extras, person: Person, today: string) => hall.bookings.filter((b) => isOwnBooking(person, b) && holds(b) && b.date >= today).length >= MOST_BOOKINGS;

export function askForHall(extras: Extras, person: Person, ask: Pick<HallBooking, 'date' | 'part' | 'reason'>, today: string, now = Date.now()): Extras {
  const { hall } = extras;
  if (!hall.on || holdsMany(extras, person, today) || !canAskFor(ask.date, today) || !isFree(extras, ask.date, ask.part)) return extras;
  const booking: HallBooking = { ...ask, id: `h${hall.bookings.length + 1}`, flat: person.flat, name: person.name, charge: hall.charge, askedAt: localIso(now), state: 'asked', answeredBy: null };
  return { ...extras, hall: { ...hall, bookings: [...hall.bookings, booking] } };
}

/** Nobody answers their own flat's request. */
export function answerRequest(extras: Extras, person: Person, id: string, yes: boolean): Extras {
  const booking = extras.hall.bookings.find((b) => b.id === id);
  if (!booking || booking.state !== 'asked' || !committeeFor(person, booking)) return extras;
  return change(extras, id, { state: yes ? 'booked' : 'refused', answeredBy: person.id });
}

/** By the flat itself, or by the committee once it is booked. */
export function cancelBooking(extras: Extras, person: Person, id: string): Extras {
  const booking = extras.hall.bookings.find((b) => b.id === id);
  if (!booking || !(isOwnBooking(person, booking) ? holds(booking) : booking.state === 'booked' && person.committee)) return extras;
  return change(extras, id, { state: 'cancelled' });
}

export const setHall = (extras: Extras, person: Person, to: { on?: boolean; charge?: number }): Extras =>
  person.committee ? { ...extras, hall: { ...extras.hall, ...to } } : extras;
