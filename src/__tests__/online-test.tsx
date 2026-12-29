import { act, fireEvent, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AppState, Linking, Share } from 'react-native';

import { pictureType } from '@/data/online-shared';
import * as PhoneAlerts from '@/phone-alerts';
import { PRIVACY_VERSION } from '@/data/privacy';
import { server } from '@/server';
import { loadLong, saveLong } from '@/storage';

jest.mock('expo-secure-store', () => {
  const kept = new Map<string, string>();
  return {
    kept,
    getItemAsync: async (k: string) => kept.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void kept.set(k, v),
    deleteItemAsync: async (k: string) => void kept.delete(k),
  };
});
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }));

// A stand-in for the phone's own alerts, which only exist in a real build.
jest.mock('@/phone-alerts', () => {
  const phone = { allowed: 'off', answer: 'on', onTap: (_kind: string) => {}, cleared: 0, given: 0, kinds: [] as string[] };
  return {
    phone,
    canAlert: true,
    permission: async (ask: boolean) => (ask ? (phone.allowed = phone.answer) : phone.allowed),
    nameAlerts: async () => {},
    phoneAddress: async () => 'this-phone',
    giveUpAddress: () => void phone.given++,
    clearAlerts: () => void phone.cleared++,
    clearKind: async (kind: string) => void phone.kinds.push(kind),
    watchAlerts: (_: () => void, onTap: (kind: string) => void) => ((phone.onTap = onTap), () => {}),
  };
});

jest.mock('@/share-page', () => ({ sharePage: jest.fn(async () => true) }));
jest.mock('@/photo', () => {
  const picker = { chosen: 'none' as unknown, takePhoto: async () => picker.chosen, choosePhoto: async () => picker.chosen };
  return picker;
});

// A stand-in for the server: made-up rows, and a switch for the internet.
jest.mock('@/server', () => {
  const state = { phone: null as string | null, down: false, payment: null as string | null, tables: {} as Record<string, Record<string, unknown>[]>, calls: [] as [string, unknown][], refuse: {} as Record<string, string>, dues: [] as unknown[], lost: null as string | null, uploads: [] as [string, unknown][], taken: [] as Record<string, unknown>[], accounts: false, returnedIn: '', month: '', spent: 0, toCall: [] as unknown[], codeResult: 'wrong', waits: null as Promise<void> | null };
  const failed = { data: null, error: { message: 'fetch failed', status: 0 } };
  const from = (table: string) => {
    const wanted: [string, unknown][] = [];
    const among: [string, unknown[]][] = [];
    const empty: string[] = [];
    const since: [string, string][] = [];
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => (wanted.push([column, value]), query),
      is: (column: string) => (empty.push(column), query),
      not: () => query,
      order: () => query,
      limit: () => query,
      gte: (column: string, value: string) => (since.push([column, value]), query),
      in: (column: string, values: unknown[]) => (among.push([column, values]), query),
      then: (done: (answer: unknown) => unknown) =>
        Promise.resolve(state.down ? failed : { data: (state.tables[table] ?? []).filter((row) => wanted.every(([c, v]) => row[c] === v) && among.every(([c, v]) => v.includes(row[c])) && empty.every((c) => row[c] == null) && since.every(([c, v]) => typeof row[c] !== 'string' || (row[c] as string) >= v)), error: null }).then(done),
    };
    return query;
  };
  const dues = () => [{ flat_id: 'f1', owed: state.payment === 'found' ? 0 : 500000, earlier: 0, month: '2026-12-01', due_by: '2026-12-31', payment: state.payment }];
  return {
    online: true,
    SESSION_KEY: 'nestly.session',
    server: {
      state,
      from,
      rpc: async (name: string, args: unknown) => {
        state.calls.push([name, args]);
        if (state.down) return failed;
        const refusal = state.refuse[name];
        if (refusal) return { data: null, error: { message: refusal } };
        if (name === 'society_dues') return { data: state.dues, error: null };
        const { p_payment, p_found } = (args ?? {}) as { p_payment?: string; p_found?: boolean };
        const checked = state.tables.payments?.find((p) => p.id === p_payment);
        if (checked && name === 'check_payment') checked.state = p_found ? 'found' : 'missing';
        if (checked && name === 'undo_check') checked.state = 'waiting';
        const a = (args ?? {}) as Record<string, string & boolean>;
        const visits = state.tables.visits ?? [];
        const visit = visits.find((v) => v.id === a.p_visit);
        const at = new Date().toISOString();
        const says = (data: unknown) => ({ data, error: null });
        const toldAnswer = ({ p_company, p_plate }: Record<string, unknown>) => {
          const told = state.tables.expected_visits.find((e) => !e.used_at && !e.cancelled_at && ((p_company && e.company === p_company) || (p_plate && e.plate === p_plate)));
          if (told) told.used_at = at;
          return { answer: told?.answer ?? null, answered_how: told ? 'told' : null, answered_at: told ? at : null };
        };
        if (name === 'expect_visit') {
          state.tables.expected_visits.push({ id: `x${state.tables.expected_visits.length}`, flat_id: a.p_flat, reason: a.p_reason, company: a.p_company, plate: a.p_plate, answer: a.p_answer, day: new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10), made_at: at });
          return says(`x${state.tables.expected_visits.length - 1}`);
        }
        if (name === 'cancel_expected') {
          const row = state.tables.expected_visits.find((e) => e.id === a.p_id)!;
          if (row.used_at || row.cancelled_at) return { data: null, error: { message: 'too_late' } };
          row.cancelled_at = at;
        }
        const { water_times: times, water_supplies: supplies } = state.tables;
        const moves = state.tables.move_outs;
        const moving = moves?.find((m) => m.id === a.p_id && !m.closed_at && !m.cancelled_at);
        if (name === 'ask_to_move') {
          if (moves.some((m) => !m.closed_at && !m.cancelled_at)) return { data: null, error: { message: 'asked_already' } };
          moves.push({ id: `v${moves.length}`, person_id: state.tables.sign_ins.find((s) => s.phone === state.phone)?.person_id, whole_home: a.p_whole_home, last_day: a.p_last_day, pay_to: a.p_pay_to, asked_at: at, cancelled_at: null, closed_at: null, flats: { name: 'B-402' } });
        }
        if (name === 'cancel_move' || name === 'close_move') {
          if (!moving) return { data: null, error: { message: 'no_such_move' } };
          moving[name === 'cancel_move' ? 'cancelled_at' : 'closed_at'] = at;
        }
        if (name === 'close_move') {
          const { residences, sign_ins, held_credits } = state.tables;
          residences.splice(residences.findIndex((x) => x.person_id === moving!.person_id), 1);
          sign_ins.splice(sign_ins.findIndex((x) => x.person_id === moving!.person_id), 1);
          held_credits.push({ id: 'h1', amount: 50000, held_at: at, phone: '919800000001', paid_back_on: null, paid_back_by: null, flats: { name: 'B-402' }, payments: { reported_by: moving!.person_id, reported_at: '2026-12-01T06:00:00+00:00' } });
        }
        if (name === 'add_water_time') {
          if (times.some((w) => !w.removed_at && String(w.from_time) < `${a.p_to}:00` && String(w.to_time) > `${a.p_from}:00`)) return { data: null, error: { message: 'overlaps' } };
          times.push({ id: `w${times.length}`, from_time: `${a.p_from}:00`, to_time: `${a.p_to}:00` });
        }
        if (name === 'remove_water_time') times.find((w) => w.id === a.p_id)!.removed_at = at;
        if (name === 'water_came') {
          supplies.push({ id: `s${supplies.length}`, came_at: at, stopped_at: null });
          return says(`s${supplies.length - 1}`);
        }
        if (name === 'undo_water_came') supplies.splice(supplies.findIndex((w) => w.id === a.p_id), 1);
        if (name === 'water_stopped') supplies.find((w) => w.id === a.p_id)!.stopped_at = a.p_stopped ? at : null;
        if (name === 'set_helper_tell') state.tables.helper_homes.find((h) => h.id === a.p_home)!.tell = a.p_on;
        if (name === 'start_shift') {
          if (!state.tables.guards.some((g) => g.id === a.p_guard)) return { data: null, error: { message: 'not_allowed' } };
          if ((a.p_pin as string) !== '1234') return says('wrong');
          state.tables.shifts = [{ gate_id: 'g1', guard_id: a.p_guard }];
          return says('ok');
        }
        if (name === 'log_visit') {
          if (!visits.some((v) => v.phone_entry === a.p_entry)) visits.push({ id: `v${visits.length + 1}`, phone_entry: a.p_entry, flat_id: a.p_flat, flats: { name: 'B-402' }, name: a.p_name, phone: a.p_phone, reason: a.p_reason, company: a.p_company, plate: a.p_plate, code_id: null, logged_at: at, left_at: null, ...toldAnswer(a) });
          return says(visits.find((v) => v.phone_entry === a.p_entry)!.id);
        }
        if (name === 'answer_visit' && visit) {
          if (!visit.answer) Object.assign(visit, { answer: a.p_let_in ? 'in' : 'out', answered_how: 'app', answered_at: at });
          return says(visit.answer);
        }
        if (name === 'answer_by_phone' && visit) Object.assign(visit, { answer: a.p_answer, answered_how: 'phone', answered_at: at });
        if (name === 'visit_counts') return says([{ day: a.p_to, visits: 1 }, { day: a.p_from, visits: 12 }]);
        if (name === 'correct_payment') {
          const rows = state.tables.payments;
          const old = rows.find((p) => p.id === a.p_payment)!;
          if (rows.some((c) => c.corrects === old.id)) return { data: null, error: { message: 'no_such_payment' } };
          const now = old.state === 'found' ? 'missing' : 'found';
          if (now === 'found') old.state = 'closed';
          rows.unshift({ ...old, id: `m${rows.length + 5}`, state: now, found_amount: now === 'found' ? (a.p_amount ?? old.amount) : null, checked_by: state.tables.sign_ins.find((s) => s.phone === state.phone)?.person_id, corrects: old.id });
        }
        if (name === 'leave_at_gate' && visit) {
          if (!visit.answer) Object.assign(visit, { answer: 'gate', answered_how: 'app', answered_at: at });
          return says(visit.answer);
        }
        if (name === 'collect_parcel' && visit) visit.left_at = a.p_collected ? at : null;
        if (name === 'record_exit' && visit) visit.left_at = a.p_left ? at : null;
        if (name === 'set_emergency_contact') state.tables.emergency_contacts = [{ name: a.p_name, phone: a.p_phone }];
        const on = state.tables.shifts.some((h) => !h.ended_at) ? 'u1' : null;
        const signedIn = state.tables.sign_ins.find((s) => s.phone === state.phone)?.person_id ?? null;
        const mine = (c: Record<string, unknown>) => (signedIn ? c.person_id === signedIn : c.guard_id === on);
        if (name === 'agree') state.tables.consents.push({ person_id: signedIn, guard_id: signedIn ? null : on, version: a.p_version, agreed_at: at, withdrawn_at: null });
        if (name === 'stop_agreeing') state.tables.consents.filter(mine).forEach((c) => (c.withdrawn_at ??= at));
        if (name === 'remove_emergency_contact') state.tables.emergency_contacts = [];
        const came = state.tables.helper_visits;
        if (name === 'add_helper') {
          if (state.tables.helper_homes.some((h) => h.flat_id === a.p_flat && !h.ended_at && (h.helpers as { phone: string }).phone === a.p_phone)) return { data: null, error: { message: 'already_listed' } };
          state.tables.helper_homes.push({ id: `hh${state.tables.helper_homes.length}`, helper_id: `p${a.p_phone}`, flat_id: a.p_flat, name: a.p_name, kind: a.p_kind, works_here: null, ended_at: null, helpers: { phone: a.p_phone }, flats: { name: 'B-402' } });
        }
        if (name === 'end_helper') state.tables.helper_homes.find((h) => h.id === a.p_home)!.ended_at = at;
        if (name === 'helper_came') {
          const theirs = state.tables.helper_homes.filter((h) => h.helper_id === a.p_helper);
          for (const h of theirs) h.works_here ??= (a.p_said as Record<string, boolean>)[h.id as string] ?? null;
          if (!theirs.some((h) => h.works_here)) return says(null);
          came.push({ id: `hv${came.length}`, helper_id: a.p_helper, came_at: at, left_at: null });
          return says(came[came.length - 1].id);
        }
        if (name === 'undo_helper_came') {
          if (a.p_visit) came.splice(came.findIndex((v) => v.id === a.p_visit), 1);
          for (const h of state.tables.helper_homes) if ((a.p_homes as string[]).includes(h.id as string)) h.works_here = null;
        }
        if (name === 'helper_left') came.find((v) => v.id === a.p_visit)!.left_at = a.p_left ? at : null;
        if (name === 'number_to_call') return says(state.toCall);
        if (name === 'use_guest_code') return says([{ result: state.codeResult, visit: null }]);
        if (name === 'cancel_guest_code') {
          const row = state.tables.guest_codes.find((g) => g.id === a.p_code)!;
          if (row.used_at || row.cancelled_at) return { data: null, error: { message: 'too_late' } };
          row.cancelled_at = at;
          return says(null);
        }
        if (name === 'make_guest_code') {
          (state.tables.guest_codes ??= []).push({ id: 'k1', flat_id: a.p_flat, name: a.p_name, made_at: at });
          return says([{ id: 'k1', code: '482913' }]);
        }
        const steps = (row: Record<string, unknown>) => row.problem_steps as Record<string, unknown>[];
        const problem = state.tables.problems.find((p) => p.id === a.p_problem);
        const me = state.tables.sign_ins.find((s) => s.phone === state.phone)?.person_id;
        if (name === 'send_notice') {
          state.tables.notices.push({ id: `n${state.tables.notices.length + 1}`, words: a.p_words, written_by: me, written_at: at, taken_down_at: null });
          state.tables.notice_reads.push({ notice_id: `n${state.tables.notices.length}`, person_id: me });
          if (state.lost !== name) return says(`n${state.tables.notices.length}`);
        }
        if (name === 'take_down_notice') state.tables.notices.find((n) => n.id === a.p_notice)!.taken_down_at = at;
        if (name === 'read_notices') state.tables.notices.forEach((n) => state.tables.notice_reads.push({ notice_id: n.id, person_id: me }));
        if (name === 'report_problem') {
          state.tables.problems.push({ id: `b${state.tables.problems.length + 1}`, reported_by: me, kind: a.p_kind, place: a.p_place, words: a.p_words, photo: a.p_photo, seen: true, flats: { name: 'B-402' }, problem_steps: [{ id: 1, state: 'new', by_person: me, at, undone_at: null }] });
        }
        const wrong = (message: string) => Promise.resolve({ data: null, error: { message } });
        const { people, sign_ins, residences, committee_members: members, committee_asks: asks, held_credits: held } = state.tables;
        if (name === 'add_person' || name === 'change_phone') {
          if (sign_ins.some((s) => s.phone === `91${a.p_phone}`)) return wrong('phone_taken');
          if (name === 'change_phone' && a.p_person === me) sign_ins.find((s) => s.person_id === a.p_person)!.phone = `91${a.p_phone}`;
        }
        const opened = !('opened_at' in state.tables.societies[0]) || !!state.tables.societies[0].opened_at;
        const lists = state.tables.list_asks;
        const wish = (row: Record<string, unknown>) => {
          const same = lists.find((l) => l.state === 'waiting' && l.phone === row.phone);
          if (!same) lists.push({ id: `l${lists.length}`, person_id: null, gate_id: null, name: null, kind: null, committee: false, flats: null, asked_by: me, asked_at: at, state: 'waiting', ...row });
        };
        if (name === 'add_person' && opened) wish({ what: 'home', name: a.p_name, phone: a.p_phone, kind: a.p_kind, committee: a.p_committee, flats: { name: state.tables.flats.find((f) => f.id === a.p_flat)!.name } });
        if (name === 'change_phone' && a.p_person !== me) wish({ what: 'phone', person_id: a.p_person, phone: a.p_phone });
        if (name === 'change_gate_phone') wish({ what: 'gate', gate_id: a.p_gate, phone: a.p_phone });
        if (name === 'answer_list' || name === 'take_back_list') {
          const ask = lists.find((l) => l.id === a.p_ask)!;
          if (ask.state !== 'waiting') return wrong('already_answered');
          Object.assign(ask, { state: name === 'take_back_list' ? 'withdrawn' : a.p_yes ? 'agreed' : 'refused', answered_by: me });
          if (a.p_yes && ask.what === 'phone') sign_ins.find((s) => s.person_id === ask.person_id)!.phone = `91${ask.phone}`;
        }
        if (name === 'add_person' && !opened) {
          const id = `new${people.length}`;
          people.push({ id, name: a.p_name, society_id: 's1' });
          sign_ins.push({ phone: `91${a.p_phone}`, person_id: id, gate_id: null });
          residences.push({ person_id: id, flat_id: a.p_flat, kind: a.p_kind, lives_here: true, first_day: '2026-12-26', flats: { name: state.tables.flats.find((f) => f.id === a.p_flat)!.name } });
          if (a.p_committee) members.push({ id: 'n', person_id: id });
        }
        if (name === 'end_person') {
          const i = residences.findIndex((x) => x.person_id === a.p_person);
          if (i < 0) return wrong('no_such_person');
          residences.splice(i, 1);
          sign_ins.splice(sign_ins.findIndex((s) => s.person_id === a.p_person), 1);
          held.push({ id: 'h1', amount: 50000, held_at: at, phone: '919800000201', paid_back_on: null, paid_back_by: null, flats: { name: 'A-102' }, payments: { reported_by: a.p_person, reported_at: '2026-12-01T06:00:00+00:00' } });
        }
        const society = state.tables.societies[0];
        const isNew = 'opened_at' in society && !society.opened_at;
        const [made] = state.tables.society_setup;
        const { upi_changes: upis, earlier_dues: olds, guards } = state.tables;
        if (isNew && ['add_person', 'end_person', 'set_committee', 'set_home_kind', 'add_guard', 'end_guard'].includes(name)) made.people_checked = false;
        if (name === 'confirm_flats') made.flats_checked = true;
        if (name === 'confirm_people') made.people_checked = true;
        if (name === 'open_society') society.opened_at = at;
        if (name === 'set_home_kind') residences.find((r) => r.person_id === a.p_person)!.kind = a.p_kind;
        if (name === 'add_guard') guards.push({ id: `u${guards.length + 1}`, name: a.p_name });
        if (name === 'end_guard') guards.splice(guards.findIndex((g) => g.id === a.p_guard), 1);
        if (name === 'write_upi') upis.push({ id: `w${upis.length}`, new_id: a.p_upi, entered_by: me, answered_by: null, state: 'waiting' });
        if (name === 'answer_upi') {
          const change = upis.find((u) => u.id === a.p_change)!;
          if (change.state !== 'waiting') return wrong('already_answered');
          Object.assign(change, { state: a.p_right ? 'confirmed' : 'refused', answered_by: me });
          if (a.p_right) state.tables.society_settings[0].upi_id = change.new_id;
        }
        if (name === 'check_earlier_due' || name === 'undo_earlier_due') {
          const old = olds.find((d) => d.flat_id === a.p_flat)!;
          if (name === 'check_earlier_due' ? old.checked_by : old.checked_by !== me) return wrong('already_answered');
          Object.assign(old, { amount: a.p_amount, checked_by: name === 'check_earlier_due' ? me : null });
        }
        if (name === 'set_committee' && isNew) {
          const on = members.findIndex((m) => m.person_id === a.p_person);
          if (a.p_on) members.push({ id: 'n', person_id: a.p_person });
          else if (on >= 0) members.splice(on, 1);
        } else if (name === 'set_committee') {
          const waiting = asks.findIndex((x) => x.person_id === a.p_person && x.state === 'waiting');
          if (a.p_on && waiting < 0) asks.push({ id: `a${asks.length}`, person_id: a.p_person, asked_by: me, asked_at: at, state: 'waiting' });
          if (!a.p_on && waiting >= 0) asks[waiting].state = 'withdrawn';
          const on = members.findIndex((m) => m.person_id === a.p_person);
          if (!a.p_on && on >= 0) members.splice(on, 1);
        }
        if (name === 'answer_committee') {
          const ask = asks.find((x) => x.id === a.p_ask)!;
          if (ask.state !== 'waiting') return wrong('already_answered');
          Object.assign(ask, { state: a.p_yes ? 'agreed' : 'refused', answered_by: me });
          if (a.p_yes) members.push({ id: 'new', person_id: ask.person_id });
        }
        if (name === 'set_monthly_amount') state.tables.society_settings[0].monthly_amount = a.p_amount;
        if (name === 'send_bills') {
          if (state.tables.society_settings[0].monthly_amount !== a.p_amount) return wrong('amount_changed');
          if (state.tables.bills[0]?.month !== a.p_month) {
            state.tables.bills.unshift({ month: a.p_month, amount: a.p_amount, sent_at: at });
            state.dues = (state.dues as { owed: number }[]).map((d) => ({ ...d, owed: d.owed + Number(a.p_amount) }));
          }
        }
        if (name === 'pay_back_credit') Object.assign(held.find((h) => h.id === a.p_credit)!, { paid_back_on: a.p_paid_on, paid_back_by: me });
        if (name === 'undo_pay_back') Object.assign(held.find((h) => h.id === a.p_credit)!, { paid_back_on: null, paid_back_by: null });
        const spent = state.tables.expenses;
        if (name === 'month_totals') {
          const month = String(a.p_month).slice(0, 7);
          return says(state.accounts ? [{ received: 500000, spent: (month === state.returnedIn ? 70000 : 0) + spent.filter((e) => String(e.paid_on).startsWith(month) && !e.cancelled_at).reduce((sum, e) => sum + Number(e.amount), 0) }] : []);
        }
        if (name === 'add_expense') spent.push({ id: `e${spent.length + 1}`, kind: a.p_kind, words: a.p_words, amount: a.p_amount, paid_on: a.p_paid_on, bill_photo: a.p_photo, added_by: me, added_at: at, cancelled_by: null, cancelled_at: null, cancel_reason: null });
        if (name === 'cancel_expense') Object.assign(spent.find((e) => e.id === a.p_expense)!, { cancelled_by: me, cancelled_at: at, cancel_reason: a.p_reason });
        if (name === 'set_tenants_see_accounts') state.tables.society_settings[0].tenants_see_accounts = a.p_on;
        const [setup] = state.tables.society_setup;
        const out = state.tables.statements;
        const draft = { month: out.length ? '2099-01-01' : setup?.opening_month, opening: setup?.opening_balance, received: 500000, correction: 0, spent: state.spent, kinds: [{ kind: 'Plumbing', amount: state.spent }] };
        if (name === 'draft_statement') return says(setup?.opening_month ? [draft] : []);
        if (name === 'write_opening') state.tables.society_setup = [{ opening_month: setup?.opening_month ?? state.month, opening_balance: a.p_amount, opening_by: me }];
        if (name === 'publish_statement') {
          const problem = draft.month !== a.p_month ? 'wrong_month' : Number(draft.opening) + 500000 + Number(a.p_other) - state.spent !== a.p_closing ? 'figures_changed' : null;
          if (problem) return Promise.resolve({ data: null, error: { message: problem } });
          out.push({ ...draft, other: a.p_other, other_words: a.p_other_words, closing: a.p_closing, published_by: me, published_at: at });
        }
        const bookings = state.tables.hall_bookings;
        const booking = bookings.find((b) => b.id === a.p_booking);
        if (name === 'hall_times') return says([...state.taken, ...bookings.filter((b) => b.state === 'asked' || b.state === 'booked').map(({ day, part, state: s }) => ({ day, part, state: s }))]);
        if (name === 'ask_for_hall') {
          if ([...state.taken, ...bookings].some((b) => b.day === a.p_day && b.part === a.p_part)) return { data: null, error: { message: 'taken' } };
          bookings.push({ id: `h${bookings.length + 1}`, flat_id: a.p_flat, asked_by: me, asked_at: at, day: a.p_day, part: a.p_part, reason: a.p_reason, charge: 100000, state: 'asked', answered_by: null, flats: { name: 'B-402' } });
        }
        if (name === 'answer_hall' && booking) booking.state = a.p_yes ? 'booked' : 'refused';
        if (name === 'cancel_hall' && booking) booking.state = 'cancelled';
        if (name === 'set_hall') Object.assign(state.tables.society_settings[0], { hall_on: a.p_on, hall_charge: a.p_charge });
        const safety = state.tables.safety_items;
        const item = safety.find((x) => x.id === a.p_item);
        if (name === 'add_safety_item') safety.push({ id: `i${safety.length + 1}`, kind: a.p_kind, place: a.p_place, due_on: a.p_due_on, renewed_by: null, renewed_on: null });
        if (name === 'set_fire_needed') state.tables.society_settings[0].fire_not_needed = a.p_needed ? [] : [a.p_kind];
        if (name === 'renew_safety_item' && item) Object.assign(item, { due_on: a.p_due_on, renewed_by: me, renewed_on: at.slice(0, 10) });
        if (name === 'remove_safety_item' && item) item.removed_at = at;
        if (name === 'answer_problem' && problem) {
          steps(problem).push({ id: steps(problem).length + 1, state: a.p_state, by_person: me, at, undone_at: null });
          problem.seen = me === problem.reported_by;
        }
        if (name === 'undo_problem_answer' && problem) steps(problem)[steps(problem).length - 1].undone_at = at;
        if (name === 'see_problem' && problem) problem.seen = true;
        if (state.lost === name) {
          state.lost = null;
          return failed; // It was done, but the answer never came.
        }
        if (name === 'report_payment') state.payment = 'waiting';
        if (name === 'accept_missing') state.payment = null;
        return { data: name === 'my_dues' ? dues() : name === 'add_guard' ? state.tables.guards[state.tables.guards.length - 1].id : name === 'contacts' ? [{ kind: 'gate', name: '2', phone: '9800000902' }, { kind: 'gate', name: '1', phone: '9800000003' }, { kind: 'committee', name: 'Mr Das', phone: '9800000009' }] : null, error: null };
      },
      storage: {
        from: () => ({
          upload: async (path: string, _: unknown, options: unknown) => (state.down ? failed : (state.uploads.push([path, options]), { data: { path }, error: null })),
          createSignedUrl: async (path: string) => (state.down ? failed : { data: { signedUrl: `https://photos/${path}` }, error: null }),
        }),
      },
      functions: { invoke: async (name: string, { body }: { body: unknown }) => (state.calls.push([name, body]), { data: null, error: null }) },
      auth: {
        startAutoRefresh: () => {},
        stopAutoRefresh: () => {},
        getSession: async () => (await state.waits, { data: { session: state.phone && { user: { phone: state.phone } } }, error: null }),
        signInWithOtp: async ({ phone }: { phone: string }) => (state.down ? { error: { message: 'fetch failed', status: 0 } } : { error: state.tables.sign_ins.some((s) => s.phone === phone) ? null : { message: 'not_listed', status: 403 } }),
        verifyOtp: async ({ phone, token }: { phone: string; token: string }) => {
          if (state.down) return { error: { message: 'fetch failed', status: 0 } };
          if (token !== '123456') return { error: { message: 'expired', code: 'otp_expired', status: 403 } };
          state.phone = phone;
          return { error: null };
        },
        signOut: async () => ((state.phone = null), { error: null }),
      },
    },
  };
});

