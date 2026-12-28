import { need } from '@/data/online';
import { localIso } from '@/i18n/translate';
import { server } from '@/server';
import { load, save } from '@/storage';

import type { Company, Expected, ExpectedGuest, FlatAnswer, GuestCodeResult, Parcel, Reason, ShiftResult, Visit, Visitor, VisitorAnswer, Why } from './types';

// What the gate phone and a flat ask the server about visitors and guest codes.

/** The phone's own number for one entry. Sending it twice makes one visit, so a lost answer can safely be asked for again. */
export const newEntry = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

const MINUTE = 60_000;

// At the gate ------------------------------------------------------------------

export async function startShift(guardId: string, pin: string): Promise<ShiftResult> {
  const { data, error } = await server!.rpc('start_shift', { p_guard: guardId, p_pin: pin });
  return error ? 'away' : (data as ShiftResult);
}

export async function endShift() {
  await server!.rpc('end_shift');
}

type Row = { id: string; name: string; phone: string | null; reason: Reason; company: Company | null; plate: string | null; code_id: string | null; logged_at: string; answer: FlatAnswer['result'] | null; answered_how: FlatAnswer['how'] | null; answered_at: string | null; left_at: string | null; flats: { name: string } };

/** Everyone this gate may still have to do with, or null when the guard's shift has ended. */
export async function loadVisits(gateId: string, guardId: string): Promise<Visit[] | null> {
  const [[shift], rows] = await Promise.all([
    need(server!.from('shifts').select('guard_id').eq('gate_id', gateId).is('ended_at', null)),
    need(server!.from('visits').select('id, name, phone, reason, company, plate, code_id, logged_at, answer, answered_how, answered_at, left_at, flats(name)').is('left_at', null).order('logged_at')) as unknown as Promise<Row[]>,
  ]);
  if (shift?.guard_id !== guardId) return null;
  const now = Date.now();
  return rows.map((v) => {
    const askedAt = Date.parse(v.logged_at);
    const answer = v.answer && v.answered_how && v.answered_at ? { result: v.answer, how: v.answered_how, at: Date.parse(v.answered_at) } : null;
    // The server doesn't know what the guard has looked at. After a while it no longer matters, for example on a restarted phone.
    const done = answer ? now - answer.at > 5 * MINUTE : now - askedAt > 60 * MINUTE;
    return { id: v.id, flat: v.flats.name, reason: v.reason, company: v.company, plate: v.plate, name: v.name, phone: v.phone, guardId, code: v.code_id, askedAt, answer, done, leftAt: null };
  });
}

/** The visit's id, or null when it was not saved. */
export async function logVisit(entry: string, flatId: string, visit: Why & { name: string; phone: string }): Promise<string | null> {
  const { data, error } = await server!.rpc('log_visit', { p_entry: entry, p_flat: flatId, p_name: visit.name, p_phone: visit.phone, p_reason: visit.reason, p_company: visit.company ?? null, p_plate: visit.plate ?? null });
  return error ? null : (data as string);
}

/** Alerts the flat's phones. Not waited for: if it fails, the guard calls the flat after 60 seconds as always. */
export const alertFlat = (visitId: string) => void server!.functions.invoke('alert', { body: { visit: visitId } }).catch(() => {});

/** Tells the homes that asked for it that a helper has come or left. The server knows which, and tells each only once. */
export const alertHelper = (visitId: string) => void server!.functions.invoke('alert', { body: { helper: visitId } }).catch(() => {});

/** Alerts everyone about a notice, or a month's bills. Not waited for: both are on the home screen in any case. The server tells each phone only once. */
export const alertEveryone = (news: { notice: string } | { bills: string }) => void server!.functions.invoke('alert', { body: news }).catch(() => {});

/** False when it was not saved. If the flat answered in the app meanwhile, that answer is read next. */
export async function answerByPhone(visitId: string, answer: FlatAnswer['result']) {
  return !(await server!.rpc('answer_by_phone', { p_visit: visitId, p_answer: answer })).error;
}

/** Someone in the flat to call, `none` when no number is listed. */
export async function numberToCall(visitId: string): Promise<{ name: string; phone: string } | 'none' | 'away'> {
  const { data, error } = await server!.rpc('number_to_call', { p_visit: visitId });
  return error ? 'away' : ((data as { name: string; phone: string }[])[0] ?? 'none');
}

export async function recordExit(visitId: string, left: boolean) {
  return !(await server!.rpc('record_exit', { p_visit: visitId, p_left: left })).error;
}

export async function takeGuestCode(code: string): Promise<GuestCodeResult> {
  const { data, error } = await server!.rpc('use_guest_code', { p_code: code });
  const [answer] = (data ?? []) as { result: 'in' | 'wrong' | 'old' | 'used' | 'locked'; visit: string | null }[];
  if (error || !answer) return 'away';
  return answer.result === 'in' ? { id: answer.visit! } : answer.result;
}

// At home ----------------------------------------------------------------------

/** Older ones were settled by phone, or never. */
const WAITING_MINUTES = 30;

