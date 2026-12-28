import { localIso } from '@/i18n/translate';
import { server } from '@/server';

import { need } from './online';
import { alertEveryone, newEntry } from './online-gate';
import type { Books, CheckSaved, Credit, Expense, Extras, HallBooking, Notice, Problem, ProblemState, ReportSaved, SafetyItem, SharedWork, SpentKind, Statement, StatementDraft } from './types';

// What a flat and the committee ask the server about notices, broken things, the hall, safety and expenses.

/** Names by the server's id. A resident only has the names they may see. */
export type Names = Record<string, string>;
const RUPEE = 100;

const time = (at: string) => localIso(Date.parse(at));

/** Oldest first. The server says only what this person has read, never who else has. */
export async function loadNotices(personId: string, names: Names = {}): Promise<Notice[]> {
  const [notices, reads] = await Promise.all([
    need(server!.from('notices').select('id, words, written_by, written_at').is('taken_down_at', null).order('written_at')),
    need(server!.from('notice_reads').select('notice_id').eq('person_id', personId)),
  ]);
  return notices.map((n) => ({
    id: n.id,
    words: n.words,
    by: names[n.written_by] ?? '',
    at: time(n.written_at),
    readBy: reads.some((r) => r.notice_id === n.id) ? [personId] : [],
    takenDownBy: null,
  }));
}

type Step = { id: number; state: ProblemState; by_person: string; at: string; undone_at: string | null };
type Row = { id: string; reported_by: string; kind: Problem['kind']; place: Problem['where']; words: string; photo: string | null; seen: boolean; flats: { name: string } | null; problem_steps: Step[] };

/** Oldest first. A resident gets their own flat's, the committee everyone's. `photo` is where the server keeps it: see `photoLink`. */
export async function loadProblems(names: Names = {}): Promise<Problem[]> {
  const rows = await (need(server!.from('problems').select('id, reported_by, kind, place, words, photo, seen, flats(name), problem_steps(id, state, by_person, at, undone_at)').order('reported_at')) as unknown as Promise<Row[]>);
  return rows.map((p) => ({
    id: p.id,
    flat: p.flats?.name ?? '',
    name: names[p.reported_by] ?? '',
    kind: p.kind,
    where: p.place,
    words: p.words,
    photo: p.photo,
    seen: p.seen,
    steps: p.problem_steps
      .filter((s) => !s.undone_at)
      .sort((a, b) => a.id - b.id)
      .map((s) => ({ state: s.state, at: time(s.at), by: s.by_person })),
  }));
}

const HOUR = 60 * 60;

/** A link that opens a private photo for an hour, or null when it can't be had now. */
export async function photoLink(photo: string, of: 'problems' | 'bills'): Promise<string | null> {
  const { data, error } = await server!.storage.from(of).createSignedUrl(photo, HOUR);
  return error ? null : data.signedUrl;
}

/** Something whose answer never came, so the server may have it. Sending it again looks there first, so it never goes out twice. */
let doubt: { what: string; before: string[]; photo: string | null } | null = null;

/** `before` is what was on the server when it was first sent. */
async function sentBefore<T extends { id: string }>(what: string, before: string[], read: () => Promise<T[]>, same: (item: T) => boolean) {
  if (doubt?.what !== what) {
    doubt = { what, before, photo: null };
    return false;
  }
  const known = doubt.before;
  return (await read()).find((item) => !known.includes(item.id) && same(item)) ?? false;
}

export async function sendNotice(personId: string, words: string, before: string[]): Promise<boolean> {
  try {
    const sent = await sentBefore(`${personId} ${words}`, before, () => loadNotices(personId), (n) => n.words === words);
    const id = sent ? sent.id : ((await need(server!.rpc('send_notice', { p_words: words }))) as unknown as string);
    alertEveryone({ notice: id });
    doubt = null;
    return true;
  } catch {
    return false;
  }
}

export async function takeDownNotice(id: string) {
  return !(await server!.rpc('take_down_notice', { p_notice: id })).error;
}

