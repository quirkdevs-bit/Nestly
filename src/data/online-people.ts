import { localIso } from '@/i18n/translate';
import { server } from '@/server';

import { need, RUPEE } from './online';
import type { Names } from './online-shared';
import type { Credit, GatePhone, HomeKind, ListAsk, ListedPerson, SharedWork } from './types';

// People on the online project, for the committee: who lives where, who is on the committee, and credit of those who left.

type Ask = { id: string; person: string; by: string; on: string };
export type People = { listed: ListedPerson[]; guards: ListedPerson[]; asks: Ask[]; listAsks: ListAsk[]; gates: GatePhone[]; held: Credit[]; flatIds: Record<string, string> };

const day = (at: string) => localIso(Date.parse(at)).slice(0, 10);

export async function loadPeople(names: Names): Promise<People> {
  const [homes, members, phones, asks, flats, guards, shifts, held, wanted, gates, gatePhones] = await Promise.all([
    need(server!.from('residences').select('person_id, kind, first_day, lives_here, flats(name)').is('ended_on', null).order('lives_here', { ascending: false })) as unknown as Promise<{ person_id: string; kind: HomeKind; first_day: string; lives_here: boolean; flats: { name: string } }[]>,
    need(server!.from('committee_members').select('person_id').is('ended_on', null)),
    need(server!.from('sign_ins').select('person_id, phone').not('person_id', 'is', null)),
    need(server!.from('committee_asks').select('id, person_id, asked_by, asked_at').eq('state', 'waiting').order('asked_at')),
    need(server!.from('flats').select('id, name').order('block').order('number')),
    need(server!.from('guards').select('id, name').is('ended_on', null).order('name')),
    need(server!.from('shifts').select('guard_id').is('ended_at', null)),
    loadHeld(names),
    need(server!.from('list_asks').select('id, what, person_id, gate_id, name, phone, kind, committee, asked_by, asked_at, flats(name)').eq('state', 'waiting').order('asked_at')) as unknown as Promise<{ id: string; what: ListAsk['what']; person_id: string | null; gate_id: string | null; name: string | null; phone: string | null; kind: HomeKind | null; committee: boolean; asked_by: string; asked_at: string; flats: { name: string } | null }[]>,
    need(server!.from('gates').select('id, number').order('number')),
    need(server!.from('sign_ins').select('gate_id, phone').not('gate_id', 'is', null)),
  ]);
  const listed: ListedPerson[] = [];
  for (const { person_id: id, kind, first_day, lives_here, flats: flat } of homes) {
    const known = listed.find((p) => p.id === id);
    // The first is the one they live in.
    if (known) known.otherFlats = [...(known.otherFlats ?? []), flat.name];
    else {
      const phone = phones.find((p) => p.person_id === id)?.phone.slice(2) ?? null;
      listed.push({ id, name: names[id] ?? '', role: members.some((m) => m.person_id === id) ? 'committee' : 'resident', flat: flat.name, phone, kind, since: first_day });
    }
    if (lives_here === false) {
      const who = listed.find((p) => p.id === id)!;
      who.elsewhere = [...(who.elsewhere ?? []), flat.name];
    }
  }
  return {
    listed,
    guards: guards.map((g) => ({ id: g.id, name: g.name, role: 'guard', flat: null, phone: null, kind: null, onDuty: shifts.some((s) => s.guard_id === g.id) })),
    asks: asks.map((a) => ({ id: a.id, person: a.person_id, by: a.asked_by, on: localIso(Date.parse(a.asked_at)) })),
    listAsks: wanted.map((a) => ({ id: a.id, what: a.what, person: a.person_id, gate: a.gate_id, name: a.name ?? names[a.person_id!] ?? '', flat: a.flats?.name ?? null, phone: a.phone, kind: a.kind, committee: a.committee, by: a.asked_by, on: localIso(Date.parse(a.asked_at)) })),
    gates: gates.map((g) => ({ id: g.id, number: g.number, phone: gatePhones.find((p) => p.gate_id === g.id)?.phone.slice(2) ?? '' })),
    held,
    flatIds: Object.fromEntries(flats.map((f) => [f.name, f.id])),
  };
}

async function loadHeld(names: Names): Promise<Credit[]> {
  type Row = { id: string; amount: number; held_at: string; phone: string | null; paid_back_on: string | null; paid_back_by: string | null; flats: { name: string }; payments: { reported_by: string; reported_at: string } };
  const rows = (await need(server!.from('held_credits').select('id, amount, held_at, phone, paid_back_on, paid_back_by, flats(name), payments(reported_by, reported_at)'))) as unknown as Row[];
  return rows.map((h) => ({
    id: h.id,
    flat: h.flats.name,
    name: names[h.payments.reported_by] ?? '',
    phone: h.phone?.slice(2) ?? '',
    amount: h.amount / RUPEE,
    paidOn: day(h.payments.reported_at),
    heldOn: day(h.held_at),
    paidBack: h.paid_back_on ? { by: names[h.paid_back_by!] ?? '', on: h.paid_back_on } : null,
  }));
}