type State = { phone: string | null; down: boolean; payment: string | null; tables: Record<string, Record<string, unknown>[]>; calls: [string, unknown][]; refuse: Record<string, string>; dues: unknown[]; lost: string | null; uploads: [string, unknown][]; taken: Record<string, unknown>[]; accounts: boolean; returnedIn: string; month: string; spent: number; toCall: unknown[]; codeResult: string; waits: Promise<void> | null };
const { state } = server as unknown as { state: State };
const { phone } = PhoneAlerts as unknown as { phone: { allowed: string; answer: string; onTap: (kind: string) => void; cleared: number; given: number; kinds: string[] } };
const { kept } = SecureStore as unknown as { kept: Map<string, string> };

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = async (name: string | RegExp) => {
  await fireEvent.press(button(name));
  await act(async () => {});
};
const type = async (digits: string) => {
  for (const d of digits) await tap(d);
};
const open = async () => {
  await renderRouter('./src/app');
  await act(async () => {});
};
const signIn = async (phone: string) => {
  await open();
  await tap('English');
  await type(phone);
  await tap('Send me a code');
  await type('123456');
  await tap('Sign in');
};

const later = () => act(async () => void jest.advanceTimersByTime(800));

beforeEach(() => {
  kept.clear();
  Object.assign(phone, { allowed: 'on', answer: 'on', cleared: 0, given: 0, kinds: [] });
  Object.assign(state, {
    phone: null,
    down: false,
    payment: null,
    calls: [],
    refuse: {},
    dues: [],
    lost: null,
    uploads: [],
    taken: [],
    accounts: false,
    returnedIn: '',
    month: '',
    spent: 200000,
    toCall: [],
    codeResult: 'wrong',
    waits: null,
    tables: {
      visits: [],
      expected_visits: [],
      emergency_contacts: [],
      consents: [...['x1', 'x2', 'x3', 'x4', 'x9'].map((id) => ({ person_id: id, guard_id: null })), ...['u1', 'u2'].map((id) => ({ person_id: null, guard_id: id }))].map((who) => ({ ...who, version: PRIVACY_VERSION, agreed_at: '2026-12-01T05:00:00+00:00', withdrawn_at: null })),
      helper_homes: [],
      helper_visits: [],
      shifts: [],
      notices: [],
      notice_reads: [],
      problems: [],
      hall_bookings: [],
      expenses: [],
      bills: [{ flat_id: 'f1', month: '2026-12-01', amount: 500000, sent_at: '2026-12-26T05:00:00+00:00' }],
      committee_members: [],
      committee_asks: [],
      list_asks: [],
      held_credits: [],
      society_setup: [],
      statements: [],
      upi_changes: [],
      earlier_dues: [],
      safety_items: [],
      move_outs: [],
      water_times: [],
      water_supplies: [],
      society_settings: [{ monthly_amount: 400000, hall_on: false, hall_charge: 0 }],
      flats: [{ id: 'f1', name: 'B-402' }],
      sign_ins: [{ phone: '919800000001', person_id: 'x1', gate_id: null }, { phone: '919800000003', person_id: null, gate_id: 'g1' }],
      people: [{ id: 'x1', name: 'Sarah', society_id: 's1' }],
      residences: [{ person_id: 'x1', flat_id: 'f1', kind: 'owner', lives_here: true, first_day: '2026-01-01', flats: { name: 'B-402' } }],
      gates: [{ id: 'g1', number: 1 }],
      guards: [{ id: 'u1', name: 'Ramesh' }],
      societies: [{ name: 'Green View' }],
    },
  });
});

test('a number on no list, a wrong code and no internet are told apart', async () => {
  await open();
  await tap('English');
  expect(screen.queryByText(/Samples/)).toBeNull();
  await type('9811111111');
  await tap('Send me a code');
  expect(screen.getByText('This number is not on the society’s list. Please tell your committee.')).toBeTruthy();
  await tap('Clear');
  await type('9800000001');
  state.down = true;
  await tap('Send me a code');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await tap('Send me a code');
  await type('000000');
  await tap('Sign in');
  expect(screen.getByText('This code is not right.')).toBeTruthy();
});