export async function readNotices() {
  await need(server!.rpc('read_notices'));
}

const MOST_BYTES = 10 * 1024 * 1024; // The server takes no more.

/** What kind of picture it is, from its first bytes. The phone's own word for it can be missing or wrong. */
export function pictureType(bytes: Uint8Array) {
  const starts = (...first: number[]) => first.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return 'jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'png';
  return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 ? 'webp' : null;
}

/** Reads a photo on this phone, or null when it is gone, too big or not a kind the server takes. */
async function readPhoto(uri: string) {
  const body = await fetch(uri).then((r) => r.arrayBuffer(), () => null);
  const type = body && body.byteLength <= MOST_BYTES && pictureType(new Uint8Array(body));
  return type ? { body, type } : null;
}

/** Sends a photo to its private store and says where it is, or null when it can't be sent. Sent before, it is not sent again. */
async function sendPhoto(store: 'problems' | 'bills', folder: string, uri: string) {
  if (doubt!.photo) return doubt!.photo;
  const photo = await readPhoto(uri);
  if (!photo) return null;
  const path = `${folder}/${newEntry()}.${photo.type}`;
  await need(server!.storage.from(store).upload(path, photo.body, { contentType: `image/${photo.type}` }));
  doubt!.photo = path;
  return path;
}

type Report = Pick<Problem, 'kind' | 'where' | 'words' | 'photo'>;

export async function sendReport(from: { personId: string; flatId: string; society: string }, report: Report, before: string[]): Promise<ReportSaved> {
  const words = report.words.trim();
  try {
    const sent = await sentBefore(JSON.stringify([from.personId, report]), before, () => loadProblems(), (p) => p.kind === report.kind && p.where === report.where && p.words === words && p.steps[0]?.by === from.personId);
    if (!sent) {
      const photo = report.photo && (await sendPhoto('problems', `${from.society}/${from.flatId}`, report.photo));
      if (report.photo && !photo) return 'photo';
      await need(server!.rpc('report_problem', { p_flat: from.flatId, p_kind: report.kind, p_place: report.where, p_words: words, p_photo: photo }));
    }
    doubt = null;
    return 'sent';
  } catch (error) {
    return (error as Error).message === 'too_many' ? 'many' : 'away';
  }
}

/** `null` takes this person's own last answer back. */
export async function answerProblem(id: string, state: ProblemState | null): Promise<CheckSaved> {
  const { error } = await (state ? server!.rpc('answer_problem', { p_problem: id, p_state: state }) : server!.rpc('undo_problem_answer', { p_problem: id }));
  if (!error) return 'saved';
  if (error.message === 'already_answered') return 'taken';
  return error.message === 'too_late' ? 'late' : 'away';
}

export async function seeProblem(id: string) {
  await need(server!.rpc('see_problem', { p_problem: id }));
}

/** The number of whoever reported it, for the committee. `none` when they have left the society. */
export async function reporterPhone(id: string): Promise<string | 'none' | 'away'> {
  try {
    const [problem] = await need(server!.from('problems').select('reported_by').eq('id', id));
    const [entry] = problem ? await need(server!.from('sign_ins').select('phone').eq('person_id', problem.reported_by)) : [];
    return entry ? entry.phone.slice(2) : 'none';
  } catch {
    return 'away';
  }
}

// The community hall -------------------------------------------------------------

type Booking = { id: string; asked_by: string; asked_at: string; day: string; part: HallBooking['part']; reason: HallBooking['reason']; charge: number; state: HallBooking['state']; answered_by: string | null; flats: { name: string } | null };
type Taken = { day: string; part: HallBooking['part']; state: 'asked' | 'booked' };

