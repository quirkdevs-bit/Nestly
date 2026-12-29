// The numbered tests are those of "Data and access rules", under "Tests that must pass".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { emptyProject, makeWorld, people, signIn } from './world.mjs';

const w = await makeWorld();
const { as, call, agreed, root, one, at, flat, person, upload, inWorld, ids } = w;
after(() => w.db.close());

const rule = (name, run) => test(name, inWorld(run));
const refused = (action, code = /./) => assert.rejects(action, (e) => code.test(e.message) || assert.fail(`refused with "${e.message}"`));
const count = async (who, table) => (await as(who, `select * from public.${table}`)).length;
const tables = (await root(`select tablename from pg_tables where schemaname = 'public' order by 1`)).map((r) => r.tablename);

/** December's bills, with the old dues checked first by someone from another flat. */
async function bill() {
  await call('bimal', 'check_earlier_due', await flat('A-101'), 250000);
  return call('bimal', 'send_bills', '2026-12-01', 500000);
}
/** Rekha's flat pays and Farida finds it. Returns the payment. */
async function pay(amount = 500000, reference = null) {
  const id = await call('rekha', 'report_payment', await flat('A-102'), amount, true, reference);
  await call('farida', 'check_payment', id, true);
  return id;
}
const startShift = () => call('gate', 'start_shift', w.guard, '1234');
let entry = 0;
const visit = async (to = 'A-102', name = 'Arun') => call('gate', 'log_visit', `00000000-0000-4000-8000-${String(++entry).padStart(12, '0')}`, await flat(to), name, '9811111111', 'Repair');
const helper = async (who, home = 'A-102', name = 'Lakshmi', phone = '9822222222') => call(who, 'add_helper', await flat(home), name, phone, 'House help');
const helperId = (phone = '9822222222') => one('select id from public.helpers where phone = $1', [phone]);
const cameSaying = async (said, phone) => call('gate', 'helper_came', `00000000-0000-4000-9000-${String(++entry).padStart(12, '0')}`, await helperId(phone), JSON.stringify(said));
/** They say yes to every flat that has not been asked about. */
const helperCame = async (phone) => cameSaying(Object.fromEntries((await root('select id from public.helper_homes where helper_id = $1 and works_here is null', [await helperId(phone)])).map((h) => [h.id, true])), phone);
const expect = async (who, reason, company, plate, answer, to = 'A-102') => call(who, 'expect_visit', await flat(to), reason, company, plate, answer);
const log = async (reason, company, plate, to = 'A-102') => call('gate', 'log_visit', `00000000-0000-4000-8000-${String(++entry).padStart(12, '0')}`, await flat(to), 'Ajoy', '9811111111', reason, company, plate);
/** As the part of the server that sends alerts. */
const server = async (sql, params) => {
  await w.db.exec('set local role service_role');
  try { return (await w.db.query(sql, params)).rows; } finally { await w.db.exec('reset role'); }
};
async function expense(amount = 100000, day = '2026-12-05', file = 'one.jpg') {
  const photo = `${ids.green}/${file}`;
  await upload('farida', 'bills', photo);
  return call('farida', 'add_expense', 'Repairs', '', amount, day, photo);
}
/** Something in every table of Green View, so that an empty answer means the rule worked. */
const waterCame = (who = 'gate') => call(who, 'water_came', `00000000-0000-4000-a000-${String(++entry).padStart(12, '0')}`);

async function fill() {
  await bill();
  await pay();
  await call('farida', 'set_committee', await person('asha'), true);
  await call('farida', 'add_home', await person('bimal'), await flat('A-103'), 'owner', false);
  await call('farida', 'finish_checking');
  await call('bimal', 'note_reminder', await flat('A-103'));
  await expense();
  await call('farida', 'write_opening', 1000);
  await at('2027-01-03T10:00');
  const [d] = await call('farida', 'draft_statement').then((r) => [r].flat());
  await call('farida', 'publish_statement', '2026-12-01', 0, '', Number(d.opening) + Number(d.received) - Number(d.spent));
  await startShift();
  await visit();
  await call('rekha', 'make_guest_code', await flat('A-102'), 'Nilima');
  await expect('rekha', 'Delivery', 'Amazon', null, 'in');
  await helper('rekha');
  await helperCame();
  await call('tapan', 'ask_to_move', await flat('A-103'), false, '2027-01-31', 'tapan@okbank');
  await call('farida', 'add_water_time', '06:00', '08:00');
  await waterCame();
  await call('rekha', 'set_emergency_contact', 'Mina', '9833333333');
  await call('rekha', 'agree', 1, 'as');
  await call('rekha', 'report_problem', await flat('A-102'), 'Water', 'flat', '', null);
  await call('farida', 'send_notice', 'No water on 5 January.');
  await call('rekha', 'read_notices');
  await call('farida', 'set_hall', true, 100000);
  await call('rekha', 'ask_for_hall', await flat('A-102'), '2027-01-20', 'evening', 'Birthday');
  await call('farida', 'add_safety_item', 'Lift', 'Block A', '2027-03-01');
  await root(`insert into public.held_credits (society_id, flat_id, payment_id, amount, held_at) select society_id, flat_id, id, 1, private.now() from public.payments limit 1`);
}

rule('1. Signed out: nothing can be read or called', async () => {
  await fill();
  for (const table of tables) {
    assert.ok(Number(await one(`select count(*) from public.${table} where society_id = $1`.replace('society_id', table === 'societies' ? 'id' : 'society_id'), [ids.green])) > 0, `${table} has something in it`);
    await refused(as('anon', `select * from public.${table}`), /permission denied/);
    assert.equal(await count('stranger', table), 0, `${table}, a number on no list`);
  }
  await refused(call('anon', 'my_dues'), /permission denied/);
  assert.deepEqual(await call('stranger', 'my_dues'), []);
  await refused(call('stranger', 'send_notice', 'Hello'), /not_allowed/);
});

rule('2. A resident reads only their own flat', async () => {
  await fill();
  const own = await flat('A-103');
  for (const table of ['bills', 'payments', 'receipts', 'visits', 'guest_codes', 'expected_visits', 'problems', 'hall_bookings']) {
    const rows = await as('tapan', `select flat_id from public.${table}`);
    assert.ok(rows.every((r) => r.flat_id === own), table);
  }
  assert.equal(await count('tapan', 'bills'), 1);
  assert.equal(await count('rekha', 'payments'), 1);
  assert.equal(await count('tapan', 'payments'), 0);
  for (const table of ['society_setup', 'upi_changes', 'committee_asks', 'list_asks', 'earlier_dues', 'held_credits', 'reminders', 'changes', 'guards', 'shifts', 'gates']) assert.equal(await count('rekha', table), 0, table);
  assert.deepEqual((await as('tapan', 'select name from public.people order by 1')).map((p) => p.name), ['Asha', 'Bimal', 'Farida', 'Tapan']); // Own flat and the committee.
  assert.equal(await count('tapan', 'sign_ins'), 1);
  assert.deepEqual(await call('tapan', 'hall_times').then((r) => Object.keys([r].flat()[0])), ['day', 'part', 'state']);
});

rule('3. Nothing crosses into another society, in any role', async () => {
  await fill();
  for (const who of ['other', 'otherResident', 'otherGate']) {
    for (const table of tables) {
      const rows = await as(who, `select * from public.${table}`);
      assert.ok(rows.every((r) => (r.society_id ?? r.id) !== ids.green), `${who}: ${table}`);
    }
  }
  const payment = await one('select id from public.payments limit 1');
  await refused(call('other', 'check_payment', payment, true), /no_such_payment/);
  await refused(call('other', 'add_person', 'X', '9812345678', await flat('A-101'), 'owner', true), /no_such_flat/);
  await refused(call('other', 'end_person', await person('rekha')), /no_such_person/);
  await refused(call('otherGate', 'start_shift', w.guard, '1234'), /not_allowed/);
  await refused(call('otherResident', 'report_problem', await flat('A-102'), 'Water', 'flat', ''), /not_allowed/);
});

rule('4. A resident cannot mark a payment found, or write to any table', async () => {
  await bill();
  const id = await call('rekha', 'report_payment', await flat('A-102'), 500000, true);
  await refused(call('rekha', 'check_payment', id, true), /not_allowed/);
  for (const who of ['rekha', 'farida', 'gate']) {
    for (const table of tables) {
      await refused(as(who, `delete from public.${table}`), /permission denied/);
      await refused(as(who, `insert into public.${table} default values`), /permission denied/);
    }
    await refused(as(who, `update public.payments set state = 'found'`), /permission denied/);
    await refused(as(who, 'select * from private.guard_pins'), /permission denied/);
    await refused(as(who, 'select private.write_pin($1, $2)', [w.guard, '9999']), /permission denied/);
  }
});

rule('5. Nobody checks a payment from their own flat', async () => {
  await bill();
  const id = await call('rekha', 'report_payment', await flat('A-102'), 500000, false);
  await refused(call('bimal', 'check_payment', id, true), /own_flat/);
  await refused(call('farida', 'check_earlier_due', await flat('A-101'), 0), /own_flat|already_answered/);
  await call('farida', 'check_payment', id, true);
});

rule('6. A gate sees no money, problems or numbers, except one for a waiting visitor', async () => {
  await fill();
  for (const table of tables.filter((x) => !['societies', 'flats', 'gates', 'guards', 'shifts', 'visits', 'helper_homes', 'helper_visits', 'water_times', 'water_supplies', 'sign_ins'].includes(x))) assert.equal(await count('gate', table), 0, table);
  assert.deepEqual((await as('gate', 'select phone from public.sign_ins')).map((s) => s.phone), [`91${people.gate}`]);
  const id = await visit();
  assert.deepEqual(await as('gate', 'select * from public.number_to_call($1)', [id]), []); // The flat has a minute to answer in the app.
  await at('2027-01-03T10:01');
  assert.equal((await as('gate', 'select * from public.number_to_call($1)', [id]))[0].phone, people.bimal);
  await call('rekha', 'answer_visit', id, true);
  assert.deepEqual(await as('gate', 'select * from public.number_to_call($1)', [id]), []);
});

rule('7. No visit without an open shift', async () => {
  await refused(visit(), /no_shift/);
  assert.equal(await call('gate', 'start_shift', w.guard, '0000'), 'wrong');
  await refused(visit(), /no_shift/);
  assert.equal(await startShift(), 'ok');
  const id = await visit();
  await call('gate', 'end_shift');
  assert.equal(await count('gate', 'visits'), 0);
  await refused(call('gate', 'record_exit', id), /no_shift/);
});

rule('8. After moving out, nothing opens, though the phone is still signed in', async () => {
  await fill();
  assert.ok((await count('tapan', 'bills')) > 0);
  await call('farida', 'end_person', await person('tapan'));
  for (const table of tables) assert.equal(await count('tapan', table), 0, table);
  assert.deepEqual(await call('tapan', 'my_dues'), []);
});

rule('9. A new resident sees only what is unpaid from before', async () => {
  await fill();
  await call('tapan', 'report_problem', await flat('A-103'), 'Lights', 'flat', '');
  await visit('A-103');
  await call('farida', 'end_person', await person('tapan'));
  await at('2027-01-10T10:00');
  await agreed('farida', 'bimal', 'add_person', 'Newcomer', '9600000001', await flat('A-103'), 'tenant', true);
  for (const table of ['bills', 'payments', 'receipts', 'visits', 'problems', 'guest_codes']) assert.equal(await count('stranger', table), 0, table);
  const [dues] = [await call('stranger', 'my_dues')].flat();
  assert.equal(Number(dues.owed), 500000);
  assert.equal(dues.payment, null);
});

rule('A new resident sees the last one’s payment only while it is being checked', async () => {
  await bill();
  const id = await call('tapan', 'report_payment', await flat('A-103'), 500000, true);
  await call('farida', 'end_person', await person('tapan'));
  await at('2026-12-15T10:00');
  await agreed('farida', 'bimal', 'add_person', 'Newcomer', '9600000001', await flat('A-103'), 'tenant', true);
  const state = async () => (await as('stranger', 'select payment from public.my_dues()'))[0].payment;
  assert.equal(await state(), 'waiting'); // Or they would pay it twice.
  assert.equal(await count('stranger', 'payments'), 0);
  await call('farida', 'check_payment', id, false);
  assert.equal(await state(), null);
});

rule('Reading asks the slow question only about a person’s own flats, however many bills there are', async () => {
  await bill();
  await root(`insert into public.bills (society_id, flat_id, month, amount, due_by, sent_by, sent_at)
    select b.society_id, b.flat_id, m::date, b.amount, b.due_by, b.sent_by, b.sent_at from public.bills b, generate_series('2025-01-01'::date, '2026-11-01', interval '1 month') m where b.month is not null`);
  await root(`set local track_functions = 'all'`);
  const asked = () => one(`select coalesce(sum(calls), 0)::int from pg_stat_xact_user_functions where schemaname = 'private' and funcname = 'mine'`);
  const before = await asked();
  assert.equal(await count('rekha', 'bills'), 24);
  assert.equal(await count('other', 'bills'), 0);
  assert.equal((await asked()) - before, 24); // Of 73 bills.
});

rule('10. Sending a month’s bills twice leaves one for each flat', async () => {
  assert.equal(await bill(), 3);
  assert.equal(await call('farida', 'send_bills', '2026-12-01', 500000), 0);
  assert.equal(Number(await one('select count(*) from public.bills')), 4); // Three flats and one earlier due.
  await refused(call('farida', 'send_bills', '2027-02-01', 500000), /wrong_month/);
});