test('a resident sees their own bill, and only what is connected', async () => {
  await signIn('9800000001');
  expect(screen.getByText(/Sarah/)).toBeTruthy();
  expect(screen.getByText('₹5,000 by 31 December')).toBeTruthy();
  expect(button('Call Mr Das')).toBeTruthy();
  for (const closed of ['Community hall', 'Society accounts']) expect(screen.queryByText(closed)).toBeNull();
  for (const path of ['/notice-write', '/problems-all', '/visitor', '/work', '/safety-kind', '/settings', '/committee', '/gate', '/setup']) {
    await act(async () => router.push(path as never));
    expect(screen).toHavePathname('/home');
  }
});

test('a reported payment goes to the server once, in paise, and "Pay" does not come back', async () => {
  await signIn('9800000001');
  await tap('Pay ₹5,000');
  await tap('Pay ₹5,000');
  state.down = true;
  await tap('Yes, it did');
  expect(screen.getByText('Did the payment go through?')).toBeTruthy();
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  state.calls = [];
  await tap('Yes, it did');
  expect(screen.getByText('Thank you, Sarah')).toBeTruthy();
  expect(state.calls.filter(([name]) => name === 'report_payment')).toEqual([['report_payment', { p_flat: 'f1', p_amount: 500000, p_sure: true }]]);
  await tap('Done');
  expect(screen.queryByRole('button', { name: 'Pay ₹5,000' })).toBeNull();
});

test('a payment that was not found can be given up, and then paid', async () => {
  state.payment = 'missing';
  await signIn('9800000001');
  await tap('See what to do');
  await tap('No money left. I will pay');
  expect(state.calls.some(([name]) => name === 'accept_missing')).toBe(true);
  expect(button('Pay ₹5,000')).toBeTruthy();
});

test('a missing payment is looked for again with its own amount, not what is due now', async () => {
  state.payment = 'missing';
  state.tables.payments = [{ id: 'm1', flat_id: 'f1', amount: 100000, state: 'missing', reported_by: 'x1', reported_at: '2026-12-26T06:00:00+00:00' }];
  await signIn('9800000001');
  await tap('See what to do');
  expect(screen.getByText(/bank account for ₹1,000\./)).toBeTruthy();
  await tap('The money left. Look again');
  expect(state.calls.find(([name]) => name === 'report_payment')![1]).toMatchObject({ p_amount: 100000 });
});

test('already paid another way: reported once, and asked again only if it could not be sent', async () => {
  await signIn('9800000001');
  await tap('I have already paid');
  state.down = true;
  await tap('Yes, I have paid');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  expect(button('Yes, I have paid')).toBeTruthy();
  state.down = false;
  await later();
  await tap('Yes, I have paid');
  expect(screen.getByText('Thank you, Sarah')).toBeTruthy();
  await tap('Done');
  expect(screen.getByText('Being checked')).toBeTruthy();
  expect(state.payment).toBe('waiting');
  expect(state.calls.filter(([name]) => name === 'report_payment').at(-1)).toEqual(['report_payment', { p_flat: 'f1', p_amount: 500000, p_sure: true }]);
});

test('a paid flat sees its receipt', async () => {
  state.payment = 'found';
  Object.assign(state.tables, {
    receipts: [{ flat_id: 'f1', number: 7, amount: 500000, payment_id: 'm1' }],
    payments: [{ id: 'm1', flat_id: 'f1', reported_by: 'x1', reported_at: '2026-12-26T06:00:00+00:00' }],
    bills: [{ flat_id: 'f1', month: '2026-12-01', sent_at: '2026-12-26T05:00:00+00:00' }],
  });
  await signIn('9800000001');
  expect(screen.getByText('Nothing needs you today')).toBeTruthy();
  await tap(/^Maintenance/);
  await tap('See my last receipt');
  expect(screen.getByText('GV-2026-0007')).toBeTruthy();
  expect(screen.getByText(/Paid by Sarah, B-402/)).toBeTruthy();
});

test('a receipt stops counting once its payment was not in the bank after all', async () => {
  state.payment = 'found';
  const payment = { flat_id: 'f1', reported_by: 'x1', reported_at: '2026-12-26T06:00:00+00:00' };
  Object.assign(state.tables, {
    receipts: [{ flat_id: 'f1', number: 7, amount: 500000, payment_id: 'm2' }, { flat_id: 'f1', number: 6, amount: 400000, payment_id: 'm1' }],
    payments: [{ ...payment, id: 'm1' }, { ...payment, id: 'm2' }, { ...payment, id: 'm3', corrects: 'm2' }],
    bills: [{ flat_id: 'f1', month: '2026-12-01', sent_at: '2026-12-26T05:00:00+00:00' }],
  });
  await signIn('9800000001');
  await tap(/^Maintenance/);
  await tap('See my last receipt');
  expect(screen.getByText('GV-2026-0006')).toBeTruthy();
});