/** Bookings from today on. A resident gets their own flat's in full, and only the day and time of the others: those have no flat or name. */
export async function loadHall(settings: { hall_on: boolean; hall_charge: number } | undefined, names: Names): Promise<Extras['hall']> {
  const today = localIso(Date.now()).slice(0, 10);
  const [rows, times] = await Promise.all([
    need(server!.from('hall_bookings').select('id, asked_by, asked_at, day, part, reason, charge, state, answered_by, flats(name)').gte('day', today).order('asked_at')) as unknown as Promise<Booking[]>,
    need(server!.rpc('hall_times')) as Promise<Taken[]>,
  ]);
  const known = rows.map((b) => ({ id: b.id, flat: b.flats?.name ?? '', name: names[b.asked_by] ?? '', date: b.day, part: b.part, reason: b.reason, charge: b.charge / RUPEE, askedAt: time(b.asked_at), state: b.state, answeredBy: b.answered_by }));
  const others = times
    .filter((x) => !known.some((b) => b.date === x.day && b.part === x.part && b.state === x.state))
    .map((x) => ({ id: `${x.day} ${x.part}`, flat: '', name: '', date: x.day, part: x.part, reason: 'Something else' as const, charge: 0, askedAt: '', state: x.state, answeredBy: null }));
  return { on: !!settings?.hall_on, charge: (settings?.hall_charge ?? 0) / RUPEE, bookings: [...known, ...others] };
}

export async function askForHall(personId: string, flatId: string, { date, part, reason }: Pick<HallBooking, 'date' | 'part' | 'reason'>): Promise<'sent' | 'taken' | 'many' | 'away'> {
  const { error } = await server!.rpc('ask_for_hall', { p_flat: flatId, p_day: date, p_part: part, p_reason: reason });
  if (!error) return 'sent';
  if (error.message === 'too_many') return 'many';
  if (error.message !== 'taken') return 'away';
  // It may be this same request, sent before, whose answer never came.
  const { data } = await server!.from('hall_bookings').select('id').eq('asked_by', personId).eq('flat_id', flatId).eq('day', date).eq('part', part).eq('state', 'asked');
  return data?.length ? 'sent' : 'taken';
}

export async function answerHall(id: string, yes: boolean): Promise<'saved' | 'taken' | 'own' | 'away'> {
  const { error } = await server!.rpc('answer_hall', { p_booking: id, p_yes: yes });
  if (!error) return 'saved';
  if (error.message === 'own_flat') return 'own';
  return error.message === 'already_answered' ? 'taken' : 'away';
}

export async function cancelHall(id: string): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('cancel_hall', { p_booking: id });
  if (!error) return 'saved';
  return error.message === 'already_answered' ? 'taken' : 'away';
}

export async function setHall({ on, charge }: { on: boolean; charge: number }) {
  return !(await server!.rpc('set_hall', { p_on: on, p_charge: Math.round(charge * RUPEE) })).error;
}

// Safety -------------------------------------------------------------------------

export async function loadSafety(names: Names = {}): Promise<SafetyItem[]> {
  const rows = await need(server!.from('safety_items').select('id, kind, place, due_on, renewed_by, renewed_on').is('removed_at', null).order('due_on'));
  return rows.map((s) => ({ id: s.id, kind: s.kind, place: s.place, dueOn: s.due_on, renewed: s.renewed_on ? { by: names[s.renewed_by] ?? '', on: s.renewed_on } : null }));
}

export async function addSafety({ kind, place, dueOn }: Pick<SafetyItem, 'kind' | 'place' | 'dueOn'>, before: string[]) {
  try {
    const sent = await sentBefore(`safety ${kind} ${place} ${dueOn}`, before, () => loadSafety(), (s) => s.kind === kind && s.place === place && s.dueOn === dueOn);
    if (!sent) await need(server!.rpc('add_safety_item', { p_kind: kind, p_place: place, p_due_on: dueOn }));
    doubt = null;
    return true;
  } catch {
    return false;
  }
}

export async function renewSafety(id: string, dueOn: string): Promise<'saved' | 'gone' | 'away'> {
  const { error } = await server!.rpc('renew_safety_item', { p_item: id, p_due_on: dueOn });
  if (!error) return 'saved';
  return error.message === 'no_such_item' ? 'gone' : 'away';
}

