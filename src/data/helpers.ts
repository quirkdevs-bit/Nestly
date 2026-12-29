import { localIso } from '@/i18n/translate';

import type { Arrival, GateHelper, Helper, HelperDay, HelperKind, HelperSaid, HelperTime, Person } from './types';

// Daily help: people who come most days. A flat adds them once, the guard asks them once whether they work there, and then lets them in without asking the flat again.

export const helperKinds = ['House help', 'Cook', 'Driver', 'Child care', 'Nursing care', 'Car cleaning', 'Milk or newspaper', 'Something else'] as const satisfies readonly HelperKind[];

const HOUR = 60 * 60_000;
/** After this long without a recorded exit, the guard forgot it. The server has the same limit (`helper_stay`). */
export const STAY_MS = 16 * HOUR;

/** Newest day first, and each day's times in the order they came. An overnight stay belongs to the day it began. */
export function helperDays(times: { came: number; left: number | null }[]): HelperDay[] {
  const days = new Map<string, HelperTime[]>();
  for (const { came, left } of [...times].sort((a, b) => a.came - b.came)) {
    const at = localIso(came);
    const date = at.slice(0, 10);
    days.set(date, [...(days.get(date) ?? []), { came: at, left: left ? localIso(left) : null }]);
  }
  return [...days].map(([date, times]) => ({ date, times })).reverse();
}

/** The gate's list by name, one row for each person. The flat that added them first gives the name. */
export function gateHelpers(homes: { id: string; worksHere: boolean | null; helperId: string; name: string; kind: HelperKind; flat: string; ended?: boolean; tell?: boolean }[], inside: { id: string; helperId: string; came: number }[]): GateHelper[] {
  const all = [...new Set(homes.map((h) => h.helperId))].flatMap((helperId): GateHelper[] => {
    const now = inside.find((v) => v.helperId === helperId);
    const theirs = homes.filter((h) => h.helperId === helperId);
    const open = theirs.filter((h) => !h.ended && h.worksHere !== false);
    // One that every flat has ended is only needed until they have left.
    const shown = open.length ? open : now ? theirs : [];
    return shown.length ? [{ helperId, name: shown[0].name, kind: shown[0].kind, flats: shown.map((h) => h.flat), ask: open.filter((h) => h.worksHere === null).map(({ id, flat }) => ({ id, flat })), tell: open.some((h) => h.tell), inside: now ? { visit: now.id, came: localIso(now.came) } : null }] : [];
  });
  return all.sort((x, y) => x.name.localeCompare(y.name) || x.flats[0].localeCompare(y.flats[0]));
}

/** "402", "b402" and "B-402" all find B-402. */
export function findHelpers(all: GateHelper[], words: string) {
  const plain = (text: string) => text.toLowerCase().replace(/[\s-]/g, '');
  return all.filter((h) => [h.name, ...h.flats].some((text) => plain(text).includes(plain(words))));
}

// The made-up societies ----------------------------------------------------------

type Home = { id: string; helperId: string; society: Person['society']; flat: string; name: string; phone: string; kind: HelperKind; /** What they said at the gate, and when. Null until they are asked. */ worksHere: boolean | null; askedAt: number; tell: boolean };
type Entry = { id: string; helperId: string; came: number; left: number | null };
export type Help = { homes: Home[]; entries: Entry[] };

/** Made-up helpers. Here a phone number is the helper's id. */
export function newHelp(now = Date.now()): Help {
  const DAY = 24 * HOUR;
  const morning = new Date(now).setHours(7, 10, 0, 0);
  const home = (id: string, flat: string, name: string, phone: string, kind: HelperKind, worksHere: boolean | null = true): Home => ({ id, helperId: phone, society: 'running', flat, name, phone, kind, worksHere, askedAt: now - 60 * DAY, tell: false });
  const entries = Array.from({ length: 45 }, (_, i) => morning - (i + 1) * DAY)
    .filter((at) => new Date(at).getDay() !== 0)
    .map((came, i) => ({ id: `e${i}`, helperId: '9800000301', came, left: came + 2 * HOUR }));
  return {
    homes: [home('h1', 'B-402', 'Lakshmi', '9800000301', 'House help'), home('h2', 'B-203', 'Lakshmi', '9800000301', 'House help'), home('h3', 'A-301', 'Jonali', '9800000302', 'Cook', null)],
    entries,
  };
}