describe('the committee', () => {
  const now = new Date();
  const before = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const last = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}`; // So this month's are always to send.
  const pays = (id: string, flat_id: string, reported_by: string, sure = true) => ({ id, flat_id, amount: 500000, sure, reference: null, reported_by, reported_at: `2026-12-26T06:0${id.slice(1)}:00+00:00`, state: 'waiting' });
  beforeEach(() => {
    const { tables } = state;
    tables.sign_ins.push({ phone: '919800000002', person_id: 'x2', gate_id: null });
    tables.people.push({ id: 'x2', name: 'Anita' }, { id: 'x3', name: 'Omar' });
    tables.residences.push({ person_id: 'x2', flat_id: 'f2', kind: 'owner', lives_here: true, first_day: '2026-01-01', flats: { name: 'B-203' } });
    tables.committee_members = [{ id: 'c1', person_id: 'x2' }];
    tables.society_settings = [{ monthly_amount: 500000, upi_id: 'gv@madeup' }];
    tables.bills = [{ month: `${last}-01`, amount: 500000, sent_at: '2026-01-01T06:00:00+00:00' }];
    tables.flats = [['f3', 'A', 102], ['f2', 'B', 203], ['f1', 'B', 402]].map(([id, block, number]) => ({ id, block, number, name: `${block}-${number}` }));
    tables.payments = [pays('m1', 'f1', 'x1'), pays('m2', 'f3', 'x3', false), pays('m3', 'f2', 'x2')];
    state.dues = ['f1', 'f2', 'f3'].map((flat_id) => ({ flat_id, billed: 500000, owed: 500000, credit: 0 }));
  });

  test('sends the month’s bills once, for the amount that was looked at', async () => {
    const at = '2026-02-01T06:00:00+00:00';
    state.tables.payments = [{ id: 'm8', flat_id: 'f1', state: 'found', found_amount: 200000, corrects: null, reported_at: at }, { id: 'm9', flat_id: 'f3', state: 'found', found_amount: 100000, corrects: null, reported_at: at }, { id: 'm10', flat_id: 'f3', state: 'missing', found_amount: null, corrects: 'm9', reported_at: at }];
    (state.dues as { flat_id: string; owed: number }[]).find((d) => d.flat_id === 'f1')!.owed = 300000;
    await signIn('9800000002');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    expect(screen.getByText(/^₹2,000 of ₹15,000 for this month\./)).toBeTruthy(); // The corrected payment does not count.
    await tap('Monthly bills');
    expect(screen.getByText(/^₹15,000 in all\./)).toBeTruthy();
    await tap('Change the amount');
    for (const digit of '6000') await tap(digit);
    await tap('Use this amount');
    expect(screen.getByText(/^₹18,000 in all\./)).toBeTruthy();
    state.tables.society_settings[0].monthly_amount = 550000; // Another member changed it.
    await later();
    await tap('Send 3 bills');
    expect(screen.getByText('The amount has changed. Please look at it again.')).toBeTruthy();
    expect(screen.getByText(/^₹16,500 in all\./)).toBeTruthy();
    await later();
    state.lost = 'send_bills';
    await tap('Send 3 bills');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Send 3 bills');
    expect(screen.getByText(/ bills are sent$/)).toBeTruthy();
    expect(state.tables.bills).toHaveLength(2);
    // Also asked for when no answer came. The server tells each phone once.
    expect(sentTo('alert')).toEqual([{ bills: state.tables.bills[0].month }, { bills: state.tables.bills[0].month }]);
    await later();
    await tap('Done');
    expect(screen.getByText(/^₹0 of ₹29,500, with earlier dues\./)).toBeTruthy(); // ₹13,000 from before, and ₹16,500 new.
  });

  test('guards: added once, given a new number, and taken off the list', async () => {
    state.tables.shifts = [{ gate_id: 'g1', guard_id: 'u1' }];
    await signIn('9800000002');
    await act(async () => router.push('/work'));
    await tap('Guards');
    expect(screen.getByText('At the gate now')).toBeTruthy();
    await tap('Add a guard');
    await fireEvent.changeText(screen.getByLabelText('Their name'), ' ramesh ');
    await tap('Next');
    expect(screen.getByText('A guard with this name is on the list. Add another name to it.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Their name'), 'Omar');
    await tap('Next');
    await type('4321');
    state.lost = 'add_guard';
    await tap('Add');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Add');
    expect(screen).toHavePathname('/guards');
    expect(screen.getByText('Omar: saved.')).toBeTruthy();
    expect(state.tables.guards).toHaveLength(2);
    await fireEvent(screen.getByText('Guards'), 'touchStart');
    expect(screen.queryByText('Omar: saved.')).toBeNull(); // It must not cover the next page's buttons.

    await tap(/^Ramesh/);
    await tap('Give a new secret number');
    await type('5678');
    await later();
    await tap('Use this number');
    expect(state.calls).toContainEqual(['reset_pin', { p_guard: 'u1', p_pin: '5678' }]);
    await later();
    await tap(/^Ramesh/);
    await tap('Take off the list');
    expect(screen.getByText('They are at the gate now. Their shift ends at once.')).toBeTruthy();
    state.down = true;
    await later();
    await tap('Yes, take them off');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, take them off');
    expect(screen).toHavePathname('/guards');
    expect(state.tables.guards.map((g) => g.name)).toEqual(['Omar']);
  });
  const openChecks = async () => {
    await signIn('9800000002');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    await tap('Check now');
  };
  const sent = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);

  test('sees the figures and only what is connected', async () => {
    await signIn('9800000002');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    expect(screen.getByText('0 of 3 flats have paid')).toBeTruthy();
    expect(screen.getByText('2 payments to check')).toBeTruthy(); // Never their own flat's.
    await tap('Committee work');
    await act(async () => router.push('/upi'));
    expect(screen).toHavePathname('/home');
  });

  test('answers payments one by one, and receipts go out on leaving', async () => {
    await openChecks();
    expect(screen.getByText(/From B-402, Sarah/)).toBeTruthy();
    await tap('Yes, it is there');
    expect(sent('check_payment')).toEqual([{ p_payment: 'm1', p_found: true }]);
    expect(screen.getByText('B-402 will get a receipt.')).toBeTruthy();
    expect(screen.getByText(/From A-102, Omar/)).toBeTruthy();
    expect(screen.getByText('They are not sure it went through.')).toBeTruthy();
    expect(sent('finish_checking')).toHaveLength(0);
    await tap('Stop for now');
    expect(sent('finish_checking')).toHaveLength(1);
  });

  test('an answer can be taken back, unless Undo has closed', async () => {
    await openChecks();
    await tap('No, I cannot find it');
    await tap('Undo');
    expect(sent('undo_check')).toEqual([{ p_payment: 'm1' }]);
    expect(screen.getByText(/From B-402, Sarah/)).toBeTruthy();
    await later(); // A double tap runs once.
    await tap('Yes, it is there');
    state.refuse.undo_check = 'too_late';
    await tap('Undo');
    expect(screen.getByText('It is too late to undo this.')).toBeTruthy();
    expect(screen.queryByText(/From B-402, Sarah/)).toBeNull();
  });

  test('puts a wrong answer about a payment right later', async () => {
    const answered = { checked_by: 'x3', checked_at: new Date().toISOString() };
    state.tables.payments = [{ ...pays('m1', 'f1', 'x1'), ...answered, state: 'found', found_amount: 450000 }, { ...pays('m2', 'f2', 'x2'), ...answered, state: 'found' }, { ...pays('m3', 'f3', 'x3'), ...answered, state: 'missing' }, pays('m4', 'f3', 'x3')];
    await signIn('9800000002');
    await act(async () => router.push('/work'));
    await tap('Checked payments');
    expect(screen.queryByText(/B-203/)).toBeNull(); // Never their own flat's.
    await tap(/A-102, ₹5,000/);
    expect(screen.getByText('A-102 has sent a newer payment. Check that one first.')).toBeTruthy();
    await tap('Go back');
    await later();
    await tap(/B-402, ₹4,500/); // What reached the bank, not what was reported.
    expect(screen.getByText(/Found in the bank\s+Answered by Omar/)).toBeTruthy();
    state.down = true;
    await later();
    await tap('Yes, it was not in the bank');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    state.refuse.correct_payment = 'already_paid_back';
    await later();
    await tap('Yes, it was not in the bank');
    expect(screen.getByText(/already paid back/)).toBeTruthy();
    delete state.refuse.correct_payment;
    await later();
    await tap('Yes, it was not in the bank');
    expect(sent('correct_payment').at(-1)).toEqual({ p_payment: 'm1' });
    expect(sent('finish_checking')).toHaveLength(1);
    expect(screen.getByText('We will ask B-402 to check.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /B-402, ₹5,000.*Not found in the bank/ })).toBeTruthy(); // What the flat said, once more.
    expect(screen.getAllByText(/B-402/)).toHaveLength(2); // The message, and the answer that stands now.
  });

  test('writes another amount when checking, and when an answer had the wrong one', async () => {
    await openChecks();
    await tap('Yes, but a different amount');
    await type('900');
    await later();
    state.down = true;
    await tap('Use this amount');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Use this amount');
    expect(sent('check_payment').at(-1)).toEqual({ p_payment: 'm1', p_found: true, p_amount: 90000 });
    expect(screen.getByText('B-402 will get a receipt for ₹900.')).toBeTruthy();
    await tap('Stop for now');

    state.tables.payments = [{ ...pays('m1', 'f1', 'x1'), checked_by: 'x2', checked_at: new Date().toISOString(), state: 'found', found_amount: 90000 }];
    await act(async () => router.push('/checked'));
    await tap(/B-402, ₹900/);
    await later();
    await tap('It was a different amount');
    await type('950');
    await later();
    state.lost = 'correct_payment'; // Turned round, but the answer never came.
    await tap('Use this amount');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Use this amount');
    expect(sent('correct_payment')).toEqual([{ p_payment: 'm1' }, { p_payment: 'm1' }, { p_payment: 'm6', p_amount: 95000 }]);
    expect(screen.getByText('B-402 will get a receipt for ₹950.')).toBeTruthy();
    expect(screen.getByText('Found in the bank')).toBeTruthy();
    expect(screen.getByText('B-402, ₹950')).toBeTruthy();
  });

  test('sees how many visitors came each day, and can try again', async () => {
    await signIn('9800000002');
    await act(async () => router.push('/work'));
    state.down = true;
    await tap('Visitors each day');
    state.down = false;
    await tap('Try again');
    expect(screen.getByText('1 visitor')).toBeTruthy();
    expect(screen.getByText('12 visitors')).toBeTruthy();
    expect(screen.getAllByText('No visitors')).toHaveLength(12);
  });

  test('is told when nothing was saved', async () => {
    await openChecks();
    state.down = true;
    await tap('Yes, it is there');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    expect(screen.getByText(/From B-402, Sarah/)).toBeTruthy();
    expect(screen.queryByText('B-402 will get a receipt.')).toBeNull();
    state.down = false;
    state.refuse.check_payment = 'already_answered';
    state.tables.payments[0].state = 'missing';
    await later();
    await tap('Yes, it is there');
    expect(screen.getByText('Someone else has already answered this one.')).toBeTruthy();
    expect(screen.queryByText('B-402 will get a receipt.')).toBeNull();
    expect(screen.getByText(/From A-102, Omar/)).toBeTruthy();
  });

  test('sees which payments the flat asked to look for again', async () => {
    state.tables.changes = [{ record: 'payments', action: 'update', at: '2026-12-26T06:01:00+00:00', new: { state: 'closed', flat_id: 'f1' } }];
    await openChecks();
    expect(screen.getByText('Not found before. They asked us to look again.')).toBeTruthy();
  });

  test('reminds a flat once, and not one that has just reported', async () => {
    state.tables.payments = [];
    const opened = jest.spyOn(Linking, 'openURL').mockClear().mockResolvedValue(undefined);
    state.tables.sign_ins.push({ phone: '919800000301', person_id: 'x3', gate_id: null }, { phone: '919800000302', person_id: 'x4', gate_id: null });
    state.tables.people.push({ id: 'x4', name: 'Baby' });
    const lives = { flat_id: 'f3', lives_here: true, first_day: '2026-01-01', flats: { name: 'A-102' } };
    state.tables.residences.push({ ...lives, person_id: 'x4', kind: 'family' }, { ...lives, person_id: 'x3', kind: 'tenant' });
    await signIn('9800000002');
    await act(async () => router.push('/dues'));
    expect(screen.getByText('3 flats. Only the committee sees this.')).toBeTruthy();
    await tap('Remind A-102 on WhatsApp');
    expect(sent('note_reminder')).toEqual([{ p_flat: 'f3' }]);
    const [link] = opened.mock.lastCall!;
    expect(link).toMatch(/^whatsapp:\/\/send\?text=.*&phone=919800000301$/); // Omar, not the family member.
    expect(decodeURIComponent(link)).toMatch(/Hello Omar,\nA kind reminder from the committee of .*: ₹5,000 is due for A-102\./);
    state.refuse.note_reminder = 'nothing_to_remind';
    state.tables.payments = [pays('m1', 'f1', 'x1')];
    await tap('Remind B-402 on WhatsApp');
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.getByText('To be checked')).toBeTruthy();
  });
});

test('opening without internet asks to try again, and keeps the sign-in', async () => {
  state.phone = '919800000001';
  state.down = true;
  await open();
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await tap('Try again');
  expect(screen.getByText(/Sarah/)).toBeTruthy();
});

test('someone taken off the list is signed out', async () => {
  state.phone = '919811111111';
  await open();
  expect(state.phone).toBeNull();
  expect(button('English')).toBeTruthy();
});

const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const sentTo = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);

describe('the gate', () => {
  const startShift = async () => {
    await signIn('9800000003');
    await tap('Ramesh');
    await type('1234');
    await tap('Start my shift');
  };
  const askFlat = async () => {
    await tap('New visitor');
    await tap('Block B');
    await type('402');
    await tap('Next');
    await tap('Delivery');
    await tap('Amazon');
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Arun');
    await tap('Next');
    await type('9812345678');
    await tap('Ask B-402');
  };

  test('a wrong PIN and a locked guard are told apart', async () => {
    await signIn('9800000003');
    await tap('Ramesh');
    await type('9999');
    await tap('Start my shift');
    expect(screen.getByText('This number is not right.')).toBeTruthy();
    const locked = jest.spyOn(server as unknown as { rpc: () => Promise<unknown> }, 'rpc').mockResolvedValueOnce({ data: 'locked', error: null });
    await later();
    await tap('Start my shift');
    expect(screen.getByText('Too many wrong numbers. Please wait 15 minutes.')).toBeTruthy();
    locked.mockRestore();
  });

  test('the flat’s answer reaches the guard by itself', async () => {
    await startShift();
    await askFlat();
    expect(screen.getByText('Asking B-402')).toBeTruthy();
    expect(sentTo('alert')).toEqual([{ visit: 'v1' }]);
    Object.assign(state.tables.visits[0], { answer: 'in', answered_how: 'app', answered_at: new Date().toISOString() });
    await pass(3500);
    expect(screen.getByText('Let them in')).toBeTruthy();
    await tap('Done');
    expect(screen.getByText('Inside now: 1')).toBeTruthy();
    await tap('Record that Arun has left');
    expect(screen.getByText('Nobody is inside now')).toBeTruthy();
    await pass(16_000); // The list is read again without them.
    await tap('Undo');
    expect(screen.getByText('Inside now: 1')).toBeTruthy();
  });

  test('what the flat said beforehand is there at once, and the home is told', async () => {
    state.tables.expected_visits = [{ id: 'x', flat_id: 'f1', reason: 'Delivery', company: 'Amazon', plate: null, answer: 'gate' }];
    await startShift();
    await askFlat();
    expect(sentTo('log_visit')).toEqual([expect.objectContaining({ p_reason: 'Delivery', p_company: 'Amazon', p_plate: null })]);
    expect(screen.getByText('Keep the parcel')).toBeTruthy();
    expect(screen.getByText('The flat said this before they came.')).toBeTruthy();
    expect(sentTo('alert')).toEqual([{ visit: 'v1' }]);
  });

  test('made-up answers never reach a real gate', async () => {
    await startShift();
    await askFlat();
    await pass(30_000); // On made-up data block B says no after 6 seconds.
    expect(screen.getByText('Asking B-402')).toBeTruthy();
  });

  test('asking again after a lost answer makes one visit', async () => {
    await startShift();
    const rpc = server!.rpc;
    const lost = jest.spyOn(server as unknown as { rpc: (n: string, a: unknown) => Promise<unknown> }, 'rpc').mockImplementation(async (name, args) => {
      const answer = await (rpc as unknown as (n: string, a: unknown) => Promise<unknown>)(name, args);
      return name === 'log_visit' ? { data: null, error: { message: 'fetch failed' } } : answer;
    });
    await askFlat();
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    lost.mockRestore();
    await later();
    await tap('Ask B-402');
    expect(screen.getByText('Asking B-402')).toBeTruthy();
    expect(state.tables.visits).toHaveLength(1);
  });

  test('after a minute the guard gets a number to call, and nobody answering keeps the visitor out', async () => {
    state.toCall = [{ name: 'Sarah', phone: '9800000001' }];
    const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await startShift();
    await askFlat();
    expect(screen.queryByText('Call the flat')).toBeNull();
    await pass(61_000);
    await tap('Call the flat');
    expect(screen.getByText('Sarah, 98000\u00a000001')).toBeTruthy();
    expect(dial).toHaveBeenCalledWith('tel:+919800000001');
    await tap('No one answered');
    expect(screen.getByText('Do not let in')).toBeTruthy();
    expect(sentTo('answer_by_phone')).toEqual([{ p_visit: 'v1', p_answer: 'none' }]);
  });

  test('says when answers may be missing, and when another phone took over', async () => {
    await startShift();
    await askFlat();
    state.down = true;
    await pass(3500);
    expect(screen.getByText(/Answers may be missing/)).toBeTruthy();
    state.down = false;
    state.tables.shifts = [{ gate_id: 'g1', guard_id: 'u2' }];
    await pass(3500);
    expect(screen.getByText('Who is on duty?')).toBeTruthy();
  });

  test('a guard taken off the list goes from the gate phone', async () => {
    const [ramesh, ...others] = state.tables.guards;
    await startShift();
    state.tables.guards = others;
    state.tables.shifts = [];
    await pass(15_500);
    await pass(100);
    expect(screen.getByText('Who is on duty?')).toBeTruthy();
    expect(screen.queryByText('Ramesh')).toBeNull();

    // Taken off after this phone last read the list.
    state.tables.guards = [ramesh, ...others];
    await pass(60_500);
    await tap('Ramesh');
    await type('1234');
    state.tables.guards = others;
    await tap('Start my shift');
    expect(screen).toHavePathname('/duty');
    expect(screen.queryByText('Ramesh')).toBeNull();
  });

  test('a flat that calls can change its answer, and the guard sees the new one', async () => {
    await startShift();
    await askFlat();
    Object.assign(state.tables.visits[0], { reason: 'Repair', answer: 'in', answered_how: 'app', answered_at: new Date().toISOString() });
    await pass(3500);
    expect(screen.getByText('Let them in')).toBeTruthy();
    await tap('Done');
    expect(screen.getByText('Inside now: 1')).toBeTruthy();
    await tap('A flat changed its answer');
    await tap(/^Arun, B-402/);
    expect(screen.getByText('Do not let Arun in?')).toBeTruthy();
    await later();
    state.down = true;
    await tap('Yes, do not let them in');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, do not let them in');
    expect(screen.getByText('Do not let in')).toBeTruthy();
    expect(sentTo('answer_by_phone').at(-1)).toEqual({ p_visit: 'v1', p_answer: 'out' });
    await tap('Done');
    await pass(15_500);
    expect(screen.getByText('Nobody is inside now')).toBeTruthy();

    // And back again, while they still wait outside.
    await tap('A flat changed its answer');
    await tap(/^Arun, B-402/);
    await later();
    await tap('Yes, let them in');
    expect(screen.getByText('Let them in')).toBeTruthy();
    await tap('Done');
    expect(screen.getByText('Inside now: 1')).toBeTruthy();
  });

  test('a parcel is kept at the gate until it is collected', async () => {
    await startShift();
    await askFlat();
    Object.assign(state.tables.visits[0], { answer: 'gate', answered_how: 'app', answered_at: new Date().toISOString() });
    await pass(3500);
    expect(screen.getByText('Keep the parcel')).toBeTruthy();
    await tap('Done');
    expect(screen.getByText('Nobody is inside now')).toBeTruthy();
    await tap('B-402 has collected the parcel');
    expect(sentTo('record_exit')).toEqual([{ p_visit: 'v1', p_left: true }]);
    expect(screen.getByText('B-402 has its parcel.')).toBeTruthy();
    await tap('Undo');
    await later();
    await tap('A flat changed its answer');
    await tap(/^Arun, B-402/);
    await later();
    await tap('Do not let in');
    expect(sentTo('answer_by_phone').at(-1)).toEqual({ p_visit: 'v1', p_answer: 'out' });
    await tap('Done');
    expect(screen.queryByText(/^Parcels to collect/)).toBeNull();
  });

  test('guest codes are checked by the server', async () => {
    await startShift();
    await tap('Guest has a code');
    await type('111111');
    await tap('Check the code');
    expect(screen.getByText('This code is not right.')).toBeTruthy();
    state.codeResult = 'locked';
    await later();
    await tap('Check the code');
    expect(screen.getByText('Too many wrong codes. Please wait 5 minutes.')).toBeTruthy();
  });
});

describe('alerts', () => {
  const arrive = () => state.tables.visits.push({ id: 'v9', flat_id: 'f1', flats: { name: 'B-402' }, name: 'Arun', reason: 'Delivery', logged_at: new Date().toISOString(), answer: null, left_at: null });

  test('they are offered once, before the phone asks, and this phone is saved', async () => {
    phone.allowed = 'off';
    await signIn('9800000001');
    expect(sentTo('save_alert_phone')).toEqual([]);
    await tap('See how');
    expect(screen.getByText('Shall we tell you when someone is at the gate?')).toBeTruthy();
    await tap('Yes, tell me');
    expect(screen.getByText('Alerts are on')).toBeTruthy();
    expect(sentTo('save_alert_phone')).toEqual([{ p_token: 'this-phone', p_language: 'en' }]);
    await tap('Done');
    expect(screen.queryByText('Know when someone is at the gate')).toBeNull();
    expect(screen.queryByText('Alerts on this phone')).toBeNull();
  });

  test('“Not now” is remembered, and they stay easy to find', async () => {
    phone.allowed = 'off';
    await signIn('9800000001');
    await tap('See how');
    await tap('Not now');
    expect(screen.queryByText('Know when someone is at the gate')).toBeNull();
    await open();
    expect(screen.queryByText('Know when someone is at the gate')).toBeNull();
    phone.answer = 'blocked';
    await tap(/^Alerts on this phone/);
    await tap('Yes, tell me');
    expect(screen.getByText('Alerts are turned off in your phone’s settings')).toBeTruthy();
  });

  test('never says they are on when this phone could not be saved', async () => {
    phone.allowed = 'off';
    state.refuse = { save_alert_phone: 'fetch failed' };
    await signIn('9800000001');
    await tap('See how');
    await tap('Yes, tell me');
    expect(screen.queryByText('Alerts are on')).toBeNull();
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  });

  test('a delivery is left at the gate, and ticked off once', async () => {
    arrive();
    await signIn('9800000001');
    await tap('See who it is');
    await tap('Leave it at the gate');
    expect(state.calls.filter(([name]) => name === 'leave_at_gate' || name === 'answer_visit')).toEqual([['leave_at_gate', { p_visit: 'v9' }]]);
    await tap('Done');
    await fireEvent.press(screen.getByText('Parcels at the gate'));
    state.down = true;
    await tap('I have the parcel Arun brought');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('I have the parcel Arun brought');
    expect(state.calls.filter(([name]) => name === 'collect_parcel').at(-1)).toEqual(['collect_parcel', { p_visit: 'v9', p_collected: true }]);
    expect(screen.getByText('No parcel is waiting for you.')).toBeTruthy();
  });

  test('a tapped alert opens the visitor, and the tray is cleared once answered', async () => {
    await signIn('9800000001');
    arrive();
    phone.kinds = [];
    await act(async () => phone.onTap('visitor'));
    await later();
    expect(screen.getByText('Arun is at the gate')).toBeTruthy();
    expect(phone.kinds).toEqual([]);
    await tap('Let Arun in');
    expect(phone.kinds).toContain('visitors');
    expect(phone.kinds).not.toContain('news');
  });

  test('a tapped alert that was already answered opens home', async () => {
    await signIn('9800000001');
    await act(async () => phone.onTap('visitor'));
    await later();
    expect(screen.getByText('Maintenance is due')).toBeTruthy();
  });

  test('a tapped notice opens the notices, and a tapped bill opens home', async () => {
    await signIn('9800000001');
    expect(phone.kinds).toContain('news'); // Opening Nestly takes them out of the tray.
    state.tables.notices.push({ id: 'n9', words: 'No water on Sunday', written_by: 'x1', written_at: new Date().toISOString(), taken_down_at: null });
    await act(async () => phone.onTap('notice'));
    await later();
    expect(screen).toHavePathname('/notices');
    expect(screen.getByText('No water on Sunday')).toBeTruthy();
    await act(async () => phone.onTap('bill'));
    await later();
    expect(screen).toHavePathname('/home');
    expect(screen.getByText('Maintenance is due')).toBeTruthy();
  });

  test('signing out stops alerts on this phone', async () => {
    await signIn('9800000001');
    await tap(/^ভাষা/);
    phone.cleared = 0;
    await tap('Sign out');
    expect(phone.cleared).toBe(1);
    expect(sentTo('forget_alert_phone')).toEqual([{ p_token: 'this-phone' }]);
    expect(phone.given).toBe(1);
  });

  test('gate phones are never signed up', async () => {
    await signIn('9800000003');
    expect(sentTo('save_alert_phone')).toEqual([]);
  });

  test('an owner who lives elsewhere is asked about bills and notices, not the gate', async () => {
    phone.allowed = 'off';
    state.tables.residences[0].lives_here = false;
    await signIn('9800000001');
    expect(screen.getByText('Know when there is a bill or notice')).toBeTruthy();
    await tap('See how');
    expect(screen.getByText('Shall we tell you about new bills and notices?')).toBeTruthy();
    expect(screen.queryByText(/who it is/)).toBeNull();
    await tap('Yes, tell me');
    expect(sentTo('save_alert_phone')).toHaveLength(1);
  });
});

describe('at home', () => {
  const arrive = (part = {}) => state.tables.visits.push({ id: 'v9', flat_id: 'f1', flats: { name: 'B-402' }, name: 'Arun', reason: 'Delivery', logged_at: new Date().toISOString(), answer: null, left_at: null, ...part });

  test('a visitor appears while the app is open, and the answer is sent', async () => {
    await signIn('9800000001');
    arrive();
    await pass(5500);
    expect(screen.getByText('Someone is at the gate')).toBeTruthy();
    expect(screen.getByText('Arun, Delivery')).toBeTruthy();
    await tap('See who it is');
    expect(screen.getByText('A delivery for your home.')).toBeTruthy();
    await tap('Let Arun in');
    expect(screen.getByText('Arun can come in')).toBeTruthy();
    expect(sentTo('answer_visit')).toEqual([{ p_visit: 'v9', p_let_in: true }]);
    await tap('Done');
    expect(screen.queryByText('Someone is at the gate')).toBeNull();
  });

  test('the first answer stands, and an unsent one is not shown as sent', async () => {
    arrive();
    await signIn('9800000001');
    await tap('See who it is');
    state.down = true;
    await tap('Let Arun in');
    expect(screen.queryByText('Arun can come in')).toBeNull();
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    state.tables.visits[0].answer = 'out';
    await tap('Let Arun in');
    expect(screen.getByText('Arun will not come in')).toBeTruthy();
    expect(screen.getByText('This was answered before you.')).toBeTruthy();
  });

  test('a guest code is made by the server and kept on this phone until it is used', async () => {
    await signIn('9800000001');
    await tap('I am expecting someone');
    await tap('Guest');
    await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nilima');
    await tap('Make a gate code');
    expect(screen.getByText('482 913')).toBeTruthy();
    await open(); // The app is started again.
    expect(screen.getByText('Nilima')).toBeTruthy();
    state.tables.guest_codes[0].used_at = 'now';
    await pass(61_000);
    expect(screen.queryByText('Nilima')).toBeNull();
  });

  test('a delivery is expected, and goes from the home once it has come', async () => {
    await signIn('9800000001');
    await tap('I am expecting someone');
    await tap('Delivery');
    await tap('Amazon');
    state.down = true;
    await tap('Let them come to my door');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    state.refuse = { expect_visit: 'too_many' };
    await tap('Let them come to my door');
    expect(screen.getByText('That is 20 for today. You can add more tomorrow.')).toBeTruthy();
    state.refuse = {};
    await later();
    await tap('Let them come to my door');
    expect(sentTo('expect_visit').at(-1)).toEqual({ p_flat: 'f1', p_reason: 'Delivery', p_company: 'Amazon', p_plate: null, p_answer: 'in' });
    expect(screen.getByText('The guard will let them in without asking you.')).toBeTruthy();
    state.tables.expected_visits[0].used_at = 'now';
    await later();
    await tap('It is not coming');
    expect(screen.getByText('It has already come, or was taken off.')).toBeTruthy();
    expect(screen).toHavePathname('/home');
    expect(screen.queryByText('Amazon')).toBeNull();
  });

  test('a guest code can be cancelled, unless the guest has come in', async () => {
    await signIn('9800000001');
    const make = async () => {
      await tap('I am expecting someone');
      await tap('Guest');
      await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nilima');
      await tap('Make a gate code');
      await later();
      await tap('Cancel this code');
      await later();
    };
    await make();
    state.down = true;
    await tap('Yes, cancel it');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, cancel it');
    expect(screen.getByText('The code for Nilima is cancelled.')).toBeTruthy();
    expect(screen).toHavePathname('/home');
    expect(sentTo('cancel_guest_code')).toHaveLength(2);

    state.tables.guest_codes = [];
    await make();
    state.tables.guest_codes[0].used_at = 'now';
    await tap('Yes, cancel it');
    expect(screen.getByText('The code for Nilima was already used or cancelled.')).toBeTruthy();
    expect(screen).toHavePathname('/home');
  });

  test('WhatsApp opens with the message written, or else the phone’s own ways to send', async () => {
    const opened = jest.spyOn(Linking, 'openURL').mockClear().mockResolvedValue(undefined);
    const shared = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const words = () => decodeURIComponent(opened.mock.lastCall![0]);
    await signIn('9800000001');
    await tap(/^Pay ₹/);
    await tap('Ask my family to pay');
    expect(words()).toMatch(/^whatsapp:\/\/send\?text=Can you please pay my maintenance\?\n.*, B-402\n₹[\d,]+ by \d+ \w+\n/);
    expect(words()).toContain('Please write B-402 in the payment note');
    expect(words()).not.toContain('phone=');
    await act(async () => router.dismissTo('/home'));
    await tap('I am expecting someone');
    await tap('Guest');
    await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nilima & Co');
    await tap('Make a gate code');
    await tap('Send it on WhatsApp');
    expect(words()).toMatch(/text=Nilima & Co, your gate code for B-402, .* is 482 913\.\nTell it to the guard/);
    expect(opened.mock.lastCall![0]).toContain('Nilima%20%26%20Co');

    opened.mockRejectedValueOnce(new Error('No WhatsApp here'));
    await tap('Send it on WhatsApp');
    expect(shared).toHaveBeenCalledWith({ message: expect.stringContaining('482 913') });
    opened.mockRejectedValueOnce(new Error('No WhatsApp here'));
    shared.mockRejectedValueOnce(new Error('Nothing at all'));
    await tap('Send it on WhatsApp');
    expect(screen.getByText('WhatsApp could not be opened.')).toBeTruthy();
  });

  test('calling the guard or the secretary rings their number', async () => {
    const dialled = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await signIn('9800000001');
    await tap('Call the guard');
    expect(dialled).toHaveBeenLastCalledWith('tel:+919800000003'); // Gate 1.
    await tap('Call Mr Das');
    expect(dialled).toHaveBeenLastCalledWith('tel:+919800000009');
    dialled.mockRejectedValueOnce(new Error('This phone cannot dial'));
    await tap('Call the guard');
    expect(screen.getByText('Please dial 98000\u00a000003 on your phone.')).toBeTruthy();
  });

  test('an owner who lives elsewhere is not asked about visitors', async () => {
    state.tables.residences[0].lives_here = false;
    await signIn('9800000001');
    arrive();
    await pass(5500);
    expect(screen.queryByText('Someone is at the gate')).toBeNull();
    expect(screen.queryByText('I am expecting someone')).toBeNull();
  });
});

describe('notices and broken things', () => {
  const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
  const made = (name: string) => state.calls.filter(([n]) => n === name);
  const now = () => new Date().toISOString();
  const picker = jest.requireMock('@/photo') as { chosen: unknown };
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]).buffer;
  const asCommittee = () => {
    state.tables.committee_members = [{ id: 'm1', person_id: 'x1' }];
    state.tables.society_settings = [{ monthly_amount: 400000 }];
    state.tables.flats = [{ id: 'f1', name: 'B-402', block: 'B', number: 402 }, { id: 'f2', name: 'B-503', block: 'B', number: 503 }];
    state.dues = [{ flat_id: 'f1', billed: 400000, owed: 0 }];
    state.tables.people.push({ id: 'x2', name: 'Meera', society_id: 's1' });
  };
  const paid = () => void (state.payment = 'found');
  const broken = (more = {}) => ({ id: 'b1', reported_by: 'x2', kind: 'Lights', place: 'shared', words: 'Third floor stairs', photo: null, seen: true, flats: { name: 'B-503' }, problem_steps: [{ id: 1, state: 'new', by_person: 'x2', at: now(), undone_at: null }], ...more });

  test('a notice reaches the home, and is read once it is opened', async () => {
    paid();
    state.tables.notices = [{ id: 'n1', words: 'No water on 28 December.', written_by: 'x1', written_at: now(), taken_down_at: null }];
    await signIn('9800000001');
    expect(screen.getByText('A new notice')).toBeTruthy();
    await tap('Read it');
    await later();
    expect(screen.getByText('No water on 28 December.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write a notice' })).toBeNull();
    expect(made('read_notices')).toHaveLength(1);
    await tap('Go back');
    expect(screen.queryByText('A new notice')).toBeNull();
  });

  test('when a notice can’t be marked as read, it is not asked for over and over', async () => {
    state.tables.notices = [{ id: 'n1', words: 'No water.', written_by: 'x1', written_at: now(), taken_down_at: null }];
    state.refuse.read_notices = 'broken';
    await signIn('9800000001');
    await tap(/^Notices/);
    await later();
    expect(made('read_notices')).toHaveLength(1);
  });

  test('a notice whose answer was lost goes out once, and can be taken down', async () => {
    asCommittee();
    await signIn('9800000001');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    await tap('Committee work');
    await tap('Notices');
    await tap('Write a notice');
    await fireEvent.changeText(screen.getByLabelText('Your notice'), 'Lift off at 5 ');
    await tap('Next');
    await later();
    state.lost = 'send_notice';
    await tap('Send to every flat');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Send to every flat');
    expect(screen.getByText('Your notice has gone out')).toBeTruthy();
    expect(made('send_notice')).toEqual([['send_notice', { p_words: 'Lift off at 5' }]]);
    expect(sentTo('alert')).toEqual([{ notice: state.tables.notices.at(-1)!.id }]);
    await later();
    await tap('Done');
    await tap('Take it down');
    await later();
    state.down = true;
    await tap('Yes, take it down');
    expect(screen.getByText('Lift off at 5')).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, take it down');
    expect(screen.getByText('There are no notices.')).toBeTruthy();
  });

  const reportWithPhoto = async () => {
    await signIn('9800000001');
    await tap('Something is broken');
    await tap('Water');
    await tap(/^My flat/);
    await tap('Use a photo I have');
    await later();
  };

  test('a report goes with its photo, once, even when the answer is lost', async () => {
    const read = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ arrayBuffer: async () => jpeg } as Response);
    picker.chosen = { uri: 'file:///tap.jpg' };
    await reportWithPhoto();
    state.lost = 'report_problem';
    await tap('Tell the committee');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Tell the committee');
    expect(screen.getByText('We have told the committee')).toBeTruthy();
    expect(state.uploads).toEqual([[expect.stringMatching(/^s1\/f1\/[0-9a-f-]{36}\.jpeg$/), { contentType: 'image/jpeg' }]]);
    expect(made('report_problem')).toEqual([['report_problem', { p_flat: 'f1', p_kind: 'Water', p_place: 'flat', p_words: '', p_photo: state.uploads[0][0] }]]);
    await later();
    await tap('Done');
    await tap(/^Something is broken/);
    await tap(/^Trouble with water/);
    expect(screen.getByLabelText('Photo of what is broken').props.source.uri).toBe(`https://photos/${state.uploads[0][0]}`);
    read.mockRestore();
  });

  test('a photo that can’t be sent is said so, and nothing is reported', async () => {
    const read = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer } as Response);
    picker.chosen = { uri: 'file:///odd.heic' };
    await reportWithPhoto();
    await tap('Tell the committee');
    expect(screen.getByText(/This photo can’t be sent/)).toBeTruthy();
    expect(made('report_problem')).toHaveLength(0);
    await tap('Take the photo away');
    await later();
    await tap('Tell the committee');
    expect(screen.getByText('We have told the committee')).toBeTruthy();
    read.mockRestore();
  });

  test('the committee answers a report, takes it back, and is told when someone was first', async () => {
    asCommittee();
    state.tables.problems = [broken()];
    await signIn('9800000001');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    await tap(/^Broken things/);
    await tap(/B-503, Meera/);
    await tap('Someone is coming to fix it');
    expect(screen.getByText('You said someone is coming.')).toBeTruthy();
    await later();
    await tap('Undo');
    expect(screen.queryByText('You said someone is coming.')).toBeNull();
    expect(button('Someone is coming to fix it')).toBeTruthy();
    await later();
    state.refuse.answer_problem = 'already_answered';
    await tap('It is fixed');
    expect(screen.getByText('Someone else has already answered this one.')).toBeTruthy();
  });

  test('an answer reaches the flat’s home and is news until it is opened', async () => {
    paid();
    state.tables.problems = [broken({ reported_by: 'x1', flats: { name: 'B-402' }, seen: false, problem_steps: [{ id: 2, state: 'coming', by_person: 'x2', at: now(), undone_at: null }, { id: 1, state: 'new', by_person: 'x1', at: now(), undone_at: null }] })];
    await signIn('9800000001');
    expect(screen.getByText('Someone is coming to fix it')).toBeTruthy();
    await tap('See it');
    await later();
    expect(made('see_problem')).toEqual([['see_problem', { p_problem: 'b1' }]]);
    await tap('Go back');
    expect(screen.queryByText('Someone is coming to fix it')).toBeNull();
    await pass(61_000);
    expect(screen.getByText('Being fixed')).toBeTruthy();
  });

  test('the kind of picture is read from the photo itself', () => {
    expect(pictureType(new Uint8Array(jpeg))).toBe('jpeg');
    expect(pictureType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('png');
    expect(pictureType(new TextEncoder().encode('RIFF....WEBP'))).toBe('webp');
    expect(pictureType(new Uint8Array([]))).toBeNull();
  });
});