export const setFireNeeded = async (kind: SafetyItem['kind'], needed: boolean) => !(await server!.rpc('set_fire_needed', { p_kind: kind, p_needed: needed })).error;

export async function removeSafety(id: string) {
  return !(await server!.rpc('remove_safety_item', { p_item: id })).error;
}

// Expenses -----------------------------------------------------------------------

type Spent = { id: string; kind: Expense['kind']; words: string; amount: number; paid_on: string; bill_photo: string | null; added_by: string; added_at: string; cancelled_by: string | null; cancelled_at: string | null; cancel_reason: NonNullable<Expense['cancelled']>['reason'] | null };

/** Oldest first. The server gives nothing to someone who may not see the accounts. */
async function loadExpenses(from: string, names: Names = {}): Promise<Expense[]> {
  const rows = (await need(server!.from('expenses').select('id, kind, words, amount, paid_on, bill_photo, added_by, added_at, cancelled_by, cancelled_at, cancel_reason').gte('paid_on', from).order('added_at'))) as Spent[];
  return rows.map((e) => ({
    id: e.id,
    kind: e.kind,
    words: e.words,
    amount: e.amount / RUPEE,
    paidOn: e.paid_on,
    bill: e.bill_photo,
    addedBy: names[e.added_by] ?? '',
    addedOn: time(e.added_at).slice(0, 10),
    cancelled: e.cancelled_by && e.cancelled_at && e.cancel_reason ? { by: names[e.cancelled_by] ?? '', on: time(e.cancelled_at).slice(0, 10), reason: e.cancel_reason } : null,
  }));
}

/** `draft` is the next statement as it stands now, for the committee only. */
export type Accounts = { received: Record<string, number>; expenses: Expense[]; credits: Credit[]; books: Books; draft: StatementDraft | null };

/** The months' money, or null for someone who may not see the accounts. */
export async function loadAccounts(months: string[], committee: boolean, names: Names): Promise<Accounts | null> {
  const [expenses, books, draft, ...totals] = await Promise.all([
    loadExpenses(`${months[0]}-01`, names),
    loadBooks(names),
    committee ? loadDraft() : null,
    ...months.map((m) => need(server!.rpc('month_totals', { p_month: `${m}-01` })) as Promise<{ received: number; spent: number }[]>),
  ]);
  if (!totals[0].length) return null;
  const received = Object.fromEntries(months.map((m, i) => [m, totals[i][0].received / RUPEE]));
  // The rest of what was spent is credit paid back. Whose it was is for the committee only, so it is one sum here.
  const credits = months.flatMap((m, i) => {
    const listed = expenses.reduce((sum, e) => (!e.cancelled && e.paidOn.startsWith(m) ? sum + e.amount : sum), 0);
    const amount = totals[i][0].spent / RUPEE - listed;
    return amount > 0 ? [{ id: m, flat: '', name: '', phone: '', amount, paidOn: `${m}-01`, heldOn: null, paidBack: { by: '', on: `${m}-01` } }] : [];
  });
  return { received, expenses, credits, books, draft };
}

type Figures = { month: string; opening: number; received: number; correction: number; spent: number; kinds: { kind: SpentKind; amount: number }[] };

const figures = (f: Figures) => ({
  month: f.month.slice(0, 7),
  opening: f.opening / RUPEE,
  received: f.received / RUPEE,
  correction: f.correction / RUPEE,
  spent: f.spent / RUPEE,
  kinds: f.kinds.map(({ kind, amount }) => ({ kind, amount: amount / RUPEE })),
});

