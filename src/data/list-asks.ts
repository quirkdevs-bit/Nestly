import { localIso } from '@/i18n/translate';

import { changePhone, getGatePhones, getPeople, mayAnswer, moveIn, phoneTaken } from './sample';
import type { GatePhone, ListAsk, ListedPerson, Person, Setup } from './types';

// Who may be let into a home: one committee member asks, a second one from another flat agrees. The database enforces the same rules.

/** `who`: whose number it is, or null for someone new and for a gate. */
export type OpenAsk = ListAsk & { asker: ListedPerson; who: ListedPerson | null; at: GatePhone | null };

/** Requests that still stand. One ends when either person leaves. */
export const listAsks = (setup: Setup, person: Person): OpenAsk[] => {
  const here = getPeople(person, setup);
  return setup.listAsks.flatMap((ask) => {
    const asker = here.find((p) => p.id === ask.by);
    const who = here.find((p) => p.id === ask.person) ?? null;
    const at = getGatePhones(person, setup).find((g) => g.id === ask.gate) ?? null;
    return asker && (who || !ask.person) && (at || !ask.gate) ? [{ ...ask, asker, who, at }] : [];
  });
};

export const canAnswerList = (setup: Setup, person: Person, ask: OpenAsk) => getPeople(person, setup).some((p) => p.id === person.id && mayAnswer(p, ask.asker));
export const listAsksToAnswer = (setup: Setup, person: Person) => listAsks(setup, person).filter((ask) => canAnswerList(setup, person, ask));

// Made-up mode --------------------------------------------------------------------

type New = Pick<ListAsk, 'what' | 'phone'> & Partial<ListAsk>;
const add = (setup: Setup, person: Person, ask: New, now: number): Setup => ({
  ...setup,
  listAsks: [...setup.listAsks, { person: null, gate: null, name: '', flat: null, kind: null, committee: false, ...ask, id: `q${Math.max(0, ...setup.listAsks.map((a) => Number(a.id.slice(1)))) + 1}`, by: person.id, on: localIso(now) }],
});
const without = (setup: Setup, out: (ask: ListAsk) => boolean): Setup => ({ ...setup, listAsks: setup.listAsks.filter((a) => !out(a)) });

export function askToAdd(setup: Setup, person: Person, added: Parameters<typeof moveIn>[2], now = Date.now()): Setup {
  if (moveIn(setup, person, added, now) === setup) return setup;
  return add(setup, person, { what: 'home', name: added.name.trim(), flat: added.flat, phone: added.phone, kind: added.kind, committee: added.role === 'committee' }, now);
}

/** A newer number takes the place of the last one asked for. */
export function askNumber(setup: Setup, person: Person, id: string, phone: string, now = Date.now()): Setup {
  if (id === person.id || changePhone(setup, person, id, phone) === setup) return setup;
  return add(without(setup, (a) => a.what === 'phone' && a.person === id), person, { what: 'phone', person: id, phone }, now);
}
export function askGateNumber(setup: Setup, person: Person, id: string, phone: string, now = Date.now()): Setup {
  if (!getGatePhones(person, setup).some((g) => g.id === id) || phoneTaken(phone, setup)) return setup;
  return add(without(setup, (a) => a.gate === id), person, { what: 'gate', gate: id, phone }, now);
}

export function answerList(setup: Setup, person: Person, id: string, yes: boolean, now = Date.now()): Setup {
  const ask = listAsksToAnswer(setup, person).find((a) => a.id === id);
  if (!ask) return setup;
  const rest = without(setup, (a) => a.id === id);
  if (!yes) return rest;
  if (ask.what === 'gate') return { ...rest, phones: { ...rest.phones, [ask.gate!]: ask.phone! } };
  if (ask.what === 'phone') return changePhone(rest, person, ask.person!, ask.phone!);
  // Asked by the first member, so that a third yes is needed for the committee.
  const { name, flat, phone, kind, asker } = ask;
  return moveIn(rest, { ...person, id: asker.id, flat: asker.flat! }, { name, flat, phone, kind, role: ask.committee ? 'committee' : 'resident' }, now);
}

export const takeBackList = (setup: Setup, person: Person, id: string): Setup => (listAsks(setup, person).some((a) => a.id === id) ? without(setup, (a) => a.id === id) : setup);