describe('safety and the hall', () => {
  const made = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);
  const day = (n: number) => {
    const d = new Date(Date.now() + n * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const go = (path: string) => act(async () => router.push(path as never));
  const asCommittee = () => {
    state.tables.committee_members = [{ id: 'm1', person_id: 'x1' }];
    state.tables.people.push({ id: 'x2', name: 'Meera', society_id: 's1' });
    state.dues = [{ flat_id: 'f1', billed: 400000, owed: 0 }];
    state.tables.flats = [{ id: 'f1', name: 'B-402', block: 'B', number: 402 }];
  };
  const hallOn = () => Object.assign(state.tables.society_settings[0], { hall_on: true, hall_charge: 100000 });
  const booking = (more = {}) => ({ id: 'h9', flat_id: 'f2', asked_by: 'x2', asked_at: new Date().toISOString(), day: day(3), part: 'evening', reason: 'Birthday', charge: 100000, state: 'asked', answered_by: null, flats: { name: 'B-503' }, ...more });

  test('a resident sees safety dates but can’t change them', async () => {
    state.tables.safety_items = [{ id: 'i1', kind: 'Lift', place: 'Block B', due_on: '2027-03-01', renewed_by: null, renewed_on: null }];
    await signIn('9800000001');
    await tap('Safety');
    expect(screen.getByText('Block B')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a safety check' })).toBeNull();
  });

  test('the committee adds a safety check once, renews it and takes it off', async () => {
    asCommittee();
    await signIn('9800000001');
    await go('/safety-date?kind=Lift&place=Block%20B');
    await type('01032027');
    state.lost = 'add_safety_item';
    await tap('Save the date');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Save the date');
    expect(made('add_safety_item')).toEqual([{ p_kind: 'Lift', p_place: 'Block B', p_due_on: '2027-03-01' }]);
    expect(screen).toHavePathname('/safety');
    await tap(/^Lift, Block B/);
    await tap('It is done. Write the new date');
    await type('01032050');
    await later();
    await tap('Save the date');
    expect(screen.getByText('Due by 1 March 2050')).toBeTruthy();
    await tap(/^Lift, Block B/);
    await later();
    await tap('Take off the list');
    await later();
    await tap('Yes, take it off');
    expect(screen.getByText('None have been added yet.')).toBeTruthy();
  });

  test('the committee says that a part of fire safety is not needed, and it is read back', async () => {
    asCommittee();
    await signIn('9800000001');
    await go('/fire');
    expect(screen.getByText('Nothing has been written down yet')).toBeTruthy();
    await tap(/^Fire drill/);
    state.down = true;
    await tap('This building does not need it');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('This building does not need it');
    expect(made('set_fire_needed').at(-1)).toEqual({ p_kind: 'Fire drill', p_needed: false });
    expect(screen.getByText(/^Everyone sees/)).toBeTruthy();
    await tap('Go back');
    expect(screen.getByText('The committee says it is not needed here')).toBeTruthy();
  });

  test('the committee turns the hall on and sets the charge in paise', async () => {
    asCommittee();
    await signIn('9800000001');
    await go('/settings-hall');
    state.down = true;
    await tap('Turn it on');
    expect(screen.getByText('Off')).toBeTruthy();
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Turn it on');
    await tap('Change the charge');
    await type('1500');
    await tap('Use this amount');
    expect(screen.getByText('One booking costs ₹1,500.')).toBeTruthy();
    expect(made('set_hall').at(-1)).toEqual({ p_on: true, p_charge: 150000 });
  });

  test('asking for the hall: a lost answer is not “taken”, and it can be cancelled', async () => {
    hallOn();
    await signIn('9800000001');
    await go(`/hall-ask?date=${day(2)}&part=morning&reason=Birthday`);
    state.lost = 'ask_for_hall';
    await tap('Send the request');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Send the request');
    expect(screen.getByText('Your request is sent')).toBeTruthy();
    expect(state.tables.hall_bookings).toHaveLength(1);
    await later();
    await tap('Done');
    await tap(/^Community hall/);
    await tap(/Waiting for an answer/);
    await later();
    await tap('Cancel it');
    await later();
    await tap('Yes, cancel it');
    expect(screen.getByText('Cancelled')).toBeTruthy();
  });

  test('a time another flat took is shown without who, and someone who was first wins', async () => {
    hallOn();
    state.taken = [{ day: day(3), part: 'evening', state: 'booked' }];
    await signIn('9800000001');
    await tap(/^Community hall/);
    expect(screen.getByText('Booked')).toBeTruthy();
    expect(screen.queryByText(/B-503/)).toBeNull();
    await go(`/hall-ask?date=${day(4)}&part=morning&reason=Birthday`);
    state.taken.push({ day: day(4), part: 'morning', state: 'asked' });
    await tap('Send the request');
    expect(screen.getByText('Another flat asked for this time first. Please choose another.')).toBeTruthy();
    expect(screen).toHavePathname('/hall');
  });

  test('the committee answers another flat’s request', async () => {
    asCommittee();
    hallOn();
    state.tables.hall_bookings = [booking()];
    await signIn('9800000001');
    await go('/hall-request?id=h9');
    expect(screen.getByText(/B-503, Meera/)).toBeTruthy();
    await tap('Yes, book it');
    expect(screen.getByText('Booked')).toBeTruthy();
    expect(made('answer_hall')).toEqual([{ p_booking: 'h9', p_yes: true }]);
  });

  test('a second flat of the same member is refused by the server, and said so', async () => {
    asCommittee();
    hallOn();
    state.tables.hall_bookings = [booking()];
    state.refuse.answer_hall = 'own_flat';
    await signIn('9800000001');
    await go('/hall-request?id=h9');
    await tap('Yes, book it');
    expect(screen.getByText('Someone from another flat on the committee will answer.')).toBeTruthy();
  });
});

describe('expenses', () => {
  const made = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);
  const go = (path: string) => act(async () => router.push(path as never));
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const spent = (more = {}) => ({ id: 'e1', kind: 'Water tankers', words: '', amount: 500000, paid_on: today(), bill_photo: 's1/tanker.jpeg', added_by: 'x1', added_at: new Date().toISOString(), cancelled_by: null, cancelled_at: null, cancel_reason: null, ...more });

  test('someone the server gives no accounts to never sees them', async () => {
    await signIn('9800000001');
    expect(screen.queryByText('Society accounts')).toBeNull();
    for (const path of ['/accounts', '/expense?id=e1', `/expense-report?month=${today().slice(0, 7)}`]) {
      await go(path);
      expect(screen).toHavePathname('/home');
    }
  });

  test('an owner sees the month, its private bill and the report, but can’t change anything', async () => {
    state.accounts = true;
    state.returnedIn = today().slice(0, 7);
    state.tables.expenses = [spent()];
    await signIn('9800000001');
    await tap('Society accounts');
    expect(screen.getByText('₹5,700')).toBeTruthy(); // With credit paid back, and not whose it was.
    expect(screen.getByText('Credit paid back')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add an expense' })).toBeNull();
    await tap(/^Water tankers/);
    expect(screen.getByLabelText('Photo of the bill').props.source.uri).toBe('https://photos/s1/tanker.jpeg');
    expect(screen.queryByRole('button', { name: /Cancel it/ })).toBeNull();
    await go(`/expense-report?month=${today().slice(0, 7)}`);
    expect(button('Send or print the report')).toBeTruthy();
  });

  test('the committee adds one with its bill once, though the answer was lost, and cancels it', async () => {
    const read = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ arrayBuffer: async () => new Uint8Array([0xff, 0xd8, 0xff]).buffer } as Response);
    (jest.requireMock('@/photo') as { chosen: unknown }).chosen = { uri: 'file:///bill.jpg' };
    state.accounts = true;
    state.tables.committee_members = [{ id: 'm1', person_id: 'x1' }];
    await signIn('9800000001');
    await go(`/expense-bill?amount=2000&kind=Plumbing&paidOn=${today()}`);
    await tap('Use a photo I have');
    await later();
    state.lost = 'add_expense';
    await tap('Save the expense');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Save the expense');
    expect(screen.getByText('₹2,000 is saved')).toBeTruthy();
    expect(state.uploads).toEqual([[expect.stringMatching(/^s1\/[0-9a-f-]{36}\.jpeg$/), { contentType: 'image/jpeg' }]]);
    expect(made('add_expense')).toEqual([{ p_kind: 'Plumbing', p_words: '', p_amount: 200000, p_paid_on: today(), p_photo: state.uploads[0][0] }]);
    await go('/expense?id=e1');
    await tap('That was a mistake. Cancel it');
    await later();
    await tap('It was added twice');
    expect(screen.getByText(/^Cancelled\. It was added twice\./)).toBeTruthy();
    read.mockRestore();
  });

  test('the committee lets tenants see the accounts', async () => {
    state.tables.committee_members = [{ id: 'm1', person_id: 'x1' }];
    await signIn('9800000001');
    await go('/settings-tenants');
    await tap('Turn it on');
    expect(screen.getByText('On')).toBeTruthy();
    expect(made('set_tenants_see_accounts')).toEqual([{ p_on: true }]);
  });
});