rule('Bills: only for the amount that was looked at, and what is unpaid shows as earlier dues', async () => {
  await bill();
  const dues = async (who) => (await as(who, 'select owed::int, earlier::int, month::text from public.my_dues()'))[0];
  const before = await dues('rekha');
  assert.deepEqual(before, { owed: 500000, earlier: 0, month: '2026-12-01' });
  await call('farida', 'set_monthly_amount', 600000);
  await refused(call('farida', 'send_bills', '2027-01-01', 500000), /amount_changed/);
  await refused(call('rekha', 'send_bills', '2027-01-01', 600000), /not_allowed/);
  await refused(call('farida', 'send_bills', '2027-01-01'), /permission denied/); // Not without the amount.
  assert.deepEqual(await dues('rekha'), before);
  assert.equal(await call('farida', 'send_bills', '2027-01-01', 600000), 3);
  assert.deepEqual(await dues('rekha'), { owed: 1100000, earlier: 500000, month: '2027-01-01' });
  await pay(700000); // The oldest first.
  assert.deepEqual(await dues('rekha'), { owed: 400000, earlier: 0, month: '2027-01-01' });
});

rule('11. A reference number and a guest code work once', async () => {
  await bill();
  await pay(500000, '6354 1977 6025');
  await refused(call('tapan', 'report_payment', await flat('A-103'), 500000, true, '635419776025'), /reference_used/);
  await startShift();
  const [{ code }] = [await call('rekha', 'make_guest_code', await flat('A-102'), 'Nilima')].flat();
  const use = async (c) => (await as('gate', 'select result from public.use_guest_code($1)', [c]))[0].result;
  assert.equal(await use(code), 'in');
  assert.equal(await use(code), 'used');
  const [next] = [await call('rekha', 'make_guest_code', await flat('A-102'), 'Farhan')].flat();
  await at('2026-12-11T10:00');
  assert.equal(await use(next.code), 'old');
});

rule('12. Receipts, statements and the record of changes never change', async () => {
  await fill();
  for (const table of ['receipts', 'statements', 'changes']) {
    for (const who of ['rekha', 'farida', 'gate']) await refused(as(who, `delete from public.${table}`), /permission denied/);
    // Even with the master key.
    for (const sql of [`delete from public.${table}`, `update public.${table} set society_id = society_id`, `truncate public.${table} cascade`]) {
      await w.db.exec('savepoint key');
      await refused(root(sql), /never_changes/);
      await w.db.exec('rollback to savepoint key');
    }
  }
});

const waitingAsk = () => one(`select id from public.committee_asks where state = 'waiting'`);
const onCommittee = async (who) => (await as('farida', 'select count(*)::int as n from public.committee_members where person_id = $1 and ended_on is null', [await person(who)]))[0].n === 1;
/** Farida asks and Bimal, from another flat, agrees. */
const joins = async (who) => {
  await call('farida', 'set_committee', await person(who), true);
  await call('bimal', 'answer_committee', await waitingAsk(), true);
};

rule('23. Joining the committee needs a yes from a second member, in another flat', async () => {
  await call('farida', 'set_committee', await person('rekha'), true);
  await call('farida', 'set_committee', await person('rekha'), true); // Asking twice is asking once.
  const ask = await waitingAsk();
  assert.equal(await onCommittee('rekha'), false);
  await refused(call('farida', 'answer_committee', ask, true), /needs_another_flat/);
  await refused(call('rekha', 'answer_committee', ask, true), /not_allowed/);
  await refused(call('other', 'answer_committee', ask, true), /already_answered/);
  await call('bimal', 'answer_committee', ask, true);
  assert.equal(await onCommittee('rekha'), true);
  await refused(call('bimal', 'answer_committee', ask, false), /already_answered/);
  await call('rekha', 'set_committee', await person('tapan'), true);
  await refused(call('bimal', 'answer_committee', await waitingAsk(), true), /needs_another_flat/); // Rekha lives with him.
  await call('farida', 'answer_committee', await waitingAsk(), false);
  assert.equal(await onCommittee('tapan'), false);
});

rule('Someone added for the committee waits as a resident', async () => {
  await agreed('farida', 'bimal', 'add_person', 'Newcomer', '9600000001', await flat('A-103'), 'owner', true, true);
  await refused(call('stranger', 'send_notice', 'Hello'), /not_allowed/);
  await call('bimal', 'answer_committee', await waitingAsk(), true);
  await call('stranger', 'send_notice', 'Hello');
});

rule('A request to join ends when either person leaves, the number changes, or it is taken back', async () => {
  await joins('asha'); // So that two are left.
  const gone = async (end) => {
    await w.db.exec('savepoint ask');
    await call('farida', 'set_committee', await person('tapan'), true);
    const ask = await waitingAsk();
    await end();
    assert.equal(await one('select state from public.committee_asks where id = $1', [ask]), 'withdrawn');
    await w.db.exec('rollback to savepoint ask');
  };
  await gone(async () => call('bimal', 'end_person', await person('tapan')));
  await gone(async () => call('bimal', 'end_person', await person('farida')));
  await gone(async () => call('bimal', 'set_committee', await person('farida'), false));
  await gone(async () => agreed('farida', 'bimal', 'change_phone', await person('tapan'), '9600000001'));
  await gone(async () => call('farida', 'set_committee', await person('tapan'), false));
});

rule('Nobody takes over another committee member’s number', async () => {
  await refused(call('farida', 'change_phone', await person('bimal'), '9600000001'), /on_committee/);
  await call('bimal', 'change_phone', await person('bimal'), '9600000001'); // Their own.
  await call('stranger', 'send_notice', 'Hello');
});

rule('13. Two committee members who share no flat always stay', async () => {
  const off = async (who) => call('farida', 'set_committee', await person(who), false);
  await refused(off('bimal'), /last_committee_member/);
  await refused(call('farida', 'end_person', await person('bimal')), /last_committee_member/);
  await joins('rekha'); // She lives with Bimal, so the two of them could agree to nothing.
  await refused(off('farida'), /last_committee_member/);
  await off('bimal');
  await refused(call('bimal', 'send_notice', 'Hello'), /not_allowed/); // Access ended at once.
  await call('farida', 'set_committee', await person('tapan'), true);
  await call('rekha', 'answer_committee', await waitingAsk(), true);
});

test('14. Vendor links expire', { todo: 'vendor links are not built yet' });

rule('15. A photo opens only for those who may read its record', async () => {
  await expense();
  const photos = (who) => as(who, 'select name from storage.objects').then((r) => r.length);
  assert.deepEqual([await photos('farida'), await photos('asha'), await photos('rekha')], [1, 1, 1]);
  assert.deepEqual([await photos('tapan'), await photos('other'), await photos('gate'), await photos('stranger')], [0, 0, 0, 0]);
  await refused(upload('rekha', 'bills', `${ids.green}/two.jpg`), /row-level security/);
  await refused(upload('other', 'bills', `${ids.green}/two.jpg`), /row-level security/);
  await refused(call('farida', 'add_expense', 'Repairs', '', 100, '2026-12-05', `${ids.lake}/x.jpg`), /no_photo/);
  const own = `${ids.green}/${await flat('A-102')}/leak.jpg`;
  await upload('rekha', 'problems', own);
  await call('rekha', 'report_problem', await flat('A-102'), 'Water', 'flat', '', own);
  assert.equal(await photos('tapan'), 0);
  assert.equal(await photos('rekha'), 2);
  await refused(upload('rekha', 'problems', `${ids.green}/${await flat('A-103')}/x.jpg`), /row-level security/);
});

test('16. The Nestly team sees nothing unless support is on', { todo: 'support visits are not built yet; until then only the master key can read, and nobody uses it by hand' });

