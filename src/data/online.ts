import { addDays, localIso, todayIso } from '@/i18n/translate';
import { server, SESSION_KEY } from '@/server';
import { saveLong } from '@/storage';

import { accountMonths } from './expenses';
import { loadPeople, type People } from './online-people';
import { loadSetup, type OnlineSetup } from './online-setup';
import { loadExpected, loadGuests, loadParcels, loadVisitor } from './online-gate';
import { loadAccounts, loadHall, loadNotices, loadProblems, loadSafety, type Accounts, type Names } from './online-shared';
import { earlierDues, NEW_DAYS, newSetup, readyForBills } from './setup';
import { loadContact } from './online-emergency';
import { loadHelpers } from './online-helpers';
import { loadConsents } from './online-privacy';
import type { Billing, CheckedPayment, CheckResult, CheckSaved, CommitteeData, Consent, EmergencyContact, Expected, ExpectedGuest, Extras, Gate, Helper, HomeData, MoveOut, Notice, Parcel, PaymentReport, Person, Problem, Receipt, ReminderSaved, SafetyItem, Water } from './types';
import { loadMoves } from './online-moving';
import { loadWater } from './online-water';
import { noWater } from './water';

// Everything the app asks the server. The database decides what comes back and refuses what is not allowed.

/** `away`: the server could not be reached, or did not answer properly. */
export type AskResult = 'sent' | 'not_listed' | 'wait' | 'away';
/** `closed`: the code was right, but nothing opens for this number now. */
export type EnterResult = 'in' | 'wrong' | 'wait' | 'away' | 'closed';

/** What the signed-in person or gate phone sees. `flatId` is how the server knows the flat. */
export type OnlineAccount = {
  person: Person | null;
  gate: Gate | null;
  flatId: string | null;
  /** How the server knows the society. */
  societyId: string | null;
  notices: Notice[];
  problems: Problem[];
  hall: Extras['hall'];
  safety: SafetyItem[];
  fireNotNeeded: SafetyItem['kind'][];
  water: Water;
  moves: MoveOut[];
  societyName: string;
  billing: Billing | null;
  tenantsSeeAccounts: boolean;
  /** For the committee only. */
  people: People | null;
  /** For the committee, until the first bills are sent. */
  setup: OnlineSetup | null;
  /** Null for someone who may not see them. */
  accounts: Accounts | null;
  home: HomeData | null;
  receipt: Receipt | null;
  payment: 'waiting' | 'missing' | null;
  guests: ExpectedGuest[];
  expected: Expected[];
  parcels: Parcel[];
  contact: EmergencyContact | null;
  consents: Consent[];
  helpers: Helper[];
  /** For a gate phone: how the server knows each flat. */
  flatIds: Record<string, string>;
  /** For committee members, once the first bills are sent. */
  society: Society | null;
};

/** `flatIds` is how the server knows each flat. */
/** The newest month's bills. Every flat is billed the same amount, so one row says it all. */
type LastBills = { month: string; amount: number; sent_at: string };
type Society = { data: CommitteeData; reminded: string[]; flatIds: Record<string, string> };

export const RUPEE = 100;
/** Supabase writes numbers with the country code and no plus sign. */
const withCountry = (phone: string) => `91${phone}`;

export async function askForCode(phone: string): Promise<AskResult> {
  const { error } = await server!.auth.signInWithOtp({ phone: withCountry(phone) });
  if (!error) return 'sent';
  if (error.message === 'not_listed') return 'not_listed';
  return error.status === 429 ? 'wait' : 'away';
}

export async function enterCode(phone: string, code: string): Promise<EnterResult> {
  const { error } = await server!.auth.verifyOtp({ phone: withCountry(phone), token: code, type: 'sms' });
  if (!error) return 'in';
  if (error.status === 429) return 'wait';
  return error.code === 'otp_expired' ? 'wrong' : 'away';
}

/** Signs out this phone only. Without internet the server can't be told, but the phone still forgets the sign-in. */
export async function leave() {
  await server!.auth.signOut({ scope: 'local' });
  await saveLong(SESSION_KEY, null);
}