describe('monthly statements', () => {
  const made = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);
  const go = (path: string) => act(async () => router.push(path as never));
  const ahead = (months: number) => {
    const d = new Date();
    const first = new Date(d.getFullYear(), d.getMonth() + months, 1);
    return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
  };
  const last = ahead(-1);
  const asCommittee = async () => {
    state.accounts = true;
    state.tables.committee_members = [{ id: 'm1', person_id: 'x1' }];
    await signIn('9800000001');
  };
  const began = () => (state.tables.society_setup = [{ opening_month: `${last}-01`, opening_balance: 10000000, opening_by: 'x1' }]);
  const published = (by: string, closing: number) => ({ month: `${last}-01`, opening: 10000000, received: 500000, other: 0, other_words: '', correction: 0, spent: 200000, kinds: [{ kind: 'Plumbing', amount: 200000 }], closing, published_by: by, published_at: new Date().toISOString() });

  test('the balance is written, and the month waits until it is over', async () => {
    state.month = `${ahead(0)}-01`;
    await asCommittee();
    await go('/statements');
    await tap('Write the bank balance');
    for (const digit of '100000') await tap(digit);
    state.lost = 'write_opening';
    await tap('Save');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Save');
    expect(screen).toHavePathname('/statements');
    expect(screen.getByText('₹1,00,000')).toBeTruthy();
    expect(screen.getByText(/^You can make the statement for/)).toBeTruthy();
    expect(made('write_opening').at(-1)).toEqual({ p_amount: 10000000 });
    await go(`/statement-check?month=${ahead(0)}`);
    expect(screen).toHavePathname('/statements');
  });

  test('figures that changed are compared again, and a lost answer never publishes twice', async () => {
    began();
    await asCommittee();
    await go(`/statement-check?month=${last}&other=400&words=Bank%20interest`);
    expect(screen.getByText(/^Does your bank show ₹1,03,400/)).toBeTruthy();
    state.spent = 300000; // Someone added an expense meanwhile.
    await tap('Yes, publish it');
    expect(screen.getByText(/^The figures have changed/)).toBeTruthy();
    expect(screen.getByText(/^Does your bank show ₹1,02,400/)).toBeTruthy();
    expect(state.tables.statements).toEqual([]);
    await later();
    state.lost = 'publish_statement';
    await tap('Yes, publish it');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Yes, publish it');
    expect(screen.getByText(/^The statement for .* is published$/)).toBeTruthy();
    expect(state.tables.statements).toHaveLength(1);
    expect(made('publish_statement').at(-1)).toEqual({ p_month: `${last}-01`, p_other: 40000, p_other_words: 'Bank interest', p_closing: 10240000 });
    await later();
    await tap('Done');
    expect(screen.queryByRole('button', { name: 'Correct this balance' })).toBeNull();
  });

  test('when another member published first, that is said', async () => {
    began();
    await asCommittee();
    await go(`/statement-check?month=${last}`);
    state.tables.statements = [published('x2', 10300000)];
    await tap('Yes, publish it');
    expect(screen.getByText('Someone else has already published this statement.')).toBeTruthy();
    expect(screen).toHavePathname('/statements');
    expect(state.tables.statements).toHaveLength(1);
  });

  test('an owner reads what is published and can’t make one', async () => {
    state.accounts = true;
    state.tables.people.push({ id: 'x2', name: 'Anita', society_id: 's1' });
    state.tables.statements = [published('x2', 10300000)];
    await signIn('9800000001');
    await tap('Society accounts');
    await tap('Monthly statements');
    expect(made('draft_statement')).toEqual([]);
    expect(screen.queryByRole('button', { name: /Write the bank|Make the statement/ })).toBeNull();
    await go(`/statement?month=${last}`);
    expect(screen.getAllByText('₹1,03,000').length).toBeGreaterThan(0);
    expect(screen.getByText(/^Published by Anita on/)).toBeTruthy();
    for (const path of ['/statement-opening', `/statement-check?month=${last}`]) {
      await go(path);
      expect(screen).toHavePathname('/home');
    }
  });

  test('someone who can’t see the accounts can’t see the statements', async () => {
    await signIn('9800000001');
    await go('/statements');
    expect(screen).toHavePathname('/home');
  });
});