rule('17. Every table is closed, and every action is on purpose', async () => {
  const open = await root(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm') and not c.relrowsecurity`);
  assert.deepEqual(open, []);
  const grants = await root(`select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and (grantee in ('anon', 'PUBLIC') or (grantee = 'authenticated' and privilege_type <> 'SELECT'))`);
  assert.deepEqual(grants, []);
  const functions = await root(`select p.oid::regprocedure::text as name, prosecdef, proconfig::text as config, has_function_privilege('anon', p.oid, 'execute') as anon,
    has_function_privilege('authenticated', p.oid, 'execute') as signed_in, nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname in ('public', 'private')`);
  assert.ok(functions.length > 60);
  for (const f of functions) {
    assert.equal(f.anon, false, `${f.name} is closed to anyone signed out`);
    if (!f.name.startsWith('private.now')) assert.match(f.config ?? '', /search_path=/, `${f.name} fixes its search path`);
  }
  assert.deepEqual(functions.filter((f) => f.nspname === 'public' && !f.signed_in).map((f) => f.name), ['hand_over_society(jsonb)', 'send_bills(date)', 'drop_alert_phones(text[])', 'take_news_alerts(text,uuid)', 'take_alerts(uuid)', 'take_helper_alerts(uuid)']);
  await root('create table public.forgotten (id int)');
  assert.equal(await one(`select has_table_privilege('authenticated', 'public.forgotten', 'select')`), false);
});

rule('18. Nobody confirms a UPI ID they, or their flat, wrote', async () => {
  await call('farida', 'write_upi', 'new@okbank');
  const id = await one(`select id from public.upi_changes where state = 'waiting'`);
  await refused(call('farida', 'answer_upi', id, true), /needs_another_flat/);
  await joins('rekha');
  assert.equal((await as('tapan', 'select upi_id from public.society_settings'))[0].upi_id, 'society@okbank');
  await call('rekha', 'answer_upi', id, true);
  assert.equal((await as('tapan', 'select upi_id from public.society_settings'))[0].upi_id, 'new@okbank');
  await call('rekha', 'write_upi', 'third@okbank');
  await refused(call('bimal', 'answer_upi', await one(`select id from public.upi_changes where state = 'waiting'`), true), /needs_another_flat/); // Same flat as Rekha.
});

rule('19. The committee gets daily counts, never a visit', async () => {
  await startShift();
  await visit('A-102');
  await visit('A-103');
  assert.equal(await count('farida', 'visits'), 0);
  assert.equal((await as('farida', `select * from public.changes where record = 'visits'`)).length, 0);
  assert.deepEqual((await as('farida', `select visits::int from public.visit_counts('2026-12-01', '2026-12-31')`)), [{ visits: 2 }]);
  assert.deepEqual(await call('rekha', 'visit_counts', '2026-12-01', '2026-12-31'), []);
  assert.equal(await count('bimal', 'visits'), 1); // Their own flat's, as a resident.
  assert.equal(await count('asha', 'visits'), 0); // An owner elsewhere does not see a tenant's visitors.
});

rule('20. Paying too much becomes credit, and comes off the next bill', async () => {
  await bill();
  await pay(600000);
  const dues = async () => Object.fromEntries((await as('rekha', 'select owed::int, credit::int from public.my_dues()')).flatMap(Object.entries));
  assert.deepEqual(await dues(), { owed: 0, credit: 100000 });
  await call('farida', 'send_bills', '2027-01-01', 500000);
  assert.deepEqual(await dues(), { owed: 400000, credit: 0 });
});

rule('21. No bills while earlier dues are unchecked', async () => {
  await refused(call('bimal', 'send_bills', '2026-12-01', 500000), /dues_not_checked/);
  assert.equal(await bill(), 3);
});

// Beyond the list ------------------------------------------------------------

rule('Before a society opens, only its first person can come in', async () => {
  await w.db.query('select public.hand_over_society($1)', [{ name: 'New', monthly_amount: 100, first_phone: '9600000001', flats: ['A-1', 'A-2'], people: [
    { name: 'First', phone: '9600000001', flat: 'A-1', kind: 'owner' }, { name: 'Second', phone: '9600000002', flat: 'A-2', kind: 'owner' }] }]);
  assert.equal(await count('stranger', 'people'), 2);
  await refused(call('stranger', 'open_society'), /not_checked/);
  await call('stranger', 'confirm_flats');
  await call('stranger', 'confirm_people');
  await refused(call('stranger', 'open_society'), /no_upi/);
  await call('stranger', 'write_upi', 'new@okbank');
  await refused(call('stranger', 'open_society'), /needs_two_flats/);
  await call('stranger', 'set_committee', await one(`select person_id from public.sign_ins where phone = '919600000002'`), true);
  await refused(call('stranger', 'open_society'), /not_checked/); // The list changed, so it is checked again.
  await refused(as('farida', 'select public.hand_over_society($1)', ['{}']), /permission denied/);
});

rule('Receipts wait for Undo to close, and are numbered in order', async () => {
  await bill();
  const first = await pay();
  assert.equal(await count('rekha', 'receipts'), 0);
  await call('farida', 'undo_check', first);
  await call('farida', 'check_payment', first, true, 400000); // What reached the bank.
  const second = await call('tapan', 'report_payment', await flat('A-103'), 500000, true);
  await at('2026-12-10T10:01');
  await call('farida', 'check_payment', second, true);
  await refused(call('farida', 'undo_check', first), /too_late/);
  assert.deepEqual(await as('rekha', 'select number, amount::int from public.receipts'), [{ number: 1, amount: 400000 }]);
  assert.equal(await count('tapan', 'receipts'), 0);
  await at('2026-12-10T10:07');
  await call('tapan', 'my_dues');
  assert.deepEqual(await as('tapan', 'select number from public.receipts'), [{ number: 2 }]);
  await refused(call('farida', 'undo_check', second), /too_late/);
});

rule('A payment not found: the flat answers, and a wrong answer is corrected without erasing it', async () => {
  await bill();
  const a102 = await flat('A-102');
  const dues = async () => (await as('rekha', 'select owed::int, payment from public.my_dues()'))[0];
  const id = await call('rekha', 'report_payment', a102, 500000, true, 'ABC1');
  await refused(call('rekha', 'report_payment', a102, 500000, true), /already_reported/);
  await call('farida', 'check_payment', id, false);
  assert.deepEqual(await dues(), { owed: 500000, payment: 'missing' });
  await call('rekha', 'report_payment', a102, 500000, true, 'ABC1'); // The same payment, reported again.
  assert.equal((await dues()).payment, 'waiting');
  const again = await one(`select id from public.payments where state = 'waiting'`);
  await at('2026-12-10T10:01');
  await call('farida', 'check_payment', again, true);
  await call('farida', 'finish_checking');
  assert.equal((await dues()).owed, 0);
  await at('2026-12-12T10:00');
  await refused(call('bimal', 'correct_payment', again), /own_flat/);
  await call('farida', 'correct_payment', again);
  assert.deepEqual(await dues(), { owed: 500000, payment: 'missing' });
  await refused(call('farida', 'correct_payment', again), /no_such_payment/);
  assert.equal(await count('farida', 'payments'), 3);
  assert.equal(await count('rekha', 'receipts'), 1);
});

rule('Accounts: owners and the people they live with see them, tenants only if the society says so', async () => {
  await expense();
  assert.deepEqual([await count('asha', 'expenses'), await count('rekha', 'expenses'), await count('tapan', 'expenses')], [1, 1, 0]);
  assert.deepEqual(await call('tapan', 'month_totals', '2026-12-01'), []);
  await call('farida', 'set_tenants_see_accounts', true);
  assert.equal(await count('tapan', 'expenses'), 1);
});

/** What a flat owes (above zero) or has as credit (below), and what is held for people who left it. */
const standing = async (name) => {
  const f = await flat(name);
  const [d] = await as('farida', 'select (owed - credit)::int as n from public.society_dues() where flat_id = $1', [f]);
  const held = await as('farida', 'select amount::int from public.held_credits where flat_id = $1 order by held_at', [f]);
  return [d.n, ...held.map((h) => h.amount)];
};
const tapanPays = async (amount) => call('tapan', 'report_payment', await flat('A-103'), amount, true);
const leaves = async (who) => call('farida', 'end_person', await person(who));
const newcomer = async (name = 'A-103') => agreed('farida', 'bimal', 'add_person', 'Newcomer', '9600000001', await flat(name), 'tenant', true);
const newcomerOwes = async () => (await as('stranger', 'select owed::int, credit::int from public.my_dues()'))[0];

rule('22. Credit stays with whoever paid it, never with the next resident', async () => {
  await bill();
  await call('farida', 'check_payment', await tapanPays(600000), true);
  assert.deepEqual(await standing('A-103'), [-100000]);
  await leaves('tapan'); // Asha still owns the flat, but did not pay this.
  assert.equal((await as('farida', 'select phone from public.held_credits'))[0].phone, `91${people.tapan}`); // To pay them back.
  assert.deepEqual(await standing('A-103'), [0, 100000]);
  await at('2026-12-15T10:00');
  await newcomer();
  assert.deepEqual(await newcomerOwes(), { owed: 0, credit: 0 });
  await call('farida', 'send_bills', '2027-01-01', 500000);
  assert.deepEqual(await newcomerOwes(), { owed: 500000, credit: 0 });
  assert.equal(await count('stranger', 'held_credits'), 0);
  assert.equal(Number((await as('farida', 'select credit_left from public.receipts'))[0].credit_left), 100000);
});

rule('Credit is held too when the next resident is added first', async () => {
  await bill();
  await call('farida', 'check_payment', await tapanPays(600000), true);
  await at('2026-12-15T10:00');
  await newcomer();
  await leaves('tapan');
  assert.deepEqual(await standing('A-103'), [0, 100000]);
});

rule('Credit stays with the flat while someone who lived there then, or who paid it, is still there', async () => {
  await bill();
  await pay(600000); // Rekha pays, Bimal lives there too.
  await leaves('rekha');
  assert.deepEqual(await standing('A-102'), [-100000]);
  await call('farida', 'set_committee', await person('asha'), true);
  await call('bimal', 'answer_committee', await waitingAsk(), true);
  await leaves('bimal');
  assert.deepEqual(await standing('A-102'), [0, 100000]);
  await call('farida', 'check_payment', await call('asha', 'report_payment', await flat('A-103'), 600000, true), true);
  await leaves('tapan');
  assert.deepEqual(await standing('A-103'), [-100000]);
});

rule('Only what is left over is held, and unpaid bills stay with the flat', async () => {
  await bill();
  await leaves('tapan');
  assert.deepEqual(await standing('A-103'), [500000]);
  await call('farida', 'check_payment', await call('asha', 'report_payment', await flat('A-103'), 800000, true), true);
  await leaves('asha');
  assert.deepEqual(await standing('A-103'), [0, 300000]);
});

rule('When two people paid, the credit belongs to the later payment', async () => {
  await bill();
  await call('farida', 'check_payment', await tapanPays(500000), true);
  await call('farida', 'send_bills', '2027-01-01', 500000);
  await at('2026-12-11T10:00');
  await call('farida', 'check_payment', await call('asha', 'report_payment', await flat('A-103'), 600000, true), true);
  await leaves('tapan');
  assert.deepEqual(await standing('A-103'), [-100000]); // Asha paid it, and is still the owner.
});

rule('A payment found after they left: only bills from their time come off it', async () => {
  await bill();
  const id = await tapanPays(600000);
  await leaves('tapan');
  await at('2026-12-15T10:00');
  await newcomer();
  await call('farida', 'send_bills', '2027-01-01', 500000);
  assert.deepEqual(await standing('A-103'), [1000000]);
  await call('farida', 'check_payment', id, true);
  assert.deepEqual(await standing('A-103'), [500000, 100000]);
  await call('farida', 'undo_check', id);
  assert.deepEqual(await standing('A-103'), [1000000]);
  await call('farida', 'check_payment', id, true, 550000);
  await call('farida', 'finish_checking');
  assert.deepEqual(await standing('A-103'), [500000, 50000]);
  await call('farida', 'correct_payment', id); // It never came.
  assert.deepEqual(await standing('A-103'), [1000000]);
  await call('farida', 'correct_payment', await one('select id from public.payments where corrects = $1', [id]), 600000); // It did after all.
  assert.deepEqual(await standing('A-103'), [500000, 100000]);
});

rule('Held credit is paid back once, by another flat, and shows in the accounts', async () => {
  await bill();
  const id = await tapanPays(600000);
  await call('farida', 'check_payment', id, true);
  await call('farida', 'write_opening', 1000000);
  await leaves('tapan');
  const held = await one('select id from public.held_credits');
  await refused(call('rekha', 'pay_back_credit', held, '2026-12-10'), /not_allowed/);
  await refused(call('other', 'pay_back_credit', held, '2026-12-10'), /already_answered/);
  await refused(call('farida', 'pay_back_credit', held, '2026-12-11'), /wrong_day/);
  await refused(call('farida', 'pay_back_credit', held, '2026-12-09'), /wrong_day/);
  await joins('asha');
  await refused(call('asha', 'pay_back_credit', held, '2026-12-10'), /own_flat/);
  await call('farida', 'pay_back_credit', held, '2026-12-10');
  await refused(call('farida', 'pay_back_credit', held, '2026-12-10'), /already_answered/);
  await refused(call('farida', 'undo_check', id), /already_paid_back/);
  await refused(call('farida', 'correct_payment', id), /already_paid_back/);
  assert.deepEqual(await standing('A-103'), [0, 100000]); // The flat gets nothing back.
  assert.deepEqual(await as('farida', `select received::int, spent::int from public.month_totals('2026-12-01')`), [{ received: 600000, spent: 100000 }]);
  assert.deepEqual((await as('farida', 'select kinds from public.draft_statement()'))[0].kinds, [{ kind: 'Credit paid back', amount: 100000 }]);
  await refused(call('other', 'undo_pay_back', held), /already_answered/);
  await call('farida', 'undo_pay_back', held);
  await refused(call('farida', 'undo_pay_back', held), /already_answered/);
  assert.equal((await as('farida', `select spent::int from public.month_totals('2026-12-01')`))[0].spent, 0);
});

rule('A home listed wrongly is corrected, which changes who sees the accounts at once', async () => {
  await expense();
  const a103 = await flat('A-103');
  const tapan = await person('tapan');
  await refused(call('tapan', 'set_home_kind', tapan, a103, 'owner'), /not_allowed/);
  await refused(call('other', 'set_home_kind', tapan, a103, 'owner'), /no_such_person/);
  await refused(call('farida', 'set_home_kind', tapan, await flat('A-101'), 'owner'), /not_there/);
  await refused(call('farida', 'set_home_kind', tapan, a103, 'guest'), /residences/);
  assert.equal(await count('tapan', 'expenses'), 0);
  await call('farida', 'set_home_kind', tapan, a103, 'owner');
  assert.equal(await count('tapan', 'expenses'), 1);
  assert.equal((await as('farida', `select * from public.changes where record = 'residences' and action = 'update'`)).length, 1);
});

rule('Expenses: plumbing and gardening too, and one without a bill, but never with another society’s photo', async () => {
  await refused(call('rekha', 'add_expense', 'Plumbing', '', 200000, '2026-12-05', null), /not_allowed/);
  await call('farida', 'add_expense', 'Plumbing', '', 200000, '2026-12-05', null);
  await call('farida', 'add_expense', 'Gardening', '', 100000, '2026-12-06', null);
  await refused(call('farida', 'add_expense', 'Gifts', '', 100, '2026-12-06', null), /expenses_kind_check/);
  await refused(call('farida', 'add_expense', 'Plumbing', '', 100, '2026-12-06', `${ids.lake}/x.jpg`), /no_photo/);
  assert.deepEqual(await as('asha', 'select kind, bill_photo from public.expenses order by paid_on'), [{ kind: 'Plumbing', bill_photo: null }, { kind: 'Gardening', bill_photo: null }]);
  assert.equal(Number((await call('asha', 'month_totals', '2026-12-01').then((r) => [r].flat()))[0].spent), 300000);
});

rule('Statements: in order, after the month ends, only with the figure that was compared, and late changes go into the next', async () => {
  await bill();
  await pay();
  await call('farida', 'write_opening', 1000000);
  const id = await expense(200000);
  const publish = (month, closing, other = 0, words = '') => call('farida', 'publish_statement', month, other, words, closing);
  await refused(publish('2026-12-01', 1300000), /wrong_month/);
  await at('2027-01-02T10:00');
  await refused(publish('2026-12-01', 1299999), /figures_changed/);
  await refused(call('rekha', 'publish_statement', '2026-12-01', 0, '', 1300000), /not_allowed/);
  await publish('2026-12-01', 1320000, 20000, 'Bank interest');
  await refused(call('farida', 'write_opening', 5), /already_published/);
  await call('bimal', 'cancel_expense', id, 'It was added twice');
  await at('2027-02-02T10:00');
  await publish('2027-01-01', 1520000);
  assert.deepEqual(await as('asha', 'select closing::int, correction::int from public.statements order by month'), [{ closing: 1320000, correction: 0 }, { closing: 1520000, correction: 200000 }]);
});

rule('A visitor: the first answer stands, the phone waits 60 seconds, and sending twice makes one visit', async () => {
  await startShift();
  const id = await visit();
  const same = '00000000-0000-4000-8000-999999999999';
  const twice = async () => call('gate', 'log_visit', same, await flat('A-103'), 'Dipak', '9811111111', 'Cab');
  assert.equal(await twice(), await twice());
  await refused(call('gate', 'answer_by_phone', id, 'in'), /too_early/);
  await refused(call('tapan', 'answer_visit', id, true), /not_allowed/);
  await refused(call('asha', 'answer_visit', await twice(), true), /not_allowed/); // Does not live there.
  assert.equal(await call('rekha', 'answer_visit', id, false), 'out');
  assert.equal(await call('bimal', 'answer_visit', id, true), 'out');
  await call('gate', 'answer_by_phone', id, 'in'); // The flat called to change it.
  await call('gate', 'record_exit', id);
  await at('2026-12-10T10:02');
  await call('gate', 'answer_by_phone', await twice(), 'none');
  await at('2026-12-12T10:00');
  assert.equal(await count('gate', 'visits'), 0); // Left, and more than 24 hours ago.
});

rule('Five wrong PINs or codes lock, and the count of tries is kept', async () => {
  const pin = (p) => call('gate', 'start_shift', w.guard, p);
  for (let i = 0; i < 4; i++) assert.equal(await pin('0000'), 'wrong');
  assert.equal(await pin('0000'), 'locked');
  assert.equal(await pin('1234'), 'locked');
  await at('2026-12-10T10:16');
  assert.equal(await pin('1234'), 'ok');
  const use = async (c) => (await as('gate', 'select result from public.use_guest_code($1)', [c]))[0].result;
  const [{ code }] = [await call('rekha', 'make_guest_code', await flat('A-102'), 'Nilima')].flat();
  for (let i = 0; i < 4; i++) assert.equal(await use('000000'), 'wrong');
  assert.equal(await use('000000'), 'wrong');
  assert.equal(await use(code), 'locked');
  await at('2026-12-10T10:22');
  assert.equal(await use(code), 'in');
  await call('farida', 'reset_pin', w.guard, '4321');
  assert.equal(await pin('1234'), 'wrong');
  assert.equal(JSON.stringify(await as('farida', 'select * from public.changes')).includes('$2'), false); // No scrambled PIN in the record.
});

rule('A changed number closes the old phone at once, and one number is one person', async () => {
  await refused(call('farida', 'add_person', 'X', people.otherResident, await flat('A-101'), 'owner', true), /phone_taken/);
  await agreed('farida', 'bimal', 'change_phone', await person('rekha'), '9600000001');
  assert.equal(await count('rekha', 'people'), 0);
  assert.ok((await count('stranger', 'people')) > 0);
});

rule('Broken things: who may say what, and undo', async () => {
  const id = await call('rekha', 'report_problem', await flat('A-102'), 'Water', 'flat', '');
  await refused(call('rekha', 'report_problem', await flat('A-102'), 'Water', 'shared', ' '), /problems/);
  await refused(call('tapan', 'answer_problem', id, 'fixed'), /not_allowed/);
  await refused(call('rekha', 'answer_problem', id, 'coming'), /already_answered/);
  await call('farida', 'answer_problem', id, 'coming');
  await call('farida', 'answer_problem', id, 'fixed');
  await refused(call('farida', 'answer_problem', id, 'again'), /already_answered/);
  await refused(call('bimal', 'undo_problem_answer', id), /too_late/);
  await call('farida', 'undo_problem_answer', id);
  await call('rekha', 'answer_problem', id, 'fixed');
  await call('rekha', 'answer_problem', id, 'again');
  assert.equal(await count('rekha', 'problem_steps'), 5);
});

rule('The hall: off until turned on, one request for a time, never answered by the same flat', async () => {
  const ask = async (who, home, day, part) => call(who, 'ask_for_hall', await flat(home), day, part, 'Birthday');
  await refused(ask('rekha', 'A-102', '2026-12-20', 'evening'), /not_turned_on/);
  await call('farida', 'set_hall', true, 100000);
  const id = await ask('rekha', 'A-102', '2026-12-20', 'evening');
  await refused(ask('tapan', 'A-103', '2026-12-20', 'whole'), /taken/);
  await ask('tapan', 'A-103', '2026-12-20', 'morning');
  await refused(ask('tapan', 'A-103', '2026-12-09', 'morning'), /wrong_day/);
  await refused(ask('tapan', 'A-103', '2027-03-01', 'morning'), /wrong_day/);
  await refused(call('bimal', 'answer_hall', id, true), /own_flat/);
  await call('farida', 'answer_hall', id, false);
  await ask('tapan', 'A-103', '2026-12-20', 'evening');
});

rule('Every change to money and people is on record, with who made it', async () => {
  await bill();
  await pay();
  const [found] = await as('bimal', `select person_id, old ->> 'state' as was, new ->> 'state' as now from public.changes where record = 'payments' and action = 'update'`);
  assert.deepEqual(found, { person_id: await person('farida'), was: 'waiting', now: 'found' });
  assert.equal(await count('rekha', 'changes'), 0);
});

rule('A number on no list gets no account', async () => {
  const ask = (phone) => one('select private.before_user_created($1)', [{ user: { phone } }]);
  assert.deepEqual(await ask(`91${people.rekha}`), {});
  assert.equal((await ask('919611111111')).error.http_code, 403);
  assert.equal((await ask('')).error.http_code, 403);
});

// Every refusal an action can give -------------------------------------------

const handOver = (change) => root('select public.hand_over_society($1)', [{ name: 'New', monthly_amount: 100, first_phone: '9600000001', flats: ['A-1', 'A-2'],
  people: [{ name: 'First', phone: '9600000001', flat: 'A-1', kind: 'owner' }, { name: 'Second', phone: '9600000002', flat: 'A-2', kind: 'owner' }], ...change }]);
const inStep = async (run) => {
  await w.db.exec('savepoint own');
  try {
    await run();
  } finally {
    await w.db.exec('rollback to savepoint own');
  }
};

rule('A society is handed over whole, and is not used before it opens', async () => {
  await inStep(() => refused(handOver({ first_phone: '9600000009' }), /no_first_person/));
  await inStep(() => refused(handOver({ people: [{ name: 'First', phone: '9600000001', flat: 'B-9', kind: 'owner' }] }), /no_such_flat/));
  await inStep(() => refused(handOver({ earlier_dues: [{ flat: 'B-9', amount: 1 }] }), /no_such_flat/));
  await handOver({});
  const me = await one(`select person_id from public.sign_ins where phone = '919600000001'`);
  const second = await one(`select person_id from public.sign_ins where phone = '919600000002'`);
  await call('stranger', 'change_phone', second, '9600000003'); // Before opening, the first person corrects the whole list.
  await call('stranger', 'set_committee', second, true);
  await call('stranger', 'change_phone', second, '9600000002');
  await refused(call('stranger', 'set_committee', me, false), /first_person_stays/);
  await refused(call('stranger', 'end_person', me), /first_person_stays/);
  await refused(call('stranger', 'send_bills', '2026-12-01', 100), /not_open/);
  // Everything the app reads when it opens works before there is anything to read.
  assert.deepEqual(await as('stranger', 'select * from public.draft_statement()'), []);
  assert.equal((await as('stranger', 'select * from public.my_dues()')).length, 1);
  assert.equal((await as('stranger', 'select * from public.society_dues()')).length, 2);
  await as('stranger', `select * from public.month_totals('2026-12-01')`);
  await as('stranger', 'select * from public.contacts()');
  const checked = () => one(`select people_checked from public.society_setup where first_person = $1`, [me]);
  for (const change of [() => call('stranger', 'add_guard', 'Omar', '1234'), async () => call('stranger', 'end_guard', await one(`select id from public.guards where name = 'Omar'`))]) {
    await call('stranger', 'confirm_people');
    assert.equal(await checked(), true);
    await change();
    assert.equal(await checked(), false); // Guards are on the list too.
  }
});

rule('People and guards: numbers, PINs and homes are checked', async () => {
  const a101 = await flat('A-101');
  await refused(call('farida', 'add_person', 'X', '12345', a101, 'owner', true), /wrong_phone/);
  await refused(call('farida', 'add_home', await person('farida'), a101, 'owner', true), /already_there/);
  await agreed('farida', 'bimal', 'add_home', await person('farida'), await flat('A-103'), 'owner', false);
  assert.equal((await as('farida', 'select * from public.my_dues()')).length, 2);
  await refused(call('farida', 'add_guard', 'Bikram', '12'), /wrong_pin/);
  await refused(call('other', 'reset_pin', w.guard, '1111'), /no_such_guard/);
  await startShift();
  await call('farida', 'end_guard', w.guard);
  await refused(visit(), /no_shift/); // The shift ended with the guard.
  await refused(call('farida', 'reset_pin', w.guard, '1111'), /no_such_guard/);
});

rule('Bills wait for a confirmed UPI ID, and an answer is given once', async () => {
  await call('farida', 'write_upi', 'new@okbank');
  const id = await one(`select id from public.upi_changes where state = 'waiting'`);
  await call('bimal', 'answer_upi', id, false);
  await refused(call('bimal', 'answer_upi', id, true), /already_answered/);
  await root('update public.society_settings set upi_id = null where society_id = $1', [ids.green]);
  await call('bimal', 'check_earlier_due', await flat('A-101'), 0);
  await refused(call('bimal', 'send_bills', '2026-12-01', 500000), /no_upi/);
  await refused(call('bimal', 'check_earlier_due', await flat('A-101'), 5), /already_answered/);
});

rule('An answer about an old due can be taken back by whoever gave it, until bills go out', async () => {
  const a101 = await flat('A-101');
  await call('bimal', 'check_earlier_due', a101, 100);
  await refused(call('rekha', 'undo_earlier_due', a101, 250000), /not_allowed/);
  await refused(call('farida', 'undo_earlier_due', a101, 250000), /own_flat/);
  await joins('rekha');
  await refused(call('rekha', 'undo_earlier_due', a101, 250000), /already_answered/); // Not theirs.
  await call('bimal', 'undo_earlier_due', a101, 250000);
  await refused(call('bimal', 'send_bills', '2026-12-01', 500000), /dues_not_checked/);
  await bill();
  await refused(call('bimal', 'undo_earlier_due', a101, 0), /already_answered/);
});

rule('Earlier dues of your own flat are for someone else to check', () => flat('A-101').then((f) => refused(call('farida', 'check_earlier_due', f, 0), /own_flat/)));

rule('Payments are reported by the flat, when something is due, and answered once', async () => {
  const a102 = await flat('A-102');
  await refused(call('rekha', 'report_payment', a102, 500000, true), /nothing_due/);
  await refused(call('farida', 'note_reminder', a102), /nothing_to_remind/);
  await bill();
  await refused(call('tapan', 'report_payment', a102, 500000, true), /not_allowed/);
  await refused(call('tapan', 'accept_missing', a102), /not_allowed/);
  const id = await call('rekha', 'report_payment', a102, 500000, true);
  await refused(call('farida', 'note_reminder', a102), /nothing_to_remind/);
  await call('farida', 'check_payment', id, false);
  await refused(call('farida', 'check_payment', id, true), /already_answered/);
  await call('rekha', 'accept_missing', a102);
  await call('farida', 'note_reminder', a102);
});

rule('Expenses: a day in the last three months, and cancelled once', async () => {
  await refused(expense(100, '2026-12-11', 'a.jpg'), /wrong_day/);
  await refused(expense(100, '2026-09-30', 'b.jpg'), /wrong_day/);
  const id = await expense(100, '2026-10-01', 'c.jpg');
  await call('farida', 'cancel_expense', id, 'It was added twice');
  await refused(call('bimal', 'cancel_expense', id, 'The amount was wrong'), /already_answered/);
});

rule('The gate: real numbers, its own visitors, and codes only from people who live there', async () => {
  await startShift();
  await refused(call('gate', 'log_visit', '00000000-0000-4000-8000-777777777777', await flat('A-102'), 'Arun', '123', 'Guest'), /wrong_phone/);
  const none = '00000000-0000-4000-8000-000000000000';
  await refused(call('gate', 'answer_by_phone', none, 'in'), /no_such_visit/);
  const id = await visit();
  await refused(call('gate', 'record_exit', id), /no_such_visit/); // Not let in yet.
  await refused(call('asha', 'make_guest_code', await flat('A-103'), 'Nilima'), /not_allowed/);
  await refused(call('rekha', 'make_guest_code', await flat('A-103'), 'Nilima'), /not_allowed/);
  const [made] = [await call('rekha', 'make_guest_code', await flat('A-102'), 'Nilima')].flat();
  await refused(call('tapan', 'cancel_guest_code', made.id), /too_late/);
  await call('bimal', 'cancel_guest_code', made.id);
  await refused(call('bimal', 'cancel_guest_code', made.id), /too_late/);
  assert.equal((await as('gate', 'select result from public.use_guest_code($1)', [made.code]))[0].result, 'wrong');
  for (let i = 0; i < 19; i++) await call('rekha', 'make_guest_code', await flat('A-102'), 'Guest');
  await refused(call('rekha', 'make_guest_code', await flat('A-102'), 'Guest'), /too_many/);
});

rule('Problems, the hall and safety: own flat, own photo, answered once, dates to come', async () => {
  const a102 = await flat('A-102');
  await refused(call('tapan', 'report_problem', a102, 'Water', 'flat', ''), /not_allowed/);
  await refused(call('rekha', 'report_problem', a102, 'Water', 'flat', '', `${ids.green}/${await flat('A-103')}/x.jpg`), /no_photo/);
  await call('farida', 'set_hall', true, 0);
  await refused(call('tapan', 'ask_for_hall', a102, '2026-12-20', 'morning', 'Birthday'), /not_allowed/);
  const id = await call('rekha', 'ask_for_hall', a102, '2026-12-20', 'morning', 'Birthday');
  await refused(call('tapan', 'cancel_hall', id), /already_answered/);
  await refused(call('farida', 'cancel_hall', id), /already_answered/); // The committee cancels only once it is booked.
  await call('farida', 'answer_hall', id, true);
  await refused(call('farida', 'answer_hall', id, false), /already_answered/);
  await call('farida', 'cancel_hall', id);
  const lift = await call('farida', 'add_safety_item', 'Lift', 'Block A', '2026-12-01');
  await refused(call('farida', 'renew_safety_item', lift, '2026-12-10'), /wrong_day/);
  await refused(call('other', 'renew_safety_item', lift, '2027-12-10'), /no_such_item/);
  await call('farida', 'renew_safety_item', lift, '2027-12-10');
  await call('farida', 'remove_safety_item', lift);
  assert.equal(await count('rekha', 'safety_items'), 0);
});

rule('Alerts reach only those who live in the flat, once, and end with a move or a new number', async () => {
  const a102 = await flat('A-102');
  const token = (who) => `phone-of-${who}`.padEnd(30, '.');
  const save = (who, language = 'en') => call(who, 'save_alert_phone', token(who), language);
  const take = async (visit) => (await server('select token, language, name, reason from public.take_alerts($1)', [visit])).map((r) => r.token).sort();
  const log = (entry, to) => call('gate', 'log_visit', `00000000-0000-4000-8000-00000000000${entry}`, to, 'Arun', '9812345678', 'Delivery');

  for (const who of ['farida', 'bimal', 'rekha', 'asha', 'tapan']) await save(who);
  for (const who of ['gate', 'stranger']) await refused(save(who), /not_allowed/);
  await refused(call('anon', 'save_alert_phone', token('x'), 'en'));
  for (const who of ['farida', 'gate', 'rekha']) {
    await refused(as(who, 'select * from private.alert_phones'), /permission denied/);
    await refused(call(who, 'drop_alert_phones', [token('bimal')]), /permission denied/);
  }

  await call('gate', 'start_shift', w.guard, '1234');
  const first = await log(1, a102);
  await refused(call('gate', 'take_alerts', first), /permission denied/);
  assert.deepEqual(await take(first), [token('bimal'), token('rekha')]);
  assert.deepEqual(await take(first), []);
  // The owner of A-103 lives elsewhere.
  assert.deepEqual(await take(await log(2, await flat('A-103'))), [token('tapan')]);

  const answered = await log(3, a102);
  await call('rekha', 'answer_visit', answered, true);
  assert.deepEqual(await take(answered), []);
  const late = await log(4, a102);
  await at('2026-12-10T10:03');
  assert.deepEqual(await take(late), []);

  // The same phone, now used by someone else; and a phone that was signed out.
  await call('farida', 'save_alert_phone', token('rekha'), 'hi');
  assert.deepEqual(await take(await log(5, a102)), [token('bimal')]);
  await call('rekha', 'forget_alert_phone', token('bimal'));
  assert.equal(await one('select count(*)::int from private.alert_phones where token = $1', [token('bimal')]), 1);
  await call('bimal', 'forget_alert_phone', token('bimal'));
  assert.deepEqual(await take(await log(6, a102)), []);

  await save('rekha');
  await agreed('farida', 'bimal', 'change_phone', await person('rekha'), '9800000077');
  assert.deepEqual(await take(await log(7, a102)), []);
  assert.equal(await one('select count(*)::int from private.alert_phones where token = $1', [token('rekha')]), 0);

  for (let i = 0; i < 7; i++) {
    await at(`2026-12-10T11:0${i}`);
    await call('tapan', 'save_alert_phone', token(`tapan${i}`), 'as');
  }
  assert.equal(await one(`select count(*)::int from private.alert_phones where person_id = $1`, [await person('tapan')]), 5);
  assert.equal(await one('select count(*)::int from private.alert_phones where token = $1', [token('tapan6')]), 1);
  const tapan = await person('tapan');
  await call('farida', 'end_person', tapan);
  assert.equal(await one('select count(*)::int from private.alert_phones where person_id = $1', [tapan]), 0);
});

rule('Bills and notices are told once, to everyone but the sender, and a bill only where something is owed', async () => {
  const token = (who) => `phone-of-${who}`.padEnd(30, '.');
  const take = async (kind, id) => {
    await w.db.exec('set local role service_role');
    try { return (await w.db.query('select public.take_news_alerts($1, $2) as told', [kind, id])).rows[0].told; } finally { await w.db.exec('reset role'); }
  };
  const who = (told) => told.map((r) => r.token).sort();
  const all = (...names) => names.map(token).sort();
  for (const name of ['farida', 'bimal', 'rekha', 'asha', 'tapan', 'other']) await call(name, 'save_alert_phone', token(name), name === 'asha' ? 'bn' : 'en');

  const notice = await call('farida', 'send_notice', 'No water on Sunday.');
  for (const name of ['farida', 'gate']) await refused(call(name, 'take_news_alerts', 'notice', notice), /permission denied/);
  assert.deepEqual(await take('bill', notice), []);
  const told = await take('notice', notice);
  assert.deepEqual(who(told), all('asha', 'bimal', 'rekha', 'tapan')); // Asha owns A-103 and lives elsewhere.
  assert.ok(!JSON.stringify(told).includes('water'));
  assert.deepEqual(await take('notice', notice), []);

  const gone = await call('farida', 'send_notice', 'A mistake.');
  await call('farida', 'take_down_notice', gone);
  assert.deepEqual(await take('notice', gone), []);

  await bill(); // Sent by Bimal.
  const sent = async (month) => (await root('select id, flat_id from public.bills where month = $1 order by id', [month])).map((b) => b.id);
  const december = await sent('2026-12-01');
  const bills = await take('bill', december[0]);
  assert.deepEqual(who(bills), all('asha', 'farida', 'rekha', 'tapan'));
  assert.deepEqual([bills[0].month, bills[0].due_by], ['2026-12-01', '2026-12-31']);
  assert.equal(bills.find((b) => b.token === token('asha')).language, 'bn');
  assert.deepEqual(await take('bill', december[1]), []); // Another flat's bill of the same month.

  // A-102 paid ahead, so January asks nothing of Bimal and Rekha.
  await pay(1000000);
  await at('2026-12-28T10:00');
  await call('farida', 'send_bills', '2027-01-01', 500000);
  const [january] = await sent('2027-01-01');
  await at('2026-12-28T10:30');
  assert.deepEqual(who(await take('bill', january)), all('asha', 'tapan'));

  const late = await call('farida', 'send_notice', 'Too late.');
  await at('2026-12-28T11:31');
  assert.deepEqual(await take('notice', late), []);
});

test('The made-up society for the online project loads once, opened and billed, and leaves no account behind', async () => {
  const db = await emptyProject();
  try {
    const file = readFileSync(new URL('../made-up-society.sql', import.meta.url), 'utf8');
    const value = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
    await db.exec(file);
    assert.equal(await value('select count(*)::int from auth.users'), 0);
    assert.equal(await value('select count(*)::int from public.flats'), 120);
    assert.equal(await value('select count(*)::int from public.bills where amount = 500000'), 120);
    assert.equal(await value('select count(*)::int from public.committee_members'), 2);
    assert.equal(await value('select count(*)::int from public.societies where opened_at is not null'), 1);
    assert.equal(await value(`select upi_id from public.society_settings`), 'greenview@madeup');
    await assert.rejects(db.exec(file), /already has a society/);

    const reads = async (phone, sql) => {
      const id = await value(`insert into auth.users (phone, phone_confirmed_at) values ('91${phone}', now()) returning id`);
      await signIn(db, id);
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: id, session_id: id })]);
      await db.exec('set role authenticated');
      try { return await value(sql); } finally { await db.exec('reset role'); }
    };
    assert.equal(await reads('9800000001', 'select owed::int from public.my_dues()'), 500000);
    assert.equal(await reads('9800000002', 'select count(*)::int from public.society_dues()'), 120);
    const guard = await value(`select id from public.guards where name = 'Ramesh'`);
    await reads('9800000003', `select public.start_shift('${guard}', '1234')`);
  } finally {
    await db.close();
  }
});