/** The opening balance comes only to the committee. Everyone else sees it in the first statement. */
async function loadBooks(names: Names): Promise<Books> {
  const [[setup], rows] = await Promise.all([
    need(server!.from('society_setup').select('opening_month, opening_balance, opening_by')),
    need(server!.from('statements').select('month, opening, received, other, other_words, correction, spent, kinds, closing, published_by, published_at').order('month')) as Promise<(Figures & { other: number; other_words: string; closing: number; published_by: string; published_at: string })[]>,
  ]);
  const statements: Statement[] = rows.map((s) => ({
    ...figures(s),
    other: s.other ? { amount: s.other / RUPEE, words: s.other_words } : null,
    closing: s.closing / RUPEE,
    by: names[s.published_by] ?? '',
    on: time(s.published_at).slice(0, 10),
  }));
  return { opening: setup?.opening_month ? { month: setup.opening_month.slice(0, 7), amount: setup.opening_balance / RUPEE, by: names[setup.opening_by] ?? '' } : null, statements };
}

/** The server adds it up, because it also knows the changes to months this phone no longer reads. */
async function loadDraft(): Promise<StatementDraft | null> {
  const [row] = (await need(server!.rpc('draft_statement'))) as Figures[];
  return row ? { ...figures(row), other: null, closing: (row.opening + row.received + row.correction - row.spent) / RUPEE } : null;
}

export async function writeOpening(amount: number): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('write_opening', { p_amount: Math.round(amount * RUPEE) });
  if (!error) return 'saved';
  return error.message === 'already_published' ? 'taken' : 'away';
}

export async function publishStatement(personId: string, { month, other, closing }: StatementDraft): Promise<'saved' | 'changed' | 'taken' | 'away'> {
  const total = Math.round(closing * RUPEE);
  const { error } = await server!.rpc('publish_statement', { p_month: `${month}-01`, p_other: Math.round((other?.amount ?? 0) * RUPEE), p_other_words: other?.words ?? '', p_closing: total });
  if (!error) return 'saved';
  if (error.message === 'figures_changed') return 'changed';
  if (error.message !== 'wrong_month') return 'away';
  // It is out already. It may be this person's own, if the first answer was lost on the way.
  try {
    const [out] = await need(server!.from('statements').select('published_by, closing').eq('month', `${month}-01`));
    if (!out) return 'changed';
    return out.published_by === personId && out.closing === total ? 'saved' : 'taken';
  } catch {
    return 'away';
  }
}

export async function setMonthlyAmount(amount: number) {
  return !(await server!.rpc('set_monthly_amount', { p_amount: Math.round(amount * RUPEE) })).error;
}

/** Sending again changes nothing, so a lost answer needs no care. */
export async function sendBills(month: string, amount: number): Promise<'sent' | 'changed' | 'away'> {
  const { error } = await server!.rpc('send_bills', { p_month: `${month}-01`, p_amount: Math.round(amount * RUPEE) });
  if (error?.message === 'amount_changed') return 'changed';
  // Also when no answer came, as they may have gone out. Without bills the server tells nobody.
  alertEveryone({ bills: `${month}-01` });
  return error ? 'away' : 'sent';
}

export async function addExpense(from: { personId: string; society: string }, expense: Parameters<SharedWork['addExpense']>[0], before: string[]): Promise<ReportSaved> {
  const { kind, amount, paidOn, bill } = expense;
  const words = expense.words.trim();
  try {
    const sent = await sentBefore(JSON.stringify(['expense', from.personId, expense]), before, () => loadExpenses(paidOn), (e) => e.kind === kind && e.words === words && e.amount === amount && e.paidOn === paidOn);
    if (!sent) {
      const photo = bill && (await sendPhoto('bills', from.society, bill));
      if (bill && !photo) return 'photo';
      await need(server!.rpc('add_expense', { p_kind: kind, p_words: words, p_amount: Math.round(amount * RUPEE), p_paid_on: paidOn, p_photo: photo }));
    }
    doubt = null;
    return 'sent';
  } catch {
    return 'away';
  }
}

export async function cancelExpense(id: string, reason: string): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('cancel_expense', { p_expense: id, p_reason: reason });
  if (!error) return 'saved';
  return error.message === 'already_answered' ? 'taken' : 'away';
}

export async function setTenantsSeeAccounts(on: boolean) {
  return !(await server!.rpc('set_tenants_see_accounts', { p_on: on })).error;
}