describe('people', () => {
  const made = (name: string) => state.calls.filter(([n]) => n === name).map(([, args]) => args);
  const go = (path: string) => act(async () => router.push(path as never));
  const type = async (digits: string) => {
    for (const digit of digits) await tap(digit);
  };
  beforeEach(() => {
    const { tables } = state;
    tables.flats = [['f3', 'A', 102], ['f2', 'B', 203], ['f1', 'B', 402]].map(([id, block, number]) => ({ id, block, number, name: `${block}-${number}` }));
    tables.people.push({ id: 'x2', name: 'Anita', society_id: 's1' }, { id: 'x3', name: 'Omar', society_id: 's1' });
    tables.sign_ins.push({ phone: '919800000002', person_id: 'x2', gate_id: null }, { phone: '919800000201', person_id: 'x3', gate_id: null });
    const home = (person_id: string, flat_id: string, kind: string, name: string) => ({ person_id, flat_id, kind, lives_here: true, first_day: '2026-01-01', flats: { name } });
    tables.residences.push(home('x2', 'f2', 'owner', 'B-203'), home('x3', 'f3', 'tenant', 'A-102'));
    tables.committee_members = [{ id: 'c1', person_id: 'x2' }];
  });

  test('a resident never gets the list', async () => {
    await signIn('9800000001');
    for (const path of ['/residents', '/resident?id=x3', '/resident-phone?id=x3', '/join', '/pay-backs', '/person-name']) {
      await go(path);
      expect(screen).toHavePathname('/home');
    }
  });

  test('someone is added once, though the answer was lost, and only real people are listed', async () => {
    await signIn('9800000002');
    await go('/residents');
    expect(screen.getByText('Omar, A-102')).toBeTruthy();
    expect(screen.queryByText(/Kabir|Mr Das/)).toBeNull(); // From the made-up society.
    await tap('Add a person');
    await fireEvent.changeText(screen.getByLabelText('Their name'), 'Nila');
    await tap('Next');
    await tap('Committee');
    await tap('Block A');
    await type('103');
    await tap('Next');
    expect(screen.getByText('Block A has no such flat.')).toBeTruthy();
    await tap('Clear');
    await type('102');
    await tap('Next');
    expect(screen.getByText(/^Living in A-102 now: Omar/)).toBeTruthy();
    await later();
    await tap('Owner');
    await type('1234567890');
    await tap('Add');
    expect(screen.getByText('This number is not right.')).toBeTruthy();
    await tap('Clear');
    await type('9800000003'); // The gate's. Only the server knows.
    await tap('Add');
    expect(screen.getByText('This number is already on the list.')).toBeTruthy();
    await tap('Clear');
    await type('9811111111');
    await later();
    state.lost = 'add_person';
    await tap('Add');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Add');
    expect(screen.getByText('Nila is not added yet')).toBeTruthy();
    expect(state.tables.list_asks).toHaveLength(1);
    expect(made('add_person').at(-1)).toEqual({ p_name: 'Nila', p_phone: '9811111111', p_flat: 'f3', p_kind: 'owner', p_lives_here: true, p_committee: true });
    await later();
    await tap('Done');
    await tap(/^Nila, A-102/);
    await tap('Take this request back'); // By whoever asked, who can't say yes.
    expect(screen).toHavePathname('/residents');
    expect(screen.queryByText('Nila, A-102')).toBeNull();
  });

  test('moving out says what must be paid back, and that is written down', async () => {
    await signIn('9800000002');
    await go('/resident?id=x3');
    await tap('They have moved out');
    expect(screen.getByText(/^If they paid too much/)).toBeTruthy();
    await later();
    state.lost = 'end_person';
    await tap('Yes, they have moved out');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Yes, they have moved out');
    expect(screen.getByText('Omar has moved out')).toBeTruthy();
    await later();
    await tap('See what to pay back');
    await tap(/^Omar, A-102/);
    expect(screen.getByText(/98000 00201/)).toBeTruthy();
    await tap('I have paid it back');
    await later();
    await tap('Today');
    expect(screen.getByText('₹500 is paid back to Omar')).toBeTruthy();
    expect(screen.getByText(/Written by Anita/)).toBeTruthy();
    await later();
    await tap('That is wrong. It is not paid yet');
    expect(screen.getByText('Pay ₹500 back to Omar')).toBeTruthy();
  });

  test('a new number is saved, and a member’s own ends this sign-in', async () => {
    await signIn('9800000002');
    await go('/resident-phone?id=x3');
    await type('9811111111');
    await tap('Next');
    state.refuse.change_phone = 'on_committee';
    await tap('Yes, change it');
    expect(screen.getByText(/can’t be changed now/)).toBeTruthy();
    state.refuse = {};
    await later();
    state.lost = 'change_phone';
    await tap('Yes, change it');
    await later();
    await tap('Yes, change it');
    expect(screen.getByText('Omar keeps the old number for now')).toBeTruthy();
    expect(state.tables.list_asks).toHaveLength(1);
    expect(state.tables.sign_ins.some((s) => s.phone === '919800000201')).toBe(true);
    await go('/resident-phone?id=x2');
    await type('9811111112');
    await tap('Next');
    await later();
    await tap('Yes, change it');
    expect(screen.getByText('Your number is changed')).toBeTruthy();
    await later();
    await tap('Sign in again');
    expect(screen).toHavePathname('/');
  });

  test('the second yes for a new number counts once, though the answer was lost', async () => {
    state.tables.committee_members.push({ id: 'c2', person_id: 'x1' });
    const ask = (id: string, more: object) => ({ id, person_id: null, gate_id: null, name: null, kind: null, committee: false, flats: null, asked_by: 'x1', asked_at: '2026-12-26T06:00:00+00:00', state: 'waiting', ...more });
    state.tables.list_asks = [ask('l1', { what: 'phone', person_id: 'x3', phone: '9811111111' }), ask('l2', { what: 'home', name: 'Nila', phone: '9811111112', kind: 'tenant', flats: { name: 'A-102' } })];
    await signIn('9800000002');
    await go('/second-yes');
    expect(screen.getByText('Should Omar have a new number?')).toBeTruthy();
    expect(screen.getByText(/^New number: 98111.11111 Old number: 98000.00201$/)).toBeTruthy();
    state.lost = 'answer_list';
    await tap('Yes, change it');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Yes, change it');
    expect(screen.getByText('Omar has a new number')).toBeTruthy();
    await later();
    await tap('Next');
    await later();
    expect(screen.getByText('Should Nila be added to A-102?')).toBeTruthy();
    expect(screen.getByText(/^Living in A-102 now: Omar/)).toBeTruthy();
    state.refuse.answer_list = 'phone_taken';
    await tap('Yes, add them');
    expect(screen.getByText('This number is already on the list.')).toBeTruthy();
    state.refuse = {};
    await later();
    await tap('No, do not add them');
    expect(screen.getByText('Nila is not added')).toBeTruthy();
  });

  test('a lost phone is signed out: one’s own, someone else’s and the gate’s', async () => {
    state.tables.gates = [{ id: 'g1', number: 1 }];
    await signIn('9800000001');
    await go('/me');
    await tap('I lost a phone');
    state.down = true;
    await tap('Yes, sign out');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, sign out');
    expect(made('sign_out_phones').at(-1)).toEqual({});
    await go('/lost-phone?id=x3'); // Not for a resident.
    expect(screen).toHavePathname('/me');
    await tap('Sign out');

    await signIn('9800000002');
    await go('/resident?id=x3');
    await tap('Their phone is lost');
    await later();
    await tap('Yes, sign out');
    expect(made('sign_out_phones').at(-1)).toEqual({ p_person: 'x3' });
    await go('/guards');
    await tap('Phone at Gate 1');
    await tap('This phone is lost');
    await later();
    await tap('Yes, sign out');
    expect(made('sign_out_gate')).toEqual([{ p_gate: 'g1' }]);
    await later();
    await tap('Change phone number');
    await type('9811111113');
    await tap('Next');
    await later();
    await tap('Yes, change it');
    expect(screen.getByText('Gate 1 keeps the old number for now')).toBeTruthy();
    expect(state.tables.list_asks[0]).toMatchObject({ what: 'gate', gate_id: 'g1', phone: '9811111113' });
  });

  test('a home is told who was added to it lately', async () => {
    const added = (person_id: string, first_day: string) => ({ person_id, flat_id: 'f1', kind: 'family', lives_here: true, first_day, flats: { name: 'B-402' } });
    const days = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    state.tables.residences.push(added('x3', days(2)));
    await signIn('9800000001');
    expect(screen.getByText('New in your home: Omar')).toBeTruthy();
    state.tables.residences.at(-1)!.first_day = days(12);
    await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
    expect(screen.queryByText(/^New in your home/)).toBeNull();
  });

  test('asking for someone to join, and taking it back', async () => {
    state.tables.committee_members.push({ id: 'c2', person_id: 'x1' });
    await signIn('9800000002');
    await go('/resident?id=x3');
    await tap('Put on the committee');
    await later();
    state.down = true;
    await tap('Yes, ask the committee');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, ask the committee');
    expect(screen.getByText(/^Omar joins the committee when another member/)).toBeTruthy();
    await later();
    await tap('Take this request back');
    expect(button('Put on the committee')).toBeTruthy();
    await go('/resident?id=x1'); // One of only two.
    expect(screen.getByText(/^Two committee members from different flats must always stay/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Take off the committee' })).toBeNull();
    state.tables.committee_members.push({ id: 'c3', person_id: 'x3' });
    await go('/me');
    await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
    await go('/resident?id=x1');
    await later();
    await tap('Take off the committee');
    await later();
    await tap('Yes, take them off');
    expect(state.tables.committee_members.some((m) => m.person_id === 'x1')).toBe(false);
  });

  test('the second yes counts once, though the answer was lost', async () => {
    state.tables.committee_members.push({ id: 'c2', person_id: 'x1' });
    const ask = (id: string, person_id: string) => ({ id, person_id, asked_by: 'x1', asked_at: '2026-12-26T06:00:00+00:00', state: 'waiting' });
    state.tables.committee_asks = [ask('a1', 'x3')];
    await signIn('9800000002');
    await go('/join');
    expect(screen.getByText('Should Omar join the committee?')).toBeTruthy();
    state.lost = 'answer_committee';
    await tap('Yes, they should join');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Yes, they should join');
    expect(screen.getByText('Omar is on the committee')).toBeTruthy();
    expect(state.tables.committee_members.filter((m) => m.person_id === 'x3')).toHaveLength(1);
  });

  test('moving out: the home says so once, and the committee confirms it and sees where to pay', async () => {
    await signIn('9800000001');
    await go('/moving-who');
    await tap('Everyone at home');
    await tap('Today');
    await fireEvent.changeText(screen.getByLabelText('Your UPI ID'), 'sarah@okbank');
    await tap('Next');
    await later();
    state.down = true;
    await tap('Tell the committee');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    state.lost = 'ask_to_move'; // It arrives, but the answer does not.
    await later();
    await tap('Tell the committee');
    await later();
    if (screen.queryByRole('button', { name: 'Tell the committee' })) await tap('Tell the committee');
    expect(screen).toHavePathname('/moving');
    expect(state.tables.move_outs).toHaveLength(1);
    expect(made('ask_to_move').at(-1)).toMatchObject({ p_flat: 'f1', p_whole_home: true, p_pay_to: 'sarah@okbank' });
    expect(screen.getByText('Money the society owes you goes to sarah@okbank.')).toBeTruthy();
    await go('/me');
    await tap('Sign out');

    await signIn('9800000002');
    await go('/move-outs');
    await tap(/^Everyone in B-402/);
    expect(screen.getByText(/^Sarah Last day/)).toBeTruthy();
    state.down = true;
    await tap('Yes, they have moved out');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await later();
    await tap('Yes, they have moved out');
    expect(screen.getByText('Everyone has moved out of B-402')).toBeTruthy();
    expect(screen.getByText(/^₹500 must be paid back/)).toBeTruthy();
    await later();
    await tap('See what to pay back');
    await tap(/^Sarah, B-402/);
    expect(screen.getByText('Sarah wrote this UPI ID: sarah@okbank')).toBeTruthy();
  });

  test('moving out: a request that was taken back meanwhile is not confirmed', async () => {
    state.tables.move_outs = [{ id: 'v0', person_id: 'x1', whole_home: false, last_day: '2026-01-01', pay_to: null, asked_at: '2025-12-30T05:00:00+00:00', cancelled_at: null, closed_at: null, flats: { name: 'B-402' } }];
    await signIn('9800000002');
    await go('/move-out?id=v0');
    state.tables.move_outs[0].cancelled_at = new Date().toISOString();
    await tap('Yes, they have moved out');
    expect(screen).toHavePathname('/work');
    expect(state.tables.residences.some((r) => r.person_id === 'x1')).toBe(true);
  });

  test('someone with two flats is not moved out by mistake', async () => {
    state.tables.residences.push({ person_id: 'x3', flat_id: 'f1', kind: 'owner', lives_here: false, first_day: '2026-01-01', flats: { name: 'B-402' } });
    await signIn('9800000002');
    await go('/resident?id=x3');
    expect(screen.getByText(/^A-102, B-402/)).toBeTruthy();
    expect(screen.getByText(/^They have more than one flat/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'They have moved out' })).toBeNull();
  });
});

test('a long sign-in is kept in short parts, and nothing is left when it goes', async () => {
  const long = 'x'.repeat(4000);
  await saveLong('k', long);
  expect(Math.max(...[...kept.values()].map((v) => v.length))).toBeLessThanOrEqual(1800);
  expect(await loadLong('k')).toBe(long);
  await saveLong('k', 'short');
  expect(await loadLong('k')).toBe('short');
  await saveLong('k', null);
  expect(kept.size).toBe(0);
});

describe('setting up a new society', () => {
  const saved = (name: string) => state.calls.filter(([n]) => n === name).length;
  beforeEach(() => {
    const { tables } = state;
    const flat = { f1: 'A-101', f2: 'A-102', f3: 'A-103', f4: 'B-101' };
    Object.assign(tables, {
      societies: [{ name: 'Palm Court', opened_at: null }],
      society_settings: [{ monthly_amount: 400000, upi_id: null, hall_on: false, hall_charge: 0 }],
      society_setup: [{ first_person: 'x1', flats_checked: false, people_checked: false }],
      committee_members: [{ id: 'c1', person_id: 'x1' }],
      flats: Object.entries(flat).map(([id, name]) => ({ id, name, block: name[0], number: Number(name.slice(2)) })),
      people: [{ id: 'x1', name: 'Farida' }, { id: 'x2', name: 'Bimal' }, { id: 'x3', name: 'Rekha' }].map((p) => ({ ...p, society_id: 's1' })),
      sign_ins: [['919800000004', 'x1'], ['919800000102', 'x2'], ['919800000103', 'x3']].map(([phone, person_id]) => ({ phone, person_id, gate_id: null })),
      residences: (['f1', 'f2', 'f3'] as const).map((f, i) => ({ person_id: `x${i + 1}`, flat_id: f, kind: 'owner', lives_here: true, first_day: '2026-12-01', flats: { name: flat[f] } })),
      earlier_dues: (['f3', 'f4'] as const).map((f) => ({ flat_id: f, amount: 500000, checked_by: null, flats: { name: flat[f] } })),
      guards: [],
      bills: [],
      payments: [],
      reminders: [],
    });
  });

  test('three checks, a second member, and the first bills', async () => {
    await signIn('9800000004');
    expect(screen).toHavePathname('/setup');
    expect(screen.getByText('Welcome, Farida')).toBeTruthy();
    for (const closed of ['/home', '/committee', '/bills', '/work', '/upi-check']) {
      await act(async () => router.push(closed as '/home'));
      expect(screen).toHavePathname('/setup');
    }
    await fireEvent.press(screen.getByText('Flats'));
    expect(screen.getByText('4 flats in all')).toBeTruthy();
    expect(screen.getByText('A-101 to A-103')).toBeTruthy();
    state.down = true;
    await tap('Yes, these are right');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    state.down = false;
    await tap('Yes, these are right');
    await fireEvent.press(screen.getByText('Where residents pay'));
    await fireEvent.changeText(screen.getByLabelText('UPI ID'), 'palm@madeup');
    await tap('Use this UPI ID');
    expect(screen.getByText('palm@madeup')).toBeTruthy();

    await fireEvent.press(screen.getByText('Committee and guards'));
    await fireEvent.press(screen.getByText('Bimal, A-102'));
    await tap('Take off the list');
    expect(screen.getByText('Bimal is off the list.')).toBeTruthy();
    await tap('Undo');
    expect(screen.getByText('Bimal, A-102')).toBeTruthy();
    await later();
    await fireEvent.press(screen.getByText('Bimal, A-102'));
    await tap('Committee');
    expect(screen.getByText('Bimal: saved.')).toBeTruthy();
    // A guard whose answer was lost is not added twice, and gets the number written last.
    await tap('Add a person');
    await fireEvent.changeText(screen.getByLabelText('Their name'), 'Omar');
    await tap('Next');
    await tap('Guard');
    await type('4321');
    state.lost = 'add_guard';
    await tap('Add');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Add');
    expect(state.tables.guards).toHaveLength(1);
    expect(state.calls).toContainEqual(['reset_pin', { p_guard: 'u1', p_pin: '4321' }]);
    expect(screen.getByText('Omar: saved.')).toBeTruthy();
    await tap('These are right');
    state.lost = 'open_society';
    await tap('Open Nestly to everyone');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await tap('Open Nestly to everyone');
    expect(screen.getByText('Palm Court is ready')).toBeTruthy();
    await tap('Done');
    expect(screen).toHavePathname('/home');

    // Farida wrote the UPI ID, so someone else confirms it.
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    expect(screen.getByText('2 old dues to check')).toBeTruthy();
    await tap('Check now');
    await tap('No, change it');
    await type('4000');
    await tap('Use this amount');
    expect(screen.getByText('A-103: ₹4,000 due')).toBeTruthy();
    await tap('Undo');
    expect(state.tables.earlier_dues[0]).toMatchObject({ amount: 500000, checked_by: null });
    await later();
    state.lost = 'check_earlier_due';
    await tap('Yes, it is right');
    expect(screen.getByText(/can’t be reached/)).toBeTruthy();
    await later();
    await tap('Yes, it is right'); // It had arrived: one answer, theirs.
    expect(screen.getByText('A-103: ₹5,000 due')).toBeTruthy();
    await later();
    await tap('Yes, it is right');
    expect(screen.getByText('Old dues are checked')).toBeTruthy();
    await tap('Done');
    expect(screen.getByText('Another committee member is needed')).toBeTruthy();
    expect(screen.queryByText(/To try it here/)).toBeNull();
    await act(async () => router.push('/me'));
    await tap('Sign out');

    await signIn('9800000102');
    await tap('I agree'); // New here, so they are asked first.
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    await tap('Check now');
    expect(screen.getByText('palm@madeup')).toBeTruthy();
    await tap('Yes, it is right');
    expect(screen.getByText('Ready for the first bills')).toBeTruthy();
    await tap('Monthly bills');
    expect(screen.getByText(/^₹26,000 in all\./)).toBeTruthy(); // 4 flats at ₹4,000, and ₹10,000 from before.
    state.dues = ['f1', 'f2', 'f3', 'f4'].map((flat_id) => ({ flat_id, billed: 400000, owed: 0, credit: 0 }));
    await tap('Send 4 bills');
    expect(screen.getByText(/ bills are sent$/)).toBeTruthy();
    await later();
    await tap('Done');
    expect(screen.getByText('0 of 4 flats have paid')).toBeTruthy();
    expect(saved('send_bills')).toBe(1);
  });

  test('before it opens, nobody else gets in, and is told why', async () => {
    state.tables.sign_ins = [{ phone: '919800000103', person_id: null, gate_id: null }]; // The server shows them nothing.
    await signIn('9800000103');
    expect(screen.getByText('Nestly is not open for this number yet. Please ask your committee.')).toBeTruthy();
    expect(state.phone).toBeNull();
  });

  test('a UPI ID that someone else answered first is not answered again', async () => {
    Object.assign(state.tables.societies[0], { opened_at: '2026-12-26T06:00:00+00:00' });
    state.tables.committee_members.push({ id: 'c2', person_id: 'x2' });
    state.tables.upi_changes = [{ id: 'w1', new_id: 'palm@madeup', entered_by: 'x1', answered_by: null, state: 'waiting' }];
    await signIn('9800000102');
    await fireEvent.press(screen.getByRole('tab', { name: 'Committee' }));
    await tap('Check now');
    Object.assign(state.tables.upi_changes[0], { state: 'refused', answered_by: 'x3' });
    await tap('Yes, it is right');
    expect(screen.getByText('Someone else has already answered this one.')).toBeTruthy();
    expect(screen.getByText('The society needs a UPI ID')).toBeTruthy();
  });
});

test('who came to my home: read when it opens, with what became of each', async () => {
  const ago = (days: number, hour: number) => new Date(new Date().setHours(hour, 0, 0, 0) - days * 86_400_000).toISOString();
  const visit = (id: string, name: string, logged_at: string, answer: string | null, left_at: string | null = null) => ({ id, flat_id: 'f1', name, reason: 'Guest', logged_at, answer, left_at });
  Object.assign(state.tables, {
    visits: [visit('a', 'Priya', ago(1, 9), 'in', ago(1, 11)), visit('b', 'Dipak', ago(2, 9), null), visit('c', 'Old', ago(95, 9), 'in'), { ...visit('d', 'Stranger', ago(1, 9), 'in'), flat_id: 'f2' }],
    helper_homes: [{ id: 'h', helper_id: 'p1', flat_id: 'f1', name: 'Lakshmi', kind: 'Cook', works_here: true, ended_at: null, helpers: { phone: '9800000301' } }],
    helper_visits: [{ id: 'hv', helper_id: 'p1', came_at: ago(1, 7), left_at: null }],
  });
  await signIn('9800000001');
  state.down = true;
  await tap('Who came to my home');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await tap('Try again');
  await act(async () => {});
  expect(screen.getByText('9:00 in the morning to 11:00 in the morning')).toBeTruthy();
  expect(screen.getByText('No answer was written down.')).toBeTruthy();
  expect(screen.getByText('Lakshmi, Cook')).toBeTruthy();
  expect(screen.getByText('Daily help may have gone to other homes too.')).toBeTruthy();
  for (const hidden of [/^Old/, /^Stranger/]) expect(screen.queryByText(hidden)).toBeNull();
});

test('who came to my home: nobody yet', async () => {
  await signIn('9800000001');
  await tap('Who came to my home');
  await act(async () => {});
  expect(screen.getByText('Nobody has come yet.')).toBeTruthy();
});

test('who came to my home: not for an owner who lives elsewhere', async () => {
  state.tables.residences[0].lives_here = false;
  await signIn('9800000001');
  expect(screen.queryByText('Who came to my home')).toBeNull();
  await act(async () => router.push('/who-came'));
  expect(screen).toHavePathname('/home');
});

test('daily help: added at home and sent once, then the days and their number are shown', async () => {
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Daily help'));
  await tap('Cook');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Jonali');
  await tap('Next');
  await type('9800000302');
  state.down = true;
  await tap('Add them');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await later();
  await tap('Add them');
  expect(state.calls).toContainEqual(['add_helper', { p_flat: 'f1', p_name: 'Jonali', p_phone: '9800000302', p_kind: 'Cook' }]);
  expect(screen).toHavePathname('/helpers');
  const today = new Date().toISOString();
  state.tables.helper_visits.push({ id: 'hv', helper_id: 'p9800000302', came_at: today, left_at: null });
  await fireEvent.press(screen.getByText('Jonali'));
  await act(async () => {});
  expect(screen.getByText('When Jonali next comes, the guard asks them if they work for your home.')).toBeTruthy();
  state.tables.helper_homes[0].works_here = true;
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  expect(screen.getByText(/: came on 1 day$/)).toBeTruthy();
  const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await tap('Call Jonali');
  expect(dial).toHaveBeenCalledWith('tel:+919800000302');
  dial.mockRestore();
  await tap('They no longer come');
  await later();
  state.refuse = { end_helper: 'no_such_helper' }; // Someone else at home was first.
  await tap('Yes, take them off');
  expect(screen).toHavePathname('/home');
  expect(screen.getByText('Jonali is off your list.')).toBeTruthy();
});

test('daily help at the gate: one tap in, one tap out, and nothing changes without the server', async () => {
  const home = (helper: string, name: string, flat: string, ended_at: string | null = null) => ({ id: `${helper}${flat}`, helper_id: helper, flat_id: flat, name, kind: 'House help', works_here: true, ended_at, helpers: null, flats: { name: flat } });
  state.tables.helper_homes = [home('a', 'Lakshmi', 'B-402'), home('a', 'Lakshmi di', 'A-101'), home('b', 'Gone', 'C-204', new Date().toISOString())];
  await signIn('9800000003');
  await tap('Ramesh');
  await type('1234');
  await tap('Start my shift');
  await later();
  await tap('Daily help');
  expect(screen.getByText('House help, B-402, A-101')).toBeTruthy();
  expect(screen.queryByText('Gone')).toBeNull(); // Every flat has taken them off.
  state.down = true;
  await tap('Record that Lakshmi has come');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  expect(button('Record that Lakshmi has come')).toBeTruthy();
  state.down = false;
  await later();
  await tap('Record that Lakshmi has come');
  expect(state.calls.filter(([name]) => name === 'helper_came').at(-1)).toEqual(['helper_came', { p_entry: expect.any(String), p_helper: 'a', p_said: {} }]);
  await later();
  await tap('Undo');
  expect(state.tables.helper_visits).toEqual([]);
  await later();
  state.refuse = { helper_came: 'no_such_helper' };
  await tap('Record that Lakshmi has come');
  expect(screen.getByText('No flat has Lakshmi on its list now. Use New visitor.')).toBeTruthy();
  state.refuse = {};
  await later();
  await tap('Record that Lakshmi has come');
  await later();
  state.tables.helper_homes.forEach((h) => (h.ended_at = new Date().toISOString())); // Taken off while inside.
  await tap('Record that Lakshmi has left');
  expect(state.tables.helper_visits[0].left_at).toBeTruthy();
  expect(screen.getByText('No flat has added anyone yet. Residents do this in their own app.')).toBeTruthy();
});

test('daily help at the gate: the first time, they are asked about each flat that added them', async () => {
  const home = (flat: string, works_here: boolean | null) => ({ id: `h${flat}`, helper_id: 'a', flat_id: flat, name: 'Lakshmi', kind: 'Cook', works_here, ended_at: null, helpers: null, flats: { name: flat } });
  state.tables.helper_homes = [home('B-402', null), home('A-101', null), home('C-204', false)];
  await signIn('9800000003');
  await tap('Ramesh');
  await type('1234');
  await tap('Start my shift');
  await later();
  await tap('Daily help');
  expect(screen.getByText('Cook, B-402, A-101')).toBeTruthy();
  await tap('Record that Lakshmi has come');
  expect(screen.getByText('Ask them: do you work for B-402?')).toBeTruthy();
  await later();
  await tap('No, they do not');
  expect(screen.getByText('Ask them: do you work for A-101?')).toBeTruthy();
  expect(state.calls.some(([name]) => name === 'helper_came')).toBe(false); // Saved together.
  await later();
  state.down = true;
  await tap('Yes, they do');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  expect(screen.getByText('Ask them: do you work for A-101?')).toBeTruthy();
  state.down = false;
  await later();
  await tap('Yes, they do');
  expect(state.calls.filter(([name]) => name === 'helper_came').at(-1)![1]).toMatchObject({ p_said: { 'hB-402': false, 'hA-101': true } });
  expect(screen.getByText('Lakshmi has come in.')).toBeTruthy();
  expect(screen.getByText(/^A-101, came/)).toBeTruthy();
  await later();
  await tap('Undo');
  expect(state.calls.at(-1)).toEqual(['undo_helper_came', { p_visit: 'hv0', p_homes: ['hB-402', 'hA-101'] }]);
  await later();
  await tap('Record that Lakshmi has come');
  for (let i = 0; i < 2; i++) {
    await later();
    await tap('No, they do not');
  }
  expect(screen.getByText('Lakshmi is not daily help here. Use New visitor.')).toBeTruthy();
  expect(state.tables.helper_visits).toEqual([]);
  await later();
  await tap('Undo');
  expect(button('Record that Lakshmi has come')).toBeTruthy();
});

test('daily help: a home sees that they said no, and must wait to add them again', async () => {
  state.tables.helper_homes = [{ id: 'h1', helper_id: 'a', flat_id: 'f1', name: 'Lakshmi', kind: 'Cook', tell: false, works_here: false, ended_at: null, helpers: { phone: '9800000302' }, flats: { name: 'B-402' } }];
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Daily help'));
  expect(screen.getByText('Said they do not work for you')).toBeTruthy();
  await fireEvent.press(screen.getByText('Lakshmi'));
  await act(async () => {});
  expect(screen.getByText('Lakshmi told the guard that they do not work for your home.')).toBeTruthy();
  expect(screen.queryByText('Yes, tell us')).toBeNull();
  await tap('Take them off my list');
  await later();
  await tap('Yes, take them off');
  await later();
  await fireEvent.press(screen.getByText('Daily help'));
  await tap('Cook');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Lakshmi');
  await tap('Next');
  await type('9800000302');
  state.refuse = { add_helper: 'said_no' };
  await tap('Add them');
  expect(screen.getByText(/You can add them again after 7 days/)).toBeTruthy();
});

test('daily help: a home that asked is told, a moment later so that a wrong tap can be taken back', async () => {
  const home = (id: string, helper_id: string, name: string, tell: boolean) => ({ id, helper_id, flat_id: 'f1', name, kind: 'Cook', tell, works_here: true, ended_at: null, helpers: { phone: '9800000302' }, flats: { name: 'B-402' } });
  state.tables.helper_homes = [home('h1', 'a', 'Lakshmi', true), home('h2', 'b', 'Jonali', false)];
  const told = () => state.calls.filter(([name]) => name === 'alert').map(([, args]) => args);
  const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
  await signIn('9800000003');
  await tap('Ramesh');
  await type('1234');
  await tap('Start my shift');
  await later();
  await tap('Daily help');
  await tap('Record that Jonali has come'); // Their home did not ask.
  await wait(11_000);
  expect(told()).toEqual([]);
  await tap('Record that Lakshmi has come');
  expect(told()).toEqual([]);
  await wait(11_000);
  expect(told()).toEqual([{ helper: 'hv1' }]);
  await tap('Record that Lakshmi has left');
  await wait(11_000);
  expect(told()).toEqual([{ helper: 'hv1' }, { helper: 'hv1' }]);
});

test('daily help: messages are turned on by the home, and a tapped one opens home', async () => {
  state.tables.helper_homes = [{ id: 'h1', helper_id: 'a', flat_id: 'f1', name: 'Lakshmi', kind: 'Cook', tell: false, works_here: true, ended_at: null, helpers: { phone: '9800000302' }, flats: { name: 'B-402' } }];
  await signIn('9800000001');
  await fireEvent.press(screen.getByText('Daily help'));
  await fireEvent.press(screen.getByText('Lakshmi'));
  await act(async () => {});
  state.down = true;
  await tap('Yes, tell us');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await later();
  await tap('Yes, tell us');
  expect(state.calls).toContainEqual(['set_helper_tell', { p_home: 'h1', p_on: true }]);
  expect(button('Stop these messages')).toBeTruthy();
  await act(async () => phone.onTap('help'));
  expect(screen).toHavePathname('/home');
});

test('water: the committee writes a usual time, which is read back, and nothing is lost without internet', async () => {
  state.tables.committee_members = [{ id: 'm', person_id: 'x1' }];
  await signIn('9800000001');
  expect(screen.queryByText('Water')).toBeNull();
  await act(async () => router.push('/water-times'));
  await tap('Add a time');
  await tap('In the morning');
  await tap('6:00 in the morning');
  state.down = true;
  await tap('8:00 in the morning');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await later();
  await tap('8:00 in the morning');
  expect(state.calls).toContainEqual(['add_water_time', { p_from: '06:00', p_to: '08:00' }]);
  expect(screen).toHavePathname('/water-times');
  expect(button('Take off 6:00 in the morning to 8:00 in the morning')).toBeTruthy();
});

test('water: the gate writes it down, and says so when it could not', async () => {
  state.tables.water_times = [{ id: 'w', from_time: '06:00:00', to_time: '08:00:00' }];
  await signIn('9800000003');
  await tap('Ramesh');
  await type('1234');
  await tap('Start my shift');
  await later();
  state.down = true;
  await tap('Water has come');
  expect(screen.getByText(/check the internet/i)).toBeTruthy();
  expect(button('Water has come')).toBeTruthy();
  state.down = false;
  await later();
  await tap('Water has come');
  expect(screen.getByText(/^Water came at/)).toBeTruthy();
  await later();
  await tap('Water has stopped');
  expect(state.calls).toContainEqual(['water_stopped', { p_id: 's0', p_stopped: true }]);
  await later();
  await tap('Undo');
  expect(state.calls).toContainEqual(['water_stopped', { p_id: 's0', p_stopped: false }]);
  expect(button('Water has stopped')).toBeTruthy();
});

test('emergency: the numbers ring, also when the app opens without internet, and signing out forgets them', async () => {
  const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await signIn('9800000001');
  await tap('Emergency');
  await tap('Add a family member to call');
  await fireEvent.changeText(screen.getByLabelText('Their name'), 'Mina');
  await tap('Next');
  await type('9833333333');
  state.down = true;
  await tap('Save');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await later();
  await tap('Save');
  expect(state.calls).toContainEqual(['set_emergency_contact', { p_name: 'Mina', p_phone: '9833333333' }]);
  for (const name of ['Call the guard', 'Call Mina', 'Call 112']) await tap(name);
  expect(dial.mock.calls).toEqual([['tel:+919800000003'], ['tel:+919833333333'], ['tel:112']]);

  await screen.unmount();
  dial.mockClear();
  state.down = true;
  await open();
  expect(button('Try again')).toBeTruthy();
  for (const name of ['Call the guard', 'Call Mina', 'Call 112']) await tap(name);
  expect(dial.mock.calls).toEqual([['tel:+919800000003'], ['tel:+919833333333'], ['tel:112']]);
  dial.mockRestore();

  state.down = false;
  await tap('Try again');
  await act(async () => router.push('/me'));
  await tap('Sign out');
  expect([...kept].filter(([, value]) => value.includes('9833333333'))).toEqual([]);
});

test('emergency: without internet the calls are there although the phone reports the app in front as it opens', async () => {
  await signIn('9800000001');
  await screen.unmount();
  state.down = true;
  let front = (_: string) => {};
  const usual = AppState.addEventListener;
  AppState.addEventListener = ((_: string, listener: typeof front) => {
    front = listener;
    listener('active');
    return { remove: () => {} };
  }) as typeof usual;
  await open();
  expect(button('Try again')).toBeTruthy();
  expect(button('Call the guard')).toBeTruthy();
  state.down = false;
  await act(async () => front('active'));
  expect(screen.getByText(/Sarah/)).toBeTruthy(); // It comes back by itself.
  await screen.unmount();
  AppState.addEventListener = usual;
});

test('emergency: the calls do not wait for a sign-in that takes long to renew', async () => {
  await signIn('9800000001');
  await screen.unmount();
  let answer = () => {};
  state.waits = new Promise<void>((done) => (answer = done));
  await open();
  await pass(6500);
  expect(button('Call 112')).toBeTruthy();
  await act(async () => answer());
  expect(screen.getByText(/Sarah/)).toBeTruthy();
});

test('privacy: asked before anything opens, saved on the server, asked again when the page changes, and taken back', async () => {
  state.tables.consents = [{ person_id: 'x1', guard_id: null, version: PRIVACY_VERSION - 1, agreed_at: '2026-12-01T05:00:00+00:00', withdrawn_at: null }];
  await signIn('9800000001');
  expect(screen).toHavePathname('/consent');
  expect(screen.getByText('This page has changed')).toBeTruthy();
  state.down = true;
  await tap('I agree');
  expect(screen.getByText(/can’t be reached/)).toBeTruthy();
  state.down = false;
  await later();
  await tap('I agree');
  expect(state.calls).toContainEqual(['agree', { p_version: PRIVACY_VERSION, p_language: 'en' }]);
  expect(screen).toHavePathname('/home');

  await act(async () => router.push('/privacy'));
  await tap('I no longer agree');
  await later();
  await tap('Yes, close Nestly for me');
  expect(state.calls.some(([name]) => name === 'stop_agreeing')).toBe(true);
  expect(screen).toHavePathname('/');
});