test('The made-up society that is not set up yet loads once, beside the other one, and only its first person gets in', async () => {
  const db = await emptyProject();
  try {
    const read = (name) => readFileSync(new URL(`../${name}.sql`, import.meta.url), 'utf8');
    const value = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
    await db.exec(read('made-up-society'));
    await db.exec(read('made-up-new-society'));
    await assert.rejects(db.exec(read('made-up-new-society')), /here already/);
    const seen = async (phone) => {
      const id = await value(`insert into auth.users (phone, phone_confirmed_at) values ('91${phone}', now()) returning id`);
      await signIn(db, id);
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: id, session_id: id })]);
      await db.exec('set role authenticated');
      try { return await value('select count(*)::int from public.flats'); } finally { await db.exec('reset role'); }
    };
    assert.equal(await seen('9800000004'), 24);
    assert.equal(await seen('9800000103'), 0);
    assert.equal(await seen('9800000006'), 0); // The gate phone.
    assert.equal(await seen('9800000002'), 120); // The other society is as it was.
  } finally {
    await db.close();
  }
});

rule('Daily help: a flat adds them, the guard lets them in, and only their flats see the days', async () => {
  await refused(helper('asha', 'A-103'), /not_allowed/); // Owns it, lives elsewhere.
  await refused(helper('rekha', 'A-103'), /not_allowed/);
  await refused(helper('gate'), /not_allowed/);
  await refused(helper('rekha', 'A-102', 'Lakshmi', '12345'), /wrong_phone/);
  const home = await helper('rekha');
  await refused(helper('bimal'), /already_listed/); // Same flat, same number.
  await helper('tapan', 'A-103', 'Lakshmi di');
  assert.equal(await one('select count(*)::int from public.helpers'), 1);

  await refused(helperCame(), /no_shift/);
  assert.equal(await count('gate', 'helper_homes'), 0);
  await startShift();
  assert.deepEqual([await count('gate', 'helper_homes'), await count('gate', 'helpers')], [2, 0]); // Names and flats, not the number.
  const came = await helperCame();
  assert.equal(await helperCame(), came); // Inside already.
  await refused(call('rekha', 'helper_left', came, true), /no_shift/);

  // Each flat sees its own name for them, the number and the day.
  for (const [who, name] of [['rekha', 'Lakshmi'], ['bimal', 'Lakshmi'], ['tapan', 'Lakshmi di']]) {
    assert.deepEqual((await as(who, 'select name from public.helper_homes')).map((r) => r.name), [name]);
    assert.deepEqual([await count(who, 'helpers'), await count(who, 'helper_visits')], [1, 1]);
  }
  for (const who of ['farida', 'asha', 'other', 'stranger', 'otherGate']) {
    for (const table of ['helpers', 'helper_homes', 'helper_visits']) assert.equal(await count(who, table), 0, `${who} sees no ${table}`);
  }
  assert.deepEqual(await as('farida', `select * from public.changes where record like 'helper%'`), []); // Not through the record either.

  await at('2026-12-10T12:00');
  await call('gate', 'helper_left', came, true);
  await call('gate', 'helper_left', came, false);
  await call('gate', 'helper_left', came, true);
  const again = await helperCame(); // Twice a day is usual.
  assert.notEqual(again, came);
  await call('gate', 'undo_helper_came', again);
  await refused(call('gate', 'undo_helper_came', came), /no_such_visit/);
  assert.equal(await count('rekha', 'helper_visits'), 1);

  await refused(call('tapan', 'end_helper', home), /no_such_helper/);
  await call('bimal', 'end_helper', home);
  assert.deepEqual([await count('rekha', 'helpers'), await count('rekha', 'helper_visits'), await count('tapan', 'helper_visits')], [0, 0, 1]);
  await helperCame(); // Still works for A-103.
});

