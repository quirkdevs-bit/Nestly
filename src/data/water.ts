import type { Phrase } from '@/i18n/translate';
import { addDays, localIso } from '@/i18n/translate';

import type { Person, Water, WaterSupply, WaterTime } from './types';

// When water usually comes, and when it did. The database enforces the same rules.

export const WATER_DAYS = 30;
/** Water that "runs" longer than this has stopped, and nobody wrote it down. As in the database. */
const STAY_MS = 12 * 60 * 60_000;

export const noWater: Water = { times: [], supplies: [], since: null };

/** A society uses this once its committee has written a usual time. */
export const usesWater = ({ times }: Water) => times.length > 0;

const dayOf = (at: number) => localIso(at).slice(0, 10);
export const byTime = (times: WaterTime[]) => [...times].sort((a, b) => a.from.localeCompare(b.from));
export const runningWater = ({ supplies }: Water, now = Date.now()): WaterSupply | null => supplies.find((s) => !s.stopped && now - s.came < STAY_MS) ?? null;

/** Oldest first. */
export const waterOn = ({ supplies }: Water, date: string) => supplies.filter((s) => dayOf(s.came) === date).sort((a, b) => a.came - b.came);

/** How today stands. `late`: a usual time has begun and nothing is written down. `none`: all of today's times are over without a word. */
export function waterNow(water: Water, now = Date.now()): { state: 'running' | 'came'; supply: WaterSupply } | { state: 'soon' | 'late'; time: WaterTime } | { state: 'none' } {
  const running = runningWater(water, now);
  if (running) return { state: 'running', supply: running };
  const last = waterOn(water, dayOf(now)).at(-1);
  if (last) return { state: 'came', supply: last };
  const clock = localIso(now).slice(11);
  const time = byTime(water.times).find((t) => t.to > clock);
  return time ? { state: time.from > clock ? 'soon' : 'late', time } : { state: 'none' };
}

/** One short line for the home page. */
export function waterNote(t: (phrase: Phrase, ...values: (string | number)[]) => string, clock: (time: string) => string, water: Water, now = Date.now()) {
  const today = waterNow(water, now);
  if (today.state === 'running') return t('Running since {0}', clock(localIso(today.supply.came)));
  if (today.state === 'came') return t('Came {0}', clock(localIso(today.supply.came)));
  if (today.state === 'soon') return t('Usually comes at {0}', clock(`T${today.time.from}`));
  return t(today.state === 'late' ? 'Not yet today' : 'Nothing written down today');
}

/** The days before today, newest first. Days before anything was ever written down are left out: nobody knows about them. */
export function waterDays(water: Water, days: number, now = Date.now()) {
  const today = dayOf(now);
  const first = water.since === null ? today : dayOf(water.since);
  return Array.from({ length: days }, (_, i) => addDays(today, -i - 1))
    .filter((date) => date >= first)
    .map((date) => ({ date, supplies: waterOn(water, date) }));
}

export const dayParts = ['In the morning', 'In the afternoon', 'In the evening'] as const;
export type DayPart = (typeof dayParts)[number];
const hours: Record<DayPart, [from: number, to: number]> = { 'In the morning': [4, 12], 'In the afternoon': [12, 17], 'In the evening': [17, 23.5] };
const LAST = 23.5;
const LONGEST = 5;
const written = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`;
const halves = (from: number, to: number) => Array.from({ length: (to - from) * 2 }, (_, i) => written(from + i / 2));
/** Every half hour in which water can begin to come. */
export const startsIn = (part: DayPart) => halves(...hours[part]);
export const endsAfter = (from: string) => {
  const start = Number(from.slice(0, 2)) + (from.endsWith('30') ? 0.5 : 0);
  return halves(start + 0.5, Math.min(LAST, start + LONGEST) + 0.5);
};
/** From the address of a page, so it may be anything. */
export const isStart = (value: unknown): value is string => dayParts.some((part) => startsIn(part).includes(value as string));

// Made-up mode --------------------------------------------------------------------

export function addWaterTime(water: Water, person: Person, { from, to }: Omit<WaterTime, 'id'>): Water | null {
  if (!person.committee || to <= from || water.times.some((t) => t.from < to && t.to > from)) return null;
  return { ...water, times: [...water.times, { id: `w${Math.max(0, ...water.times.map((t) => Number(t.id.slice(1)))) + 1}`, from, to }] };
}
export const removeWaterTime = (water: Water, person: Person, id: string): Water => (person.committee ? { ...water, times: water.times.filter((t) => t.id !== id) } : water);

export function waterCame(water: Water, now: number): { water: Water; id: string } {
  const running = runningWater(water, now);
  if (running) return { water, id: running.id };
  const id = `s${now}`;
  return { water: { ...water, supplies: [{ id, came: now, stopped: null }, ...water.supplies], since: water.since ?? now }, id };
}
export const undoWaterCame = (water: Water, id: string): Water => ({ ...water, supplies: water.supplies.filter((s) => s.id !== id) });
export const waterStopped = (water: Water, id: string, at: number | null): Water => ({ ...water, supplies: water.supplies.map((s) => (s.id === id ? { ...s, stopped: at } : s)) });

/** MADE-UP DATA. The mornings are steady and the evenings are not. Nothing is written for later today. */
export function sampleWater(today: string, now: number): Water {
  const at = (date: string, clock: string) => new Date(`${date}T${clock}`).getTime();
  const supplies = Array.from({ length: WATER_DAYS + 1 }, (_, i) => i).flatMap((ago) => {
    const date = addDays(today, -ago);
    const late = String(5 + ((ago * 7) % 20)).padStart(2, '0');
    return [
      ...(ago % 13 !== 3 ? [[`06:${late}`, ago === 5 ? null : `07:${late}`]] : []),
      ...(ago && ago % 4 !== 3 ? [[`17:${late}`, `18:${late}`]] : []),
    ].map(([came, stopped], n) => ({ id: `s${ago}-${n}`, came: at(date, came!), stopped: stopped && at(date, stopped) }));
  });
  const past = supplies.filter((s) => s.came <= now).map((s) => ({ ...s, stopped: s.stopped && s.stopped <= now ? s.stopped : null })).sort((a, b) => b.came - a.came);
  return { times: [{ id: 'w1', from: '06:00', to: '08:00' }, { id: 'w2', from: '17:00', to: '18:30' }], supplies: past, since: past.at(-1)?.came ?? null };
}