/** Whose number it is, as far as this society can see. */
export const holder = async (phone: string) => (await need(server!.from('sign_ins').select('person_id').eq('phone', `91${phone}`)))[0]?.person_id as string | undefined;

/** Asking again for the same, after a lost answer, is asking once. */
export async function addPerson({ flatIds }: People, person: Parameters<SharedWork['addPerson']>[0]): ReturnType<SharedWork['addPerson']> {
  const flat = flatIds[person.flat];
  if (!flat) return 'away';
  const { error } = await server!.rpc('add_person', { p_name: person.name, p_phone: person.phone, p_flat: flat, p_kind: person.kind, p_lives_here: true, p_committee: person.role === 'committee' });
  return !error ? 'saved' : error.message === 'phone_taken' ? 'phone' : 'away';
}

export async function changeGatePhone(id: string, phone: string): ReturnType<SharedWork['changeGatePhone']> {
  const { error } = await server!.rpc('change_gate_phone', { p_gate: id, p_phone: phone });
  if (!error) return 'asked';
  return error.message === 'phone_taken' ? 'phone' : error.message === 'no_such_gate' ? 'taken' : 'away';
}

export async function answerList(myId: string, id: string, yes: boolean): ReturnType<SharedWork['answerList']> {
  const { error } = await server!.rpc('answer_list', { p_ask: id, p_yes: yes });
  if (!error) return 'saved';
  if (error.message === 'phone_taken') return 'phone';
  if (['on_committee', 'already_there', 'needs_another_flat'].includes(error.message)) return 'taken';
  if (error.message !== 'already_answered') return 'away';
  try {
    const [now] = await need(server!.from('list_asks').select('state, answered_by').eq('id', id));
    return now?.answered_by === myId && now.state === (yes ? 'agreed' : 'refused') ? 'saved' : 'taken';
  } catch {
    return 'away';
  }
}

/** Gone already is as good, also when the first answer was lost. */
export async function takeBackList(id: string) {
  const { error } = await server!.rpc('take_back_list', { p_ask: id });
  return !error || error.message === 'already_answered';
}

export const signOutPhones = async (id: string | null) => !(await server!.rpc('sign_out_phones', id ? { p_person: id } : {})).error;
export const signOutGate = async (id: string) => !(await server!.rpc('sign_out_gate', { p_gate: id })).error;

export async function changePhone(id: string, phone: string): ReturnType<SharedWork['changePhone']> {
  const { error } = await server!.rpc('change_phone', { p_person: id, p_phone: phone });
  if (!error) return 'saved';
  if (error.message === 'on_committee' || error.message === 'no_such_person') return 'taken';
  if (error.message !== 'phone_taken') return 'away';
  try {
    return (await holder(phone)) === id ? 'saved' : 'phone';
  } catch {
    return 'away';
  }
}

/** Says how much must be paid back to those who left. The server works it out, as it knows who paid what. */
export async function moveOut(people: People, id: string): ReturnType<SharedWork['moveOut']> {
  const { error } = await server!.rpc('end_person', { p_person: id });
  // Gone already is as good, also when the first answer was lost.
  if (error && error.message !== 'no_such_person') return 'away';
  return heldSince(people);
}

/** What the society owes to those who have left since this list was read. */
export async function heldSince({ held }: People) {
  try {
    const now = await loadHeld({});
    return { held: now.filter((h) => !held.some((before) => before.id === h.id)).reduce((sum, h) => sum + h.amount, 0) };
  } catch {
    return { held: 0 }; // It still shows under "Money to pay back".
  }
}

/** Off also takes back a request that is still waiting. */
export async function setCommittee(id: string, on: boolean) {
  return !(await server!.rpc('set_committee', { p_person: id, p_on: on })).error;
}

export async function answerJoin(myId: string, ask: string, yes: boolean): ReturnType<SharedWork['answerJoin']> {
  const { error } = await server!.rpc('answer_committee', { p_ask: ask, p_yes: yes });
  if (!error) return 'saved';
  if (error.message !== 'already_answered') return 'away';
  try {
    const [now] = await need(server!.from('committee_asks').select('state, answered_by').eq('id', ask));
    return now?.answered_by === myId && now.state === (yes ? 'agreed' : 'refused') ? 'saved' : 'taken';
  } catch {
    return 'away';
  }
}

const answered = ({ error }: { error: { message: string } | null }) => (!error ? 'saved' : error.message === 'already_answered' ? 'taken' : 'away');
export const payBack = async (id: string, on: string) => answered(await server!.rpc('pay_back_credit', { p_credit: id, p_paid_on: on }));
export const undoPayBack = async (id: string) => answered(await server!.rpc('undo_pay_back', { p_credit: id }));