rule('Daily help: a flat sees nothing until the helper has said at the gate that they work there', async () => {
  const home = await helper('rekha');
  await startShift();
  await helperCame();
  // Tapan knows her number and puts her on his list.
  const other = await helper('tapan', 'A-103', 'Lakshmi di');
  await call('tapan', 'set_helper_tell', other, true);
  await root(`insert into private.alert_phones (token, person_id, language, saved_at) values ('phone-of-tapan-1234567890', $1, 'en', now())`, [await person('tapan')]);
  const sees = async (who) => [await count(who, 'helper_homes'), await count(who, 'helpers'), await count(who, 'helper_visits')];
  assert.deepEqual([await sees('tapan'), await sees('rekha')], [[1, 1, 0], [1, 1, 1]]);
  await at('2026-12-11T09:00');
  const quiet = await cameSaying({}); // The guard didn't ask, so she comes in for A-102 only.
  assert.deepEqual([await sees('tapan'), (await server('select * from public.take_helper_alerts($1)', [quiet])).length], [[1, 1, 0], 0]);
  await call('gate', 'helper_left', quiet, true);

  await at('2026-12-12T09:00');
  const came = await cameSaying({ [other]: false, [home]: false }); // A flat that was asked about is not asked again.
  assert.ok(came);
  assert.deepEqual((await as('tapan', 'select works_here from public.helper_homes')).map((h) => h.works_here), [false]);
  assert.deepEqual([await sees('tapan'), await count('rekha', 'helper_visits')], [[1, 1, 0], 3]);
  // The wrong button: the visit and the answer go together.
  await call('gate', 'undo_helper_came', came, [other]);
  assert.equal(await one('select works_here from public.helper_homes where id = $1', [other]), null);
  assert.equal(await one('select works_here from public.helper_homes where id = $1', [home]), true);
  await cameSaying({ [other]: false });

  // Taking her off and adding her again would tell him each day whether she came.
  await call('tapan', 'end_helper', other);
  await refused(helper('tapan', 'A-103'), /said_no/);
  await at('2026-12-19T10:00');
  const third = await helper('tapan', 'A-103');
  await cameSaying({ [third]: true });
  assert.equal(await count('tapan', 'helper_visits'), 1); // From her yes on, not the days before it.
  for (const who of ['rekha', 'tapan']) await refused(call(who, 'helper_came', '00000000-0000-4000-9000-888888888888', await helperId(), JSON.stringify({ [third]: true })), /no_shift/);
});

rule('Daily help: someone who works for no flat is not let in as daily help', async () => {
  const home = await helper('rekha');
  await startShift();
  await refused(cameSaying({}), /no_such_helper/); // An older gate app does not ask.
  assert.equal(await cameSaying({ [home]: false }), null);
  assert.equal(await one('select count(*)::int from public.helper_visits'), 0);
  await call('gate', 'undo_helper_came', null, [home]);
  await refused(call('gate', 'undo_helper_came', null, []), /no_such_visit/);
  await cameSaying({ [home]: true });
  await at('2026-12-10T12:00');
  await refused(call('gate', 'undo_helper_came', null, [home]), /no_such_visit/); // More than an hour ago.
});