/** The answer, or an error that the caller treats as "can't be reached". */
export async function need<T>(request: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

/** Who is signed in and what their home shows. Null when nobody is, or when they are no longer on a society's list. */
export async function loadAccount(): Promise<OnlineAccount | null> {
  const { data, error } = await server!.auth.getSession();
  if (error) throw error;
  const phone = data.session?.user.phone;
  if (!phone) return null;
  const [entry] = await need(server!.from('sign_ins').select('person_id, gate_id').eq('phone', phone));
  if (entry?.gate_id) return loadGate(entry.gate_id, phone);
  return entry?.person_id ? loadPerson(entry.person_id, phone) : null;
}

const nothing = { person: null, gate: null, flatId: null, societyId: null, notices: [], problems: [], hall: { on: false, charge: 0, bookings: [] }, safety: [], fireNotNeeded: [], water: noWater, moves: [], societyName: '', billing: null, tenantsSeeAccounts: false, accounts: null, people: null, setup: null, home: null, receipt: null, payment: null, guests: [], expected: [], parcels: [], contact: null, consents: [], helpers: [], flatIds: {}, society: null };

async function loadGate(id: string, phone: string): Promise<OnlineAccount | null> {
  const [[gate], guards, flats, consents] = await Promise.all([need(server!.from('gates').select('number').eq('id', id)), need(server!.from('guards').select('id, name').is('ended_on', null).order('name')), need(server!.from('flats').select('id, name').order('block').order('number')), loadConsents()]);
  return gate ? { ...nothing, consents, gate: { id, number: gate.number, phone: phone.slice(2), guards, flats: flats.map((f) => f.name) }, flatIds: Object.fromEntries(flats.map((f) => [f.name, f.id])) } : null;
}

type Dues = { flat_id: string; owed: number; credit?: number; earlier: number; month: string | null; due_by: string | null; payment: string | null };

async function loadPerson(id: string, phone: string): Promise<OnlineAccount | null> {
  const [people, homes, membership, [settings], [society], [last], dues, contacts] = await Promise.all([
    need(server!.from('people').select('id, name, society_id')),
    need(server!.from('residences').select('flat_id, kind, lives_here, first_day, flats(name)').eq('person_id', id).is('ended_on', null).order('lives_here', { ascending: false })),
    need(server!.from('committee_members').select('id').eq('person_id', id).is('ended_on', null)),
    need(server!.from('society_settings').select('hall_on, hall_charge, tenants_see_accounts, monthly_amount, upi_id, fire_not_needed')),
    need(server!.from('societies').select('name, opened_at')),
    need(server!.from('bills').select('month, amount, sent_at').not('month', 'is', null).order('month', { ascending: false }).limit(1)) as Promise<LastBills[]>,
    need(server!.rpc('my_dues')) as Promise<Dues[]>,
    need(server!.rpc('contacts')) as Promise<{ kind: string; name: string; phone: string }[]>,
  ]);
  // Someone with two flats sees the one they live in. Choosing between flats is not built yet.
  const own = homes[0] as unknown as { flat_id: string; kind: string; lives_here: boolean; first_day: string; flats: { name: string } } | undefined;
  const who = people.find((p) => p.id === id);
  if (!who || !own) return null;
  const names: Names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const flat = own.flats.name;
  const [added, consents, contact, visitor, guests, expected, parcels, helpers, notices, problems, hall, safety, water, moves, accounts, listed, setup] = await Promise.all([need(server!.from('residences').select('person_id, first_day').eq('flat_id', own.flat_id).is('ended_on', null).gte('first_day', addDays(todayIso(), -NEW_DAYS))), loadConsents(), loadContact(), loadVisitor(own.flat_id, flat), loadGuests(own.flat_id), own.lives_here ? loadExpected(own.flat_id) : [], own.lives_here ? loadParcels(own.flat_id) : [], own.lives_here ? loadHelpers(own.flat_id) : [], loadNotices(id, names), loadProblems(names), loadHall(settings, names), loadSafety(names), loadWater(), loadMoves(names), loadAccounts(accountMonths(todayIso()), membership.length > 0, names), membership.length ? loadPeople(names) : null, membership.length && !last && settings ? loadSetup(id, !!society?.opened_at, settings) : null]);
  const first = setup && { ...newSetup(), ...setup.state };
  const bill = dues.find((d) => d.flat_id === own.flat_id);
  return {
    ...nothing,
    person: { id, name: who.name, phone: phone.slice(2), flat, committee: membership.length > 0, ownHome: own.kind === 'owner', livesElsewhere: !own.lives_here, since: own.first_day, society: 'online' },
    flatId: own.flat_id,
    societyId: who.society_id,
    notices,
    problems,
    hall,
    safety,
    fireNotNeeded: settings?.fire_not_needed ?? [],
    water,
    moves,
    societyName: society?.name ?? '',
    billing: listed && settings?.upi_id && (last || (first?.open && readyForBills(first))) ? { monthlyAmount: settings.monthly_amount / RUPEE, flats: Object.keys(listed.flatIds).length, last: last?.month.slice(0, 7) ?? null, earlier: first ? earlierDues(first) : 0 } : null,
    tenantsSeeAccounts: !!settings?.tenants_see_accounts,
    accounts,
    people: listed,
    setup,
    home: {
      newHere: added.filter((r) => r.person_id !== id && r.first_day > own.first_day).map((r) => names[r.person_id] ?? ''),
      secretaryName: contacts.find((c) => c.kind === 'committee')?.name ?? '',
      upi: settings?.upi_id ?? null,
      missing: bill?.payment === 'missing' ? await loadMissing(own.flat_id) : null,
      phones: {
        guard: contacts.filter((c) => c.kind === 'gate').sort((a, b) => Number(a.name) - Number(b.name))[0]?.phone ?? null,
        secretary: contacts.find((c) => c.kind === 'committee')?.phone ?? null,
      },
      due: bill?.owed && bill.month && bill.due_by ? { month: bill.month.slice(0, 7), amount: bill.owed / RUPEE, earlier: bill.earlier / RUPEE, by: bill.due_by } : null,
      visitor,
      credit: (bill?.credit ?? 0) / RUPEE,
    },
    guests,
    expected,
    parcels,
    contact,
    consents,
    helpers,
    // Asked for after my_dues, which gives the receipts that are ready.
    receipt: await loadReceipt(own.flat_id, flat),
    payment: bill?.payment === 'waiting' || bill?.payment === 'missing' ? bill.payment : null,
    society: membership.length ? await loadSociety(homes.map((h) => h.flat_id), last, names) : null,
  };
}

const REMINDED_DAYS = 7;

/** What every flat owes and the payments to check, never for the member's own flats. */
async function loadSociety(ownFlats: string[], last: LastBills | undefined, names: Names): Promise<Society | null> {
  const lately = new Date(Date.now() - REMINDED_DAYS * 24 * 60 * 60_000).toISOString();
  const [flats, dues, waiting, reminders, since] = await Promise.all([
    need(server!.from('flats').select('id, name, block, number').order('block').order('number')),
    need(server!.rpc('society_dues')) as Promise<{ flat_id: string; billed: number; owed: number; credit: number }[]>,
    need(server!.from('payments').select('id, flat_id, amount, sure, reference, reported_by, reported_at').eq('state', 'waiting').order('place')),
    need(server!.from('reminders').select('flat_id').gte('opened_at', lately)),
    last ? need(server!.from('payments').select('id, flat_id, state, found_amount, corrects').gte('reported_at', last.sent_at)) : [],
  ]);
  if (!last || !dues.some((d) => d.billed)) return null;
  // What each flat had to pay once the newest bills were out: what it owes now, and what it has paid since.
  const paid = since.filter((p) => p.state === 'found' && !since.some((c) => c.corrects === p.id));
  const toPay = dues.reduce((sum, d) => sum + Math.max(0, paid.reduce((all, p) => (p.flat_id === d.flat_id ? all + p.found_amount : all), d.owed - d.credit)), 0) / RUPEE;
  const nameOf = Object.fromEntries(flats.map((f) => [f.id, f.name as string]));
  const again = await askedAgain(waiting);
  const blocks = [...new Set(flats.map((f) => f.block as string))].map((name) => {
    const numbers = flats.filter((f) => f.block === name).map((f) => f.number as number);
    return { name, floors: Math.max(...numbers.map((n) => Math.floor(n / 100))), flatsPerFloor: Math.max(...numbers.map((n) => n % 100)), flats: numbers.length };
  });
  const monthlyAmount = last.amount / RUPEE;
  const owes = new Map(dues.map((d) => [d.flat_id, d.owed]));
  return {
    data: {
      blocks,
      monthlyAmount,
      earlier: toPay - flats.length * monthlyAmount,
      owing: flats.flatMap((f) => (owes.get(f.id) ? [{ flat: f.name, amount: owes.get(f.id)! / RUPEE }] : [])),
      paymentsToCheck: waiting
        .filter((p) => !ownFlats.includes(p.flat_id))
        .map((p) => ({
          id: p.id,
          flat: nameOf[p.flat_id],
          paidBy: names[p.reported_by] ?? '',
          amount: p.amount / RUPEE,
          reportedAt: localIso(Date.parse(p.reported_at)),
          reference: p.reference,
          why: again.has(p.id) ? 'again' : p.sure ? null : 'unsure',
        })),
    },
    reminded: reminders.map((r) => nameOf[r.flat_id]),
    flatIds: Object.fromEntries(flats.map((f) => [f.name, f.id])),
  };
}

/** Payments reported as the answer to "We could not find it". The server closes the old one in the same moment, and its record of changes shows that. */
async function askedAgain(waiting: { id: string; flat_id: string; reported_at: string }[]) {
  if (!waiting.length) return new Set<string>();
  const changes = await need(server!.from('changes').select('at, new').eq('record', 'payments').eq('action', 'update').in('at', waiting.map((p) => p.reported_at)));
  return new Set(waiting.filter((p) => changes.some((c) => c.new?.state === 'closed' && c.new.flat_id === p.flat_id && c.at === p.reported_at)).map((p) => p.id));
}

async function loadMissing(flatId: string) {
  const [missing] = await need(server!.from('payments').select('amount').eq('flat_id', flatId).eq('state', 'missing').order('place', { ascending: false }).limit(1));
  return missing ? missing.amount / RUPEE : null;
}

async function loadReceipt(flatId: string, flat: string): Promise<Receipt | null> {
  const receipts = await need(server!.from('receipts').select('number, amount, payment_id').eq('flat_id', flatId).order('number', { ascending: false }).limit(10));
  if (!receipts.length) return null;
  const [payments, bills, [society]] = await Promise.all([
    need(server!.from('payments').select('id, reported_by, reported_at, corrects').eq('flat_id', flatId)),
    need(server!.from('bills').select('month, sent_at').eq('flat_id', flatId).not('month', 'is', null).order('month', { ascending: false })),
    need(server!.from('societies').select('name')),
  ]);
  // A receipt no longer counts once its payment turned out not to be in the bank.
  const stands = (id: string) => payments.find((p) => p.id === id && !payments.some((c) => c.corrects === id));
  const last = receipts.find((r) => stands(r.payment_id));
  const payment = last && stands(last.payment_id);
  if (!payment) return null;
  const [payer] = await need(server!.from('people').select('name').eq('id', payment.reported_by));
  const paidOn = localIso(Date.parse(payment.reported_at)).slice(0, 10);
  const month = (bills.find((b) => b.sent_at <= payment.reported_at) ?? bills[0])?.month.slice(0, 7) ?? paidOn.slice(0, 7);
  const letters = society?.name.split(/\s+/).map((word: string) => word[0]).join('').toUpperCase();
  // The server keeps one amount for each receipt, so earlier dues are not shown apart.
  return { flat, month, amount: last.amount / RUPEE, earlier: 0, paidBy: payer?.name ?? '', paidOn, number: `${letters}-${month.slice(0, 4)}-${String(last.number).padStart(4, '0')}` };
}

/** True when the server has it. Reported already, perhaps by someone else at home, is as good: nobody should pay twice. */
export async function reportPayment(flatId: string, amount: number, how: Exclude<PaymentReport, 'opened'>) {
  const { error } = await server!.rpc('report_payment', { p_flat: flatId, p_amount: Math.round(amount * RUPEE), p_sure: how === 'paid' });
  return !error || error.message === 'already_reported';
}

export async function acceptMissing(flatId: string) {
  return !(await server!.rpc('accept_missing', { p_flat: flatId })).error;
}

/** `null` takes this person's own last answer back. */
export async function saveCheck(id: string, result: CheckResult | number | null): Promise<CheckSaved> {
  const { error } = await (result ? server!.rpc('check_payment', { p_payment: id, p_found: result !== 'missing', ...(typeof result === 'number' && { p_amount: Math.round(result * RUPEE) }) }) : server!.rpc('undo_check', { p_payment: id }));
  if (!error) return 'saved';
  if (error.message === 'already_answered') return 'taken';
  return error.message === 'too_late' || error.message === 'already_paid_back' ? 'late' : 'away';
}

const CHECKED_DAYS = 60;

/** Answers of the last days that still stand. Asked for only when that screen opens. */
export async function loadChecked(personId: string, flatIds: Record<string, string>): Promise<CheckedPayment[] | 'away'> {
  try {
    const since = new Date(Date.now() - CHECKED_DAYS * 24 * 60 * 60_000).toISOString();
    const [rows, waiting, homes, people] = await Promise.all([
      need(server!.from('payments').select('id, flat_id, amount, found_amount, state, reported_by, reported_at, checked_by, corrects').gte('checked_at', since).order('checked_at', { ascending: false })),
      need(server!.from('payments').select('flat_id').eq('state', 'waiting')),
      need(server!.from('residences').select('flat_id').eq('person_id', personId).is('ended_on', null)),
      need(server!.from('people').select('id, name')),
    ]);
    const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? '';
    const flatOf = Object.fromEntries(Object.entries(flatIds).map(([name, id]) => [id, name]));
    return rows
      .filter((p) => (p.state === 'found' || p.state === 'missing') && !rows.some((c) => c.corrects === p.id) && !homes.some((h) => h.flat_id === p.flat_id))
      .map((p) => ({
        id: p.id,
        flat: flatOf[p.flat_id] ?? '',
        paidBy: nameOf(p.reported_by),
        amount: (p.found_amount ?? p.amount) / RUPEE,
        reportedAt: localIso(Date.parse(p.reported_at)),
        result: p.state,
        checkedBy: nameOf(p.checked_by),
        waiting: waiting.some((w) => w.flat_id === p.flat_id),
      }));
  } catch {
    return 'away';
  }
}

type Corrected = 'saved' | 'taken' | 'paid_back' | 'away';

async function correctOnce(id: string, amount?: number): Promise<Corrected> {
  const { error } = await server!.rpc('correct_payment', { p_payment: id, ...(amount && { p_amount: Math.round(amount * RUPEE) }) });
  return !error ? 'saved' : error.message === 'no_such_payment' ? 'taken' : error.message === 'already_paid_back' ? 'paid_back' : 'away';
}

/** Every answer stays on the server. A receipt goes out at once: this screen has no Undo. */
export async function correctCheck(personId: string, id: string, was: CheckResult, to: CheckResult | number): Promise<Corrected> {
  let wrong = id;
  if (was === 'found' && typeof to === 'number') {
    // The server only turns an answer round, so it becomes "missing" first. When that was done before but the rest was lost, it goes on from there.
    const turned = await correctOnce(id);
    if (turned !== 'saved' && turned !== 'taken') return turned;
    const { data, error } = await server!.from('payments').select('id, state, checked_by').eq('corrects', id);
    if (error) return 'away';
    const mine = data.find((p) => p.state === 'missing' && p.checked_by === personId);
    if (!mine) return 'taken';
    wrong = mine.id;
  }
  const saved = await correctOnce(wrong, typeof to === 'number' ? to : undefined);
  if (saved !== 'saved') return saved;
  await finishChecking();
  return 'saved';
}

const COUNTED_DAYS = 14;

/** The server leaves out days without visitors. */
export async function visitorCounts(): Promise<{ date: string; visits: number }[] | 'away'> {
  const days = Array.from({ length: COUNTED_DAYS }, (_, i) => addDays(todayIso(), -i));
  const { data, error } = await server!.rpc('visit_counts', { p_from: days.at(-1), p_to: days[0] });
  return error ? 'away' : days.map((date) => ({ date, visits: (data as { day: string; visits: number }[]).find((d) => d.day === date)?.visits ?? 0 }));
}

/** If this never arrives, the server gives the receipts itself after 5 minutes. */
export async function finishChecking() {
  await server!.rpc('finish_checking');
}

/** The flat may have paid or reported since the list was read. Then there is nothing to remind them of, and the list is read again. */
export async function noteReminder(flatId: string): Promise<ReminderSaved> {
  const { error } = await server!.rpc('note_reminder', { p_flat: flatId });
  if (!error) return 'saved';
  return error.message === 'nothing_to_remind' ? 'not_needed' : 'away';
}