/** The visitor who has waited longest for this flat. */
export async function loadVisitor(flatId: string, flat: string): Promise<Visitor | null> {
  const since = new Date(Date.now() - WAITING_MINUTES * MINUTE).toISOString();
  const [first] = await need(server!.from('visits').select('id, name, reason, company, plate').eq('flat_id', flatId).is('answer', null).gte('logged_at', since).order('logged_at').limit(1));
  return first ? { id: first.id, name: first.name, reason: first.reason, company: first.company, plate: first.plate, flat, guardName: null } : null;
}

/** The answer that stands, which is someone else's if they were first. */
export async function answerVisit(visitId: string, answer: VisitorAnswer): Promise<FlatAnswer['result'] | 'away'> {
  const { data, error } = await (answer === 'gate' ? server!.rpc('leave_at_gate', { p_visit: visitId }) : server!.rpc('answer_visit', { p_visit: visitId, p_let_in: answer === 'in' }));
  return error ? 'away' : (data as FlatAnswer['result']);
}

/** Deliveries left at the gate and not collected yet. */
export async function loadParcels(flatId: string): Promise<Parcel[]> {
  const rows = await need(server!.from('visits').select('id, name, company, logged_at').eq('flat_id', flatId).eq('answer', 'gate').is('left_at', null).order('logged_at'));
  return rows.map((v) => ({ id: v.id, name: v.name, company: v.company, at: localIso(Date.parse(v.logged_at)) }));
}

export const collectParcel = async (id: string, collected: boolean) => !(await server!.rpc('collect_parcel', { p_visit: id, p_collected: collected })).error;

/** Deliveries and cabs this home expects today and that have not come yet, newest first. */
export async function loadExpected(flatId: string): Promise<Expected[]> {
  const rows = await need(server!.from('expected_visits').select('id, reason, company, plate, answer, made_at').eq('flat_id', flatId).eq('day', localIso(Date.now()).slice(0, 10)).is('used_at', null).is('cancelled_at', null).order('made_at', { ascending: false }));
  return rows.map(({ made_at, ...e }) => ({ ...e, madeAt: localIso(Date.parse(made_at)) }) as Expected);
}

export async function expectVisit(flatId: string, { reason, company, plate, answer }: Omit<Expected, 'id' | 'madeAt'>): Promise<{ id: string } | 'many' | 'away'> {
  const { data, error } = await server!.rpc('expect_visit', { p_flat: flatId, p_reason: reason, p_company: company, p_plate: plate, p_answer: answer });
  return !error ? { id: data as string } : error.message === 'too_many' ? 'many' : 'away';
}

/** `taken`: it has come, or someone at home has cancelled it. */
export async function cancelExpected(id: string): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('cancel_expected', { p_id: id });
  return !error ? 'saved' : error.message === 'too_late' ? 'taken' : 'away';
}

/** Alerts for this person come to this phone, in this language. */
export async function savePhone(address: string, language: string) {
  return !(await server!.rpc('save_alert_phone', { p_token: address, p_language: language })).error;
}

export const forgetPhone = (address: string) => void server!.rpc('forget_alert_phone', { p_token: address }).then(() => {}, () => {});

// The server shows a code once and keeps it scrambled, so this phone keeps its own.
const CODES = 'nestly.codes';
type Kept = { id: string; code: string; day: string };

async function keptCodes(): Promise<Kept[]> {
  try {
    return JSON.parse((await load(CODES)) ?? '[]');
  } catch {
    return [];
  }
}

export const forgetCodes = () => save(CODES, null);

/** Today's guests whose code was made on this phone and is not used yet, newest first. */
export async function loadGuests(flatId: string): Promise<ExpectedGuest[]> {
  const today = localIso(Date.now()).slice(0, 10);
  const kept = (await keptCodes()).filter((k) => k.day === today);
  if (!kept.length) return [];
  const rows = await need(server!.from('guest_codes').select('id, name, made_at').eq('flat_id', flatId).in('id', kept.map((k) => k.id)).is('used_at', null).is('cancelled_at', null).order('made_at', { ascending: false }));
  return rows.map((g) => ({ id: g.id, name: g.name, code: kept.find((k) => k.id === g.id)!.code, madeAt: localIso(Date.parse(g.made_at)) }));
}

export async function makeGuest(flatId: string, name: string): Promise<ExpectedGuest | 'many' | 'away'> {
  const { data, error } = await server!.rpc('make_guest_code', { p_flat: flatId, p_name: name });
  if (error) return error.message === 'too_many' ? 'many' : 'away';
  const [made] = data as { id: string; code: string }[];
  const madeAt = localIso(Date.now());
  const day = madeAt.slice(0, 10);
  await save(CODES, JSON.stringify([...(await keptCodes()).filter((k) => k.day === day), { ...made, day }]));
  return { id: made.id, name, code: made.code, madeAt };
}

/** `taken`: the guest has already come in, or someone at home has cancelled it. */
export async function cancelGuest(id: string): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('cancel_guest_code', { p_code: id });
  return !error ? 'saved' : error.message === 'too_late' ? 'taken' : 'away';
}