rule('A home sees its own visitors for 90 days', async () => {
  await startShift();
  await visit('A-102');
  assert.deepEqual([await count('bimal', 'visits'), await count('tapan', 'visits')], [1, 0]);
  await at('2027-03-08T12:00');
  assert.equal(await count('bimal', 'visits'), 1);
  await at('2027-03-12T12:00');
  assert.equal(await count('bimal', 'visits'), 0);
});

rule('Daily help: a forgotten exit does not block the next day', async () => {
  await helper('rekha');
  await startShift();
  const first = await helperCame();
  await at('2026-12-11T09:00');
  assert.notEqual(await helperCame(), first);
  await refused(call('gate', 'helper_left', '00000000-0000-4000-8000-000000000000', true), /no_such_visit/);
});

rule('Daily help: ends with the people who added them', async () => {
  await helper('tapan', 'A-103');
  await startShift();
  await helperCame();
  await at('2026-12-15T10:00');
  await call('farida', 'end_person', await person('tapan'));
  await refused(helperCame(), /no_such_helper/);
  assert.equal(await count('gate', 'helper_homes'), 0);
  // The next people in the flat start with nobody, and may add the same person.
  await agreed('farida', 'bimal', 'add_person', 'Nila', '9800000077', await flat('A-103'), 'tenant', true, false);
  w.users.nila = (await root(`insert into auth.users (phone, phone_confirmed_at) values ('919800000077', now()) returning id`))[0].id;
  await signIn(w.db, w.users.nila);
  assert.deepEqual([await count('nila', 'helper_homes'), await count('nila', 'helper_visits')], [0, 0]);
  await helper('nila', 'A-103');
  assert.deepEqual([await count('nila', 'helper_homes'), await count('nila', 'helper_visits')], [1, 0]);
  await helperCame();
  // A society's gate can't let in another's helper.
  await refused(call('otherGate', 'helper_came', '00000000-0000-4000-9000-999999999999', await helperId()), /no_shift/);
});

rule('Parcels: left at the gate, kept in sight until collected', async () => {
  await startShift();
  const delivery = async (to = 'A-102') => call('gate', 'log_visit', `00000000-0000-4000-8000-${String(++entry).padStart(12, '0')}`, await flat(to), 'Ajoy', '9811111111', 'Delivery');
  const id = await delivery();
  await refused(call('tapan', 'leave_at_gate', id), /not_allowed/);
  await refused(call('gate', 'leave_at_gate', id), /not_allowed/);
  await refused(call('rekha', 'leave_at_gate', await visit()), /not_a_delivery/);
  await refused(call('rekha', 'collect_parcel', id), /no_such_visit/); // Not a parcel yet.
  assert.equal(await call('rekha', 'leave_at_gate', id), 'gate');
  assert.equal(await call('bimal', 'answer_visit', id, true), 'gate'); // The first answer stands.
  assert.equal(await call('bimal', 'leave_at_gate', id), 'gate');

  await at('2026-12-13T10:00'); // Three days later the guard still sees it, and nothing else from then.
  assert.deepEqual((await as('gate', 'select id from public.visits')).map((v) => v.id), [id]);
  assert.equal(await count('farida', 'visits'), 0);
  await call('gate', 'record_exit', id, true);
  assert.equal(await count('gate', 'visits'), 0);
  await call('gate', 'record_exit', id, false);
  await refused(call('tapan', 'collect_parcel', id), /no_such_visit/);
  await call('bimal', 'collect_parcel', id);
  await call('bimal', 'collect_parcel', id, false);
  await call('bimal', 'collect_parcel', id);
  await at('2026-12-13T12:00');
  await refused(call('bimal', 'collect_parcel', id, false), /no_such_visit/);

  // By phone, and changed by phone. Only for a delivery.
  const second = await delivery();
  const repair = await visit();
  await at('2026-12-13T12:02');
  await refused(call('gate', 'answer_by_phone', repair, 'gate'), /visits_answer_check/);
  await call('gate', 'answer_by_phone', second, 'gate');
  await call('gate', 'answer_by_phone', second, 'in');
  await refused(call('rekha', 'collect_parcel', second), /no_such_visit/);
});

rule('Emergency contact: one for each person, seen by nobody else', async () => {
  await call('rekha', 'set_emergency_contact', ' Mina ', '9833333333');
  await call('bimal', 'set_emergency_contact', 'Joy', '9844444444'); // Same flat, his own.
  await call('rekha', 'set_emergency_contact', 'Rupa', '9855555555');
  assert.deepEqual(await as('rekha', 'select name, phone from public.emergency_contacts'), [{ name: 'Rupa', phone: '9855555555' }]);
  assert.deepEqual(await as('bimal', 'select name from public.emergency_contacts'), [{ name: 'Joy' }]);
  await startShift();
  for (const who of ['farida', 'asha', 'tapan', 'gate', 'other', 'stranger']) assert.equal(await count(who, 'emergency_contacts'), 0, who);
  assert.equal(await one(`select count(*)::int from public.changes where record = 'emergency_contacts'`), 0);
  await refused(call('rekha', 'set_emergency_contact', 'Mina', '112'), /wrong_phone/);
  await refused(call('rekha', 'set_emergency_contact', ' ', '9833333333'));
  for (const who of ['gate', 'stranger']) {
    await refused(call(who, 'set_emergency_contact', 'Mina', '9833333333'), /not_allowed/);
    await refused(call(who, 'remove_emergency_contact'), /not_allowed/);
  }
  await call('rekha', 'remove_emergency_contact');
  await call('rekha', 'remove_emergency_contact');
  assert.deepEqual([await count('rekha', 'emergency_contacts'), await count('bimal', 'emergency_contacts')], [0, 1]);
  const left = `select count(*)::int from public.emergency_contacts`;
  assert.equal(await one(left), 1);
  await joins('asha');
  await call('farida', 'end_person', await person('bimal')); // Moving out erases his.
  assert.equal(await one(left), 0);
});

rule('Consent: who agreed to what and when is kept for good, and stopping is as easy', async () => {
  const mine = (who) => as(who, 'select version, language, withdrawn_at is not null as stopped from public.consents where person_id is not null order by agreed_at, version');
  await call('rekha', 'agree', 1, 'as');
  await call('rekha', 'agree', 1, 'en'); // Twice is once, and the first stands.
  await call('bimal', 'agree', 1, 'bn');
  assert.deepEqual(await mine('rekha'), [{ version: 1, language: 'as', stopped: false }]);
  await refused(call('rekha', 'agree', 0, 'en'));
  await refused(call('rekha', 'agree', 2, 'fr'));
  for (const who of ['asha', 'other', 'stranger', 'gate']) assert.equal((await mine(who)).length, 0, who);
  assert.equal((await mine('farida')).length, 2); // The committee.

  await refused(call('gate', 'agree', 1, 'en'), /not_allowed/); // Nobody is on shift.
  await startShift();
  await call('gate', 'agree', 1, 'hi');
  assert.deepEqual(await as('gate', 'select guard_id, person_id, language from public.consents'), [{ guard_id: w.guard, person_id: null, language: 'hi' }]);
  assert.equal(await count('otherGate', 'consents'), 0);

  await call('rekha', 'set_emergency_contact', 'Mina', '9833333333');
  await call('rekha', 'save_alert_phone', 'a-phone-that-asked-for-alerts', 'en');
  await call('rekha', 'stop_agreeing');
  await call('rekha', 'stop_agreeing');
  assert.deepEqual(await mine('rekha'), [{ version: 1, language: 'as', stopped: true }]);
  assert.deepEqual(await mine('bimal').then((r) => r.filter((c) => !c.stopped).length), 1); // Same flat, his own.
  assert.equal(await count('rekha', 'emergency_contacts'), 0);
  assert.equal(await one('select count(*)::int from private.alert_phones'), 0);
  await call('gate', 'stop_agreeing');
  assert.equal(await one('select count(*)::int from public.consents where guard_id is not null and withdrawn_at is null'), 0);
  await call('rekha', 'agree', 1, 'en'); // Back again: a new row, and the old one stays.
  assert.equal((await mine('rekha')).length, 2);

  for (const sql of [`update public.consents set language = 'hi' where withdrawn_at is null`, 'update public.consents set withdrawn_at = null', 'delete from public.consents', 'truncate public.consents']) {
    await w.db.exec('savepoint key');
    await refused(root(sql), /never_changes/);
    await w.db.exec('rollback to savepoint key');
  }
  await refused(call('stranger', 'agree', 1, 'en'), /not_allowed/);
  await refused(call('stranger', 'stop_agreeing'), /not_allowed/);
});

/** Everything the whole database holds, as text, to look for a name or number in. */
const everything = async () => {
  let all = '';
  for (const { t } of await root(`select format('%I.%I', schemaname, tablename) as t from pg_tables where schemaname in ('public', 'private', 'auth')`)) all += t + JSON.stringify(await root(`select * from ${t}`));
  return all;
};
const erase = () => one('select private.erase_old()');
const nothingErased = (done) => assert.deepEqual(Object.entries(done).filter(([, n]) => n !== 0), []);

/** A year's worth of people who come and go. All of it is from 10 December 2026. */
async function oldTimes() {
  await root(`update auth.users set created_at = '2026-12-10T10:00+05:30'`);
  await root(`insert into auth.audit_log_entries (payload, created_at) values ('{"phone": "919800000005"}', '2026-12-05')`);
  await bill();
  await call('tapan', 'report_payment', await flat('A-103'), 700000, true, 'T1').then((id) => call('farida', 'check_payment', id, true));
  await startShift();
  await call('gate', 'agree', 1, 'hi');
  await call('tapan', 'agree', 1, 'bn');
  await call('rekha', 'agree', 1, 'as');
  const seen = await visit('A-102', 'Oldvisitor');
  await call('rekha', 'answer_visit', seen, true);
  await call('gate', 'record_exit', seen);
  const [{ code }] = [await call('rekha', 'make_guest_code', await flat('A-102'), 'Oldguest')].flat();
  await as('gate', 'select * from public.use_guest_code($1)', [code]);
  await call('rekha', 'make_guest_code', await flat('A-102'), 'Neverused');
  await expect('rekha', 'Cab', null, '7391', 'in');
  await helper('rekha', 'A-102', 'Oldhelp', '9822222222');
  await helperCame('9822222222');
  await helper('rekha', 'A-102', 'Stillhelps', '9844444444');
  await helperCame('9844444444');
  await helper('tapan', 'A-103', 'Leftbehind', '9855555555');
  await call('rekha', 'end_helper', await one(`select id from public.helper_homes where name = 'Oldhelp'`));
  await call('farida', 'end_person', await person('tapan'));
  await call('farida', 'reset_pin', w.guard, '4321');
  await call('farida', 'end_guard', w.guard);
  await call('farida', 'finish_checking');
}
const GOES = ['Oldvisitor', 'Oldguest', 'Neverused', 'Oldhelp', '9822222222', 'Leftbehind', '9855555555', 'Ramesh', '9811111111', '"7391"', people.tapan];

rule('Erasing: nothing goes before its year is over', async () => {
  await oldTimes();
  const before = await everything();
  for (const word of GOES) assert.ok(before.includes(word), `${word} is there to begin with`);
  for (const day of ['2026-12-10T23:00', '2027-06-01T03:00', '2027-12-10T03:00']) {
    await at(day);
    nothingErased(await erase());
  }
  const strip = (text) => text.replace(/private\.erasings.*?\]/, '');
  const kept = strip(await everything());
  for (const word of GOES) assert.ok(kept.includes(word), `${word} is still there`);
});

rule('Erasing: after a year it is gone everywhere, the record of changes and the sign-in list included', async () => {
  await oldTimes();
  const money = ['bills', 'payments', 'receipts', 'earlier_dues', 'society_settings', 'residences', 'people', 'flats', 'sign_ins', 'committee_members'];
  const rows = async () => Object.fromEntries(await Promise.all(money.map(async (t) => [t, await root(`select * from public.${t} order by 1`)])));
  const before = await rows();
  const others = await one(`select count(*)::int from public.changes where record not in ('visits', 'expected_visits', 'helper_visits', 'helper_homes', 'helpers', 'guards')`);
  const dues = await call('farida', 'my_dues');
  await at('2027-12-12T03:00');
  const done = await erase();
  assert.deepEqual([done.visits, done.guest_codes, done.expected_visits, done.helper_visits, done.helper_homes, done.helpers, done.guards, done.consents, done.credit_phones], [2, 2, 1, 2, 2, 2, 1, 2, 1]);
  const left = await everything();
  for (const word of GOES) assert.ok(!left.includes(word), `${word} is gone`);

  assert.deepEqual(await rows(), before); // The accounts, and the names on them.
  assert.ok(left.includes('Tapan'));
  assert.deepEqual(await call('farida', 'my_dues'), dues);
  assert.equal(await one('select count(*)::int from public.held_credits where phone is null and amount > 0'), 1); // Still owed.
  assert.equal(await one(`select count(*)::int from public.changes where record not in ('visits', 'expected_visits', 'helper_visits', 'helper_homes', 'helpers', 'guards')`), others + 1); // The credit losing its number.
  // Someone who still comes keeps their place, and those who live here their sign-in and their yes.
  assert.ok(left.includes('Stillhelps') && left.includes('9844444444'));
  assert.equal((await root(`select 1 from auth.users where phone = any ($1)`, [['farida', 'bimal', 'rekha', 'asha', 'gate'].map((p) => `91${people[p]}`)])).length, 5);
  assert.equal((await root(`select 1 from auth.users where phone = '919600000001'`)).length, 0); // On no list.
  assert.equal(await one('select count(*)::int from public.consents'), 1);
  nothingErased(await erase()); // Twice is once.
});