const isHere = (now: number) => (e: Entry) => !e.left && now - e.came < STAY_MS;
/** Seen by the flat: from the moment they said that they work there. */
const seen = (h: Home) => (e: Entry) => !!h.worksHere && e.helperId === h.helperId && e.came >= h.askedAt;
const ofFlat = (person: Person) => (h: Home) => h.society === person.society && h.flat === person.flat;

export function helpersOf({ homes, entries }: Help, person: Person, now = Date.now()): Helper[] {
  if (person.livesElsewhere) return [];
  const today = localIso(now).slice(0, 10);
  return homes.filter(ofFlat(person)).map((h) => {
    const { id, helperId, name, phone, kind, worksHere, tell } = h;
    return { id, helperId, name, phone, kind, worksHere, tell, cameToday: entries.filter(seen(h)).some((e) => localIso(e.came).startsWith(today)) };
  });
}

export const daysOf = ({ homes, entries }: Help, id: string) => {
  const home = homes.find((h) => h.id === id);
  return home ? helperDays(entries.filter(seen(home))) : [];
};

/** Each time one of this flat's helpers came. */
export const helpArrivals = ({ homes, entries }: Help, person: Person): Arrival[] =>
  person.livesElsewhere
    ? []
    : homes.filter(ofFlat(person)).flatMap((h) =>
        entries.filter(seen(h)).map((e) => ({ id: e.id, name: h.name, why: h.kind, came: localIso(e.came), left: e.left ? localIso(e.left) : null, answer: 'in' as const })),
      );

/** Null when this flat has that number on its list already. */
export function addHelper(help: Help, person: Person, { name, phone, kind }: Pick<Helper, 'name' | 'phone' | 'kind'>, now = Date.now()): Help | null {
  if (help.homes.some((h) => ofFlat(person)(h) && h.phone === phone)) return null;
  return { ...help, homes: [...help.homes, { id: `h${now}`, helperId: phone, society: person.society, flat: person.flat, name, phone, kind, worksHere: null, askedAt: 0, tell: false }] };
}

export const endHelper = (help: Help, person: Person, id: string): Help => ({ ...help, homes: help.homes.filter((h) => h.id !== id || !ofFlat(person)(h)) });

export const setHelperTell = (help: Help, person: Person, id: string, tell: boolean): Help => ({ ...help, homes: help.homes.map((h) => (h.id === id && ofFlat(person)(h) ? { ...h, tell } : h)) });

export const helpersAtGate = ({ homes, entries }: Help, now = Date.now()) => gateHelpers(homes.filter((h) => h.society === 'running'), entries.filter(isHere(now)));

/** Without an entry when they work for no flat. */
export function helperCame(help: Help, helperId: string, said: HelperSaid = {}, now = Date.now()): Help {
  const homes = Object.keys(said).length ? help.homes.map((h) => (h.helperId === helperId && h.worksHere === null && h.id in said ? { ...h, worksHere: said[h.id], askedAt: now } : h)) : help.homes;
  const stays = help.entries.some((e) => e.helperId === helperId && isHere(now)(e)) || !homes.some((h) => h.helperId === helperId && h.worksHere);
  if (stays) return homes === help.homes ? help : { ...help, homes };
  return { homes, entries: [...help.entries, { id: `e${now}`, helperId, came: now, left: null }] };
}

export const undoCame = (help: Help, id: string | null, said: HelperSaid): Help => ({
  homes: help.homes.map((h) => (h.id in said ? { ...h, worksHere: null, askedAt: 0 } : h)),
  entries: help.entries.filter((e) => e.id !== id),
});

export const helperLeft = (help: Help, id: string, left: number | null): Help => ({ ...help, entries: help.entries.map((e) => (e.id === id ? { ...e, left } : e)) });