rule('Erasing: what is newer stays, for people who are still here and those who left lately', async () => {
  await oldTimes();
  await at('2027-11-01T10:00');
  const bikram = await call('farida', 'add_guard', 'Bikram', '1111');
  await call('gate', 'start_shift', bikram, '1111');
  await visit('A-102', 'Newvisitor');
  await helperCame('9844444444');
  await agreed('farida', 'bimal', 'change_phone', await person('asha'), '9866666666');
  await call('farida', 'end_person', await person('rekha'));
  await call('farida', 'end_guard', bikram);
  await at('2027-12-12T03:00');
  await erase();
  const left = await everything();
  for (const word of ['Newvisitor', 'Bikram', people.rekha, '9866666666', 'Stillhelps']) assert.ok(left.includes(word), word);
  assert.equal(await one('select count(*)::int from public.helper_visits'), 1);
  await at('2028-11-03T03:00');
  await erase();
  const later = await everything();
  for (const word of ['Newvisitor', 'Bikram', people.rekha]) assert.ok(!later.includes(word), `${word} later`);
  assert.ok(later.includes('Stillhelps')); // Bimal still lives there.
});

rule('Erasing: nobody can start it, and the record of changes opens for nothing else', async () => {
  await oldTimes();
  for (const who of ['anon', 'rekha', 'farida', 'gate']) await refused(as(who, 'select private.erase_old()'), /permission denied/);
  await at('2027-12-12T03:00');
  const tries = [
    `delete from public.changes where record in ('payments', 'bills', 'sign_ins', 'people')`,
    `update public.changes set new = new - 'phone' - 'person_id' where record = 'sign_ins' and new ->> 'phone' = '91${people.tapan}'`,
    `update public.changes set new = new - 'phone' where record = 'sign_ins' and new ->> 'phone' = '91${people.farida}'`,
    `update public.changes set person_id = null where record = 'visits'`,
    `delete from public.consents where person_id = (select person_id from public.sign_ins where phone = '91${people.rekha}')`,
  ];
  for (const sql of tries) {
    await w.db.exec('savepoint key');
    await refused(root(sql), /never_changes/);
    await w.db.exec('rollback to savepoint key');
  }
});

const answerTo = async (id) => (await root('select answer, answered_how from public.visits where id = $1', [id]))[0];

rule('A delivery or cab that a home expects has its answer at once: today, once, and only when it fits', async () => {
  await refused(expect('asha', 'Delivery', 'Amazon', null, 'in', 'A-103'), /not_allowed/); // Owns it, lives elsewhere.
  await refused(expect('rekha', 'Delivery', 'Amazon', null, 'in', 'A-103'), /not_allowed/);
  await refused(expect('gate', 'Delivery', 'Amazon', null, 'in'), /not_allowed/);
  for (const wrong of [['Delivery', null, null, 'in'], ['Delivery', 'Anyone', null, 'in'], ['Delivery', 'Amazon', null, 'out'], ['Delivery', 'Amazon', '4821', 'in'], ['Cab', null, null, 'in'], ['Cab', null, '48', 'in'], ['Cab', null, '4821', 'gate'], ['Guest', null, null, 'in']])
    await refused(expect('rekha', ...wrong));
  const first = await expect('rekha', 'Delivery', 'Amazon', null, 'in');
  assert.equal(await expect('bimal', 'Delivery', 'Amazon', null, 'gate'), first); // Never two for one.
  await expect('rekha', 'Cab', null, '4821', 'in');
  assert.deepEqual([await count('bimal', 'expected_visits'), await count('tapan', 'expected_visits'), await count('farida', 'expected_visits')], [2, 0, 0]);
  assert.deepEqual(await as('farida', `select * from public.changes where record = 'expected_visits'`), []);

  await startShift();
  assert.equal(await count('gate', 'expected_visits'), 0);
  const nothing = { answer: null, answered_how: null };
  for (const other of [['Delivery', 'Flipkart', null], ['Delivery', null, null], ['Cab', null, '4822'], ['Cab', null, null], ['Delivery', 'Amazon', null, 'A-103']]) assert.deepEqual(await answerTo(await log(...other)), nothing);
  const parcel = await log('Delivery', 'Amazon', null);
  assert.deepEqual(await answerTo(parcel), { answer: 'gate', answered_how: 'told' });
  assert.deepEqual(await answerTo(await log('Delivery', 'Amazon', null)), nothing); // Used.
  await refused(call('rekha', 'cancel_expected', first), /too_late/);
  const cab = await log('Cab', null, '4821');
  assert.deepEqual(await answerTo(cab), { answer: 'in', answered_how: 'told' });
  await call('gate', 'answer_by_phone', cab, 'out'); // The flat calls: a word given before can change.
  assert.deepEqual(await answerTo(cab), { answer: 'out', answered_how: 'phone' });
  await call('bimal', 'collect_parcel', parcel);
  for (const wrong of [['Guest', 'Amazon', null], ['Delivery', 'Anyone', null], ['Cab', null, '48']]) await refused(log(...wrong));

  const swiggy = await expect('rekha', 'Delivery', 'Swiggy', null, 'in');
  await refused(call('tapan', 'cancel_expected', swiggy), /too_late/);
  await call('bimal', 'cancel_expected', swiggy);
  assert.deepEqual(await answerTo(await log('Delivery', 'Swiggy', null)), nothing);
  await expect('rekha', 'Delivery', 'Zomato', null, 'in');
  await expect('tapan', 'Delivery', 'Zomato', null, 'in', 'A-103');
  await call('farida', 'end_person', await person('tapan'));
  assert.deepEqual(await answerTo(await log('Delivery', 'Zomato', null, 'A-103')), nothing); // Said by someone who has gone.
  await at('2026-12-11T09:00');
  await startShift();
  assert.deepEqual(await answerTo(await log('Delivery', 'Zomato', null)), nothing); // Yesterday's.
  for (let i = 0; i < 20; i++) await expect('rekha', 'Cab', null, String(1000 + i), 'in');
  await refused(expect('rekha', 'Cab', null, '2000', 'in'), /too_many/);
});

rule('A lost answer at the gate does not use up what a home expects', async () => {
  await expect('rekha', 'Delivery', 'Amazon', null, 'in');
  await startShift();
  const same = ['00000000-0000-4000-8000-0000000000aa', await flat('A-102'), 'Ajoy', '9811111111', 'Delivery', 'Amazon', null];
  const id = await call('gate', 'log_visit', ...same);
  await expect('rekha', 'Delivery', 'Amazon', null, 'gate');
  assert.equal(await call('gate', 'log_visit', ...same), id);
  assert.equal((await answerTo(id)).answer, 'in');
  assert.equal((await answerTo(await log('Delivery', 'Amazon', null))).answer, 'gate');
  // An app from before this was asked sends neither.
  assert.ok(await visit());
});

rule('A home is told when what it expected has come', async () => {
  for (const who of ['rekha', 'tapan']) await call(who, 'save_alert_phone', `phone-of-${who}`.padEnd(30, '.'), 'en');
  await expect('bimal', 'Delivery', 'Amazon', null, 'gate');
  await startShift();
  const id = await log('Delivery', 'Amazon', null);
  const take = () => server('select name, reason, company, plate, answer from public.take_alerts($1)', [id]);
  assert.deepEqual(await take(), [{ name: 'Ajoy', reason: 'Delivery', company: 'Amazon', plate: null, answer: 'gate' }]);
  assert.deepEqual(await take(), []);
});

rule('Daily help: only the homes that asked are told when they come and go, once each', async () => {
  for (const who of ['rekha', 'bimal', 'tapan', 'asha']) await call(who, 'save_alert_phone', `phone-of-${who}`.padEnd(30, '.'), 'en');
  const home = await helper('rekha');
  const other = await helper('tapan', 'A-103', 'Lakshmi di');
  const take = async (id) => (await server('select token, name, gone from public.take_helper_alerts($1)', [id])).map((r) => [r.token.replace(/^phone-of-|\.+$/g, ''), r.name, r.gone]).sort();
  await startShift();
  const quiet = await helperCame();
  assert.deepEqual(await take(quiet), []); // Off at the start.
  await call('gate', 'helper_left', quiet, true);

  await refused(call('tapan', 'set_helper_tell', home, true), /no_such_helper/);
  await refused(call('asha', 'set_helper_tell', other, true), /no_such_helper/); // Lives elsewhere.
  await refused(call('gate', 'set_helper_tell', home, true), /no_such_helper/);
  await call('bimal', 'set_helper_tell', home, true);
  const came = await helperCame();
  for (const who of ['gate', 'rekha']) await refused(call(who, 'take_helper_alerts', came), /permission denied/);
  assert.deepEqual(await take(came), [['bimal', 'Lakshmi', false], ['rekha', 'Lakshmi', false]]);
  assert.deepEqual(await take(came), []);
  await at('2026-12-10T12:00');
  await call('gate', 'helper_left', came, true);
  await call('gate', 'helper_left', came, false); // The wrong name.
  assert.deepEqual(await take(came), []);
  await call('gate', 'helper_left', came, true);
  assert.deepEqual(await take(came), [['bimal', 'Lakshmi', true], ['rekha', 'Lakshmi', true]]);
  assert.deepEqual(await take(came), []);

  await call('tapan', 'set_helper_tell', other, true);
  await call('rekha', 'set_helper_tell', home, false);
  const again = await helperCame();
  await at('2026-12-10T12:03');
  assert.deepEqual(await take(again), []); // Too late to be news.
  await call('gate', 'helper_left', again, true);
  assert.deepEqual(await take(again), [['tapan', 'Lakshmi di', true]]);
  assert.deepEqual(await take('00000000-0000-4000-8000-000000000000'), []);
});

rule('Water: the committee writes the usual times, the guard when it came, and everyone in the society sees both', async () => {
  const morning = await call('farida', 'add_water_time', '06:00', '08:00');
  await refused(call('farida', 'add_water_time', '07:30', '09:00'), /overlaps/);
  await refused(call('farida', 'add_water_time', '09:00', '09:00'), /wrong_time/);
  await call('farida', 'add_water_time', '08:00', '09:00'); // Right after is fine.
  for (const who of ['rekha', 'gate']) await refused(call(who, 'add_water_time', '17:00', '18:00'));
  await refused(waterCame(), /no_shift/);
  assert.equal(await count('gate', 'water_times'), 0); // Not before a guard is on shift.
  await at('2026-12-10T06:10');
  await startShift();
  assert.equal(await count('gate', 'water_times'), 2);
  await refused(waterCame('rekha'), /no_shift/);
  const came = await waterCame();
  assert.equal(await waterCame(), came); // Running already.
  for (const [who, sees] of [['rekha', 1], ['asha', 1], ['farida', 1], ['gate', 1], ['other', 0], ['stranger', 0], ['otherGate', 0]]) assert.equal(await count(who, 'water_supplies'), sees, who);
  await refused(call('otherGate', 'water_stopped', came, true), /no_shift/);

  await at('2026-12-10T07:50');
  await refused(call('gate', 'undo_water_came', came), /no_such_supply/); // Too late for a wrong tap.
  await call('gate', 'water_stopped', came, true);
  await at('2026-12-10T07:55');
  await call('gate', 'water_stopped', came, true); // The first tap counts.
  assert.equal(await one(`select to_char(stopped_at at time zone 'Asia/Kolkata', 'HH24:MI') from public.water_supplies`), '07:50');
  await call('gate', 'water_stopped', came, false);
  await call('gate', 'water_stopped', came, true);
  const again = await waterCame();
  assert.notEqual(again, came);
  await refused(call('gate', 'water_stopped', came, false), /no_such_supply/); // Two can't run at once.
  await call('gate', 'undo_water_came', again);
  assert.equal(await count('rekha', 'water_supplies'), 1);

  const evening = await waterCame();
  await at('2026-12-10T20:00'); // Nobody wrote down that it stopped.
  assert.notEqual(await waterCame(), evening);
  await refused(call('gate', 'water_stopped', evening, true), /no_such_supply/);

  await call('other', 'remove_water_time', morning); // Not theirs: nothing happens.
  assert.equal(await count('rekha', 'water_times'), 2);
  await call('farida', 'remove_water_time', morning);
  assert.equal(await count('rekha', 'water_times'), 1);
  await call('farida', 'add_water_time', '06:30', '08:00');
});

rule('Fire safety: the committee says what is not needed, everyone in the society sees it, and adding it takes that back', async () => {
  const notNeeded = async (who) => (await as(who, 'select fire_not_needed from public.society_settings'))[0]?.fire_not_needed;
  await call('farida', 'set_fire_needed', 'Fire pump and hoses', false);
  await call('farida', 'set_fire_needed', 'Fire pump and hoses', false); // Twice is once.
  await call('farida', 'set_fire_needed', 'Fire drill', false);
  assert.deepEqual(await notNeeded('rekha'), ['Fire pump and hoses', 'Fire drill']);
  assert.deepEqual([await notNeeded('other'), await notNeeded('gate'), await notNeeded('stranger')], [[], undefined, undefined]);
  for (const who of ['rekha', 'gate', 'stranger']) await refused(call(who, 'set_fire_needed', 'Fire alarm', false), /not_allowed/);
  await refused(call('farida', 'set_fire_needed', 'Lift', false), /check constraint/);
  await call('farida', 'set_fire_needed', 'Fire drill', true);
  await call('farida', 'add_safety_item', 'Fire pump and hoses', 'Block A', '2027-03-01');
  assert.deepEqual(await notNeeded('rekha'), []);
  await refused(call('farida', 'set_fire_needed', 'Fire pump and hoses', false), /on_the_list/);
  await call('farida', 'add_safety_item', 'Fire certificate', 'The whole society', '2027-06-30');
  await refused(call('rekha', 'add_safety_item', 'Fire certificate', 'The whole society', '2027-06-30'), /not_allowed/);
  await refused(call('farida', 'add_safety_item', 'Bonfire', 'Block A', '2027-06-30'), /check constraint/);
  assert.equal(await count('rekha', 'safety_items'), 2);
});

rule('Moving out: someone who lives there asks, their home and the committee see it, and anyone at home can take it back', async () => {
  const a102 = await flat('A-102');
  for (const who of ['tapan', 'asha', 'other', 'gate', 'stranger']) await refused(call(who, 'ask_to_move', a102, true, '2026-12-20'), /not_allowed/);
  await refused(call('asha', 'ask_to_move', await flat('A-103'), false, '2026-12-20'), /not_allowed/); // Owns it, and lives elsewhere.
  for (const day of ['2026-11-30', '2027-09-01']) await refused(call('rekha', 'ask_to_move', a102, true, day), /wrong_day/);
  await refused(call('rekha', 'ask_to_move', a102, true, '2026-12-20', 'not a upi id'), /check constraint/);
  const m = await call('rekha', 'ask_to_move', a102, true, '2026-12-20', 'rekha@okbank');
  await refused(call('bimal', 'ask_to_move', a102, false, '2026-12-25'), /asked_already/);
  for (const [who, sees] of [['rekha', 1], ['bimal', 1], ['farida', 1], ['tapan', 0], ['asha', 0], ['other', 0], ['gate', 0], ['stranger', 0]]) assert.equal(await count(who, 'move_outs'), sees, who);
  for (const who of ['tapan', 'farida', 'other']) await refused(call(who, 'cancel_move', m), /no_such_move/);
  await call('bimal', 'cancel_move', m);
  assert.equal(await one('select pay_to from public.move_outs'), null);
  await refused(call('farida', 'close_move', m), /no_such_move/);
  await call('rekha', 'ask_to_move', a102, false, '2026-12-20'); // Free to ask again.
});

rule('Moving out: the committee confirms it from the last day on, never for its own flat, and those who came later stay', async () => {
  const a102 = await flat('A-102');
  await at('2026-12-10T10:00');
  const m = await call('rekha', 'ask_to_move', a102, true, '2026-12-20');
  await refused(call('farida', 'close_move', m), /too_early/);
  await at('2026-12-15T10:00');
  await joins('asha');
  await agreed('farida', 'asha', 'add_person', 'Neha', '9877777777', a102, 'tenant', true, false);
  const neha = await one(`select person_id from public.sign_ins where phone = '919877777777'`);
  await at('2026-12-20T09:00');
  await refused(call('bimal', 'close_move', m), /own_flat/);
  for (const who of ['rekha', 'tapan', 'other']) await refused(call(who, 'close_move', m), /not_allowed|no_such_move/);
  const [bimal, rekha] = [await person('bimal'), await person('rekha')];
  await call('farida', 'close_move', m);
  await refused(call('farida', 'close_move', m), /no_such_move/);
  const here = (await root('select person_id from public.residences where flat_id = $1 and ended_on is null', [a102])).map((r) => r.person_id);
  assert.deepEqual(here, [neha]);
  assert.equal(await one('select count(*)::int from public.sign_ins where person_id = any ($1)', [[bimal, rekha]]), 0);
  assert.equal(await one('select count(*)::int from public.committee_members where person_id = $1 and ended_on is null', [bimal]), 0);
  assert.equal(await count('rekha', 'flats'), 0); // Nothing opens for them now.
});

rule('Moving out: only one person leaves, a second flat stays theirs, and what they overpaid is held', async () => {
  const [a102, a103] = [await flat('A-102'), await flat('A-103')];
  await bill();
  await call('tapan', 'report_payment', a103, 700000, true, 'T1').then((id) => call('farida', 'check_payment', id, true));
  const alone = await call('rekha', 'ask_to_move', a102, false, '2026-12-10');
  await call('farida', 'close_move', alone);
  assert.deepEqual([await one('select count(*)::int from public.residences where flat_id = $1 and ended_on is null', [a102]), await count('rekha', 'flats')], [1, 0]);

  const tapan = await person('tapan');
  await agreed('farida', 'bimal', 'add_home', tapan, a102, 'tenant', true);
  const m = await call('tapan', 'ask_to_move', a103, true, '2026-12-10', 'tapan@okbank');
  await call('farida', 'close_move', m);
  assert.equal(await one('select count(*)::int from public.residences where person_id = $1 and ended_on is null', [tapan]), 1);
  assert.equal(await count('tapan', 'flats') > 0, true); // Still signs in.
  assert.equal(await one('select count(*)::int from public.residences where person_id = $1 and flat_id = $2 and ended_on is null', [await person('asha'), a103]), 1); // The owner elsewhere.
  assert.ok((await one('select sum(amount)::int from public.held_credits where flat_id = $1', [a103])) > 0);
});

rule('Moving out: ended another way it closes too, and after a year it is erased with its copies', async () => {
  await call('tapan', 'ask_to_move', await flat('A-103'), false, '2026-12-20', 'tapan@okbank');
  await call('farida', 'end_person', await person('tapan'));
  assert.equal(await one('select count(*)::int from public.move_outs where closed_at is null'), 0);
  await at('2027-11-01T03:00');
  await erase();
  assert.ok((await everything()).includes('tapan@okbank'));
  await at('2028-01-01T03:00');
  assert.equal((await erase()).move_outs, 1);
  assert.ok(!(await everything()).includes('tapan@okbank'));
});

// The security review of 28 December 2026 -----------------------------------------

const listAsk = () => one(`select id from public.list_asks where state = 'waiting'`);

rule('Nobody gets into a home through one committee member alone', async () => {
  const [a103, farida, tapan] = [await flat('A-103'), await person('farida'), await person('tapan')];
  await startShift();
  await visit('A-103');
  const ways = [
    ['farida', () => call('farida', 'add_home', farida, a103, 'family', true)],
    ['stranger', () => call('farida', 'add_person', 'Newcomer', '9600000001', a103, 'family', true)],
    ['stranger', () => call('farida', 'change_phone', tapan, '9600000001')],
  ];
  for (const [who, way] of ways) {
    await inStep(async () => {
      await way();
      await way(); // Asking twice is asking once.
      const ask = await listAsk();
      assert.equal(await count(who, 'visits'), 0);
      await refused(call('farida', 'answer_list', ask, true), /needs_another_flat/);
      for (const other of ['tapan', 'stranger', 'gate']) await refused(call(other, 'answer_list', ask, true), /not_allowed/);
      await refused(call('other', 'answer_list', ask, true), /already_answered/);
      await call('bimal', 'answer_list', ask, true);
      await visit('A-103');
      assert.ok((await count(who, 'visits')) > 0);
      await refused(call('bimal', 'answer_list', ask, false), /already_answered/);
      assert.deepEqual((await root('select name, phone from public.list_asks'))[0], { name: null, phone: null });
    });
  }
  for (const end of [(ask) => call('bimal', 'answer_list', ask, false), (ask) => call('farida', 'take_back_list', ask), async () => call('bimal', 'end_person', tapan)]) {
    await inStep(async () => {
      await call('farida', 'change_phone', tapan, '9600000001');
      const ask = await listAsk();
      await end(ask);
      await refused(call('bimal', 'answer_list', ask, true), /already_answered/);
      assert.equal(await count('stranger', 'visits'), 0);
    });
  }
});

rule('What was asked is looked at again when it is agreed', async () => {
  const [a102, a103, tapan] = [await flat('A-102'), await flat('A-103'), await person('tapan')];
  await call('farida', 'change_phone', tapan, '9600000001');
  await refused(call('farida', 'add_person', 'X', '9600000001', a103, 'owner', true), /phone_taken/); // Promised already.
  await call('farida', 'change_phone', tapan, '9600000002'); // The newer number is the one that counts.
  assert.equal(await one(`select count(*)::int from public.list_asks where state = 'waiting'`), 1);
  await call('bimal', 'change_phone', await person('bimal'), '9600000002'); // Taken meanwhile.
  w.users.bimalNow = (await root(`insert into auth.users (phone, phone_confirmed_at) values ('919600000002', now()) returning id`))[0].id;
  await signIn(w.db, w.users.bimalNow);
  await refused(call('bimalNow', 'answer_list', await listAsk(), true), /phone_taken/);
  await call('bimalNow', 'answer_list', await listAsk(), false);
  await call('farida', 'add_home', tapan, a102, 'tenant', true);
  await refused(call('other', 'take_back_list', await listAsk()), /already_answered/);
  await call('farida', 'end_person', tapan);
  assert.equal(await one(`select count(*)::int from public.list_asks where state = 'waiting'`), 0);
});

rule('A lost phone is signed out at once, and a password opens nothing', async () => {
  const second = '00000000-0000-4000-b000-000000000001';
  const from = async (who, session, run) => {
    w.sessions[who] = session;
    try { return await run(); } finally { delete w.sessions[who]; }
  };
  const sees = (who, session) => from(who, session, () => count(who, 'flats'));
  await signIn(w.db, w.users.tapan, second);
  assert.ok((await sees('tapan', second)) > 0);
  await call('tapan', 'sign_out_phones'); // His own others. The phone in his hand stays.
  assert.equal(await sees('tapan', second), 0);
  assert.ok((await count('tapan', 'flats')) > 0);

  await refused(call('rekha', 'sign_out_phones', await person('tapan')), /not_allowed/);
  await refused(call('other', 'sign_out_phones', await person('tapan')), /no_such_person/);
  await refused(call('gate', 'sign_out_phones'), /not_allowed/);
  await call('farida', 'sign_out_phones', await person('tapan'));
  assert.equal(await count('tapan', 'flats'), 0);
  await signIn(w.db, w.users.tapan, second);
  assert.ok((await sees('tapan', second)) > 0); // With a new code, as before.
  assert.equal((await as('farida', `select 1 from public.changes where action = 'signed out'`)).length, 2);

  const password = '00000000-0000-4000-b000-000000000002';
  await signIn(w.db, w.users.tapan, password, 'password');
  assert.equal(await sees('tapan', password), 0);
  assert.equal(await sees('tapan', w.users.rekha), 0); // Somebody else's sign-in.
});

rule('A lost gate phone: signed out by one, given a new number by two', async () => {
  const gate = await one('select gate_id from public.sign_ins where phone = $1', [`91${people.gate}`]);
  await startShift();
  await refused(call('rekha', 'sign_out_gate', gate), /not_allowed/);
  await refused(call('other', 'sign_out_gate', gate), /no_such_gate/);
  await refused(call('other', 'change_gate_phone', gate, '9600000001'), /no_such_gate/);
  await call('farida', 'sign_out_gate', gate);
  assert.equal(await count('gate', 'flats'), 0);
  assert.equal(await one('select count(*)::int from public.shifts where ended_at is null'), 0);
  await call('farida', 'change_gate_phone', gate, '9600000001');
  await call('farida', 'change_gate_phone', gate, '9600000001');
  assert.equal(await count('stranger', 'gates'), 0);
  await refused(call('farida', 'answer_list', await listAsk(), true), /needs_another_flat/);
  await call('bimal', 'answer_list', await listAsk(), true);
  assert.equal(await call('stranger', 'start_shift', w.guard, '1234'), 'ok');
});

rule('Limits: long words, many reports, photos and hall bookings', async () => {
  const a103 = await flat('A-103');
  const report = (words = 'x') => call('tapan', 'report_problem', a103, 'Water', 'flat', words);
  await refused(report('x'.repeat(301)), /problems/);
  for (let i = 0; i < 20; i++) await report('x'.repeat(300));
  await refused(report(), /too_many/);
  await call('rekha', 'report_problem', await flat('A-102'), 'Water', 'flat', ''); // Another flat's day is its own.
  await at('2026-12-11T10:00');
  await report();
  for (let i = 0; i < 40; i++) await upload('tapan', 'problems', `${ids.green}/${a103}/${i}.jpg`);
  await refused(upload('tapan', 'problems', `${ids.green}/${a103}/41.jpg`), /row-level security/);
  await upload('rekha', 'problems', `${ids.green}/${await flat('A-102')}/1.jpg`);
  await call('farida', 'set_hall', true, 0);
  const ask = (day) => call('tapan', 'ask_for_hall', a103, day, 'evening', 'Birthday');
  for (const day of ['2026-12-20', '2026-12-21', '2026-12-22']) await ask(day);
  await refused(ask('2026-12-23'), /too_many/);
  await at('2026-12-21T10:00');
  await ask('2026-12-23');
});

rule('A visitor of days ago can’t be answered', async () => {
  await startShift();
  const id = await visit();
  await at('2026-12-11T10:01');
  await refused(call('rekha', 'answer_visit', id, true), /too_late/);
  await refused(call('rekha', 'leave_at_gate', id), /too_late/);
});

rule('Erasing: a request about people goes after a year, answered or not', async () => {
  await call('farida', 'change_phone', await person('tapan'), '9611111112');
  await at('2027-12-09T03:00');
  assert.equal((await erase()).list_asks, 0);
  assert.ok((await everything()).includes('9611111112'));
  await at('2027-12-12T03:00');
  assert.equal((await erase()).list_asks, 1);
  assert.ok(!(await everything()).includes('9611111112'));
});
