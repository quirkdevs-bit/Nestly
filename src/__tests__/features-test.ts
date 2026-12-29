import { findHelpers, helperCame, helperDays, helpersAtGate, newHelp } from '@/data/helpers';
import { answerRequest, askForHall, cancelBooking, comingBookings, findBooking, isFree, isFull, requestsToAnswer, setHall, takenTimes } from '@/data/hall';
import { addSafetyItem, fireList, fireStanding, readLabelDate, removeSafetyItem, renewSafetyItem, safetyAlerts, safetyState, setFireNeeded } from '@/data/safety';
import { reported, reportPage } from '@/expense-report';
import { accountMonths, addExpense, cancelExpense, canBePaidOn, spentIn } from '@/data/expenses';
import { newExtras } from '@/data/extras';
import { endsAfter, isStart, startsIn, waterCame, waterDays, waterNow, waterStopped } from '@/data/water';
import { getNotices, markNoticesRead, sendNotice, startOf, takeDownNotice, unreadNotices } from '@/data/notices';
import { allProblems, answerProblem, findProblem, markSeen, nextStates, ownProblems, reportProblem, stateOf, unansweredProblems, undoAnswer } from '@/data/problems';
import { getCommittee, getMoneyIn, getPerson } from '@/data/sample';
import type { Checks, Water } from '@/data/types';
import { draftStatement, isReady, lastDay, nextMonth, publishStatement, writeOpening } from '@/data/statements';
import { applyChecks, summarise } from '@/data/summary';
import { newSetup } from '@/data/setup';
import { addDays, formatRupees } from '@/i18n/translate';

const sarah = getPerson('p1', newSetup())!; // B-402, a resident.
const anita = getPerson('p2', newSetup())!; // B-203, on the committee.
const today = '2026-12-23';
const start = newExtras(today).running;
const day = '2027-01-10';

test('days are counted across months and years', () => {
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
});

test('someone new in a flat does not see what the last resident reported or booked', () => {
  const nila = { ...sarah, id: 'p11', name: 'Nila', since: '2026-12-23T12:00' };
  const nine = new Date(2026, 11, 23, 9).getTime();
  const old = reportProblem(start, sarah, { kind: 'Water', where: 'flat', words: '', photo: null }, '2026-12-23T09:00');
  const { id } = ownProblems(old, sarah)[0];
  expect(ownProblems(old, nila)).toEqual([]);
  expect(findProblem(old, nila, id)).toBeNull();
  expect(answerProblem(old, nila, id, 'fixed', '2026-12-23T13:00')).toBe(old);
  expect(markSeen(old, nila, id)).toBe(old);
  const own = reportProblem(old, nila, { kind: 'Lights', where: 'flat', words: '', photo: null }, '2026-12-23T13:00');
  expect(ownProblems(own, nila)).toHaveLength(1);

  const booked = askForHall(setHall(start, anita, { on: true, charge: 0 }), sarah, { date: day, part: 'morning', reason: 'Birthday' }, today, nine);
  const booking = comingBookings(booked, today).find((b) => b.name === 'Sarah')!;
  expect(findBooking(booked, sarah, booking.id)).not.toBeNull();
  expect(findBooking(booked, nila, booking.id)).toBeNull();
  expect(cancelBooking(booked, nila, booking.id)).toBe(booked);
  expect(takenTimes(booked, nila, today)).toContainEqual({ id: booking.id, date: day, part: 'morning', state: 'asked' }); // The time is taken, but not by whom.
});

describe('community hall', () => {
  test('a flat holds at most 3 times that are still to come', () => {
    const on = setHall(start, anita, { on: true });
    const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'];
    const full = days.reduce((e, date) => askForHall(e, sarah, { date, part: 'evening', reason: 'Birthday' }, '2026-12-23'), on);
    expect(full.hall.bookings.map((b) => b.date)).toEqual(days.slice(0, 3));
    expect(askForHall(full, anita, { date: days[3], part: 'evening', reason: 'Birthday' }, '2026-12-23').hall.bookings).toHaveLength(4);
    expect(askForHall(full, sarah, { date: days[3], part: 'evening', reason: 'Birthday' }, '2026-12-28').hall.bookings).toHaveLength(4); // One is over.
  });

  const on = setHall(start, anita, { on: true, charge: 2000 });
  const morning = { date: day, part: 'morning', reason: 'Birthday' } as const;
  const asked = askForHall(on, sarah, morning, today);

  test('it is off until the committee turns it on', () => {
    expect(start.hall.on).toBe(false);
    expect(askForHall(start, sarah, morning, today)).toBe(start);
    expect(setHall(start, sarah, { on: true })).toBe(start);
  });
  test('a request holds its time, and only that time', () => {
    expect(asked.hall.bookings[0]).toMatchObject({ flat: 'B-402', charge: 2000, state: 'asked' });
    expect(isFree(asked, day, 'morning')).toBe(false);
    expect(isFree(asked, day, 'whole')).toBe(false);
    expect(isFree(asked, day, 'evening')).toBe(true);
    expect(askForHall(asked, anita, morning, today)).toBe(asked);
    const both = askForHall(asked, anita, { ...morning, part: 'evening' }, today);
    expect(isFull(asked, day)).toBe(false);
    expect(isFull(both, day)).toBe(true);
    expect(comingBookings(both, today).map((b) => b.part)).toEqual(['morning', 'evening']);
  });
  test('only days from today to the end of the third month', () => {
    for (const date of ['2026-12-22', '2027-03-01', '', 'soon']) expect(askForHall(on, sarah, { ...morning, date }, today)).toBe(on);
    for (const date of [today, '2027-02-28']) expect(askForHall(on, sarah, { ...morning, date }, today)).not.toBe(on);
  });
  test('other flats see the time, never who asked or why', () => {
    expect(takenTimes(asked, { ...sarah, flat: 'A-101' }, today)).toEqual([{ id: 'h1', date: day, part: 'morning', state: 'asked' }]);
    expect(findBooking(asked, { ...sarah, flat: 'A-101' }, 'h1')).toBeNull();
    expect(findBooking(asked, sarah, 'h1')?.reason).toBe('Birthday');
  });
  test('the committee answers once, and nobody answers their own flat', () => {
    expect(answerRequest(asked, sarah, 'h1', true)).toBe(asked);
    const own = askForHall(on, anita, morning, today);
    expect(requestsToAnswer(own, anita, today)).toEqual([]);
    expect(answerRequest(own, anita, 'h1', true)).toBe(own);
    const booked = answerRequest(asked, anita, 'h1', true);
    expect(booked.hall.bookings[0]).toMatchObject({ state: 'booked', answeredBy: anita.id });
    expect(answerRequest(booked, anita, 'h1', false)).toBe(booked);
    expect(isFree(answerRequest(asked, anita, 'h1', false), day, 'morning')).toBe(true);
  });
  test('a flat can cancel its own booking, and the committee a booked one', () => {
    const booked = answerRequest(asked, anita, 'h1', true);
    for (const who of [sarah, anita]) expect(isFree(cancelBooking(booked, who, 'h1'), day, 'morning')).toBe(true);
    expect(cancelBooking(booked, { ...sarah, flat: 'A-101' }, 'h1')).toBe(booked);
    expect(cancelBooking(asked, anita, 'h1')).toBe(asked); // Not booked yet, so it is answered instead.
  });
  test('turning it off keeps the bookings', () => {
    const off = setHall(asked, anita, { on: false });
    expect(off.hall.bookings).toEqual(asked.hall.bookings);
    expect(setHall(off, anita, { on: true })).toEqual(asked);
  });
});

describe('safety', () => {
  const item = (dueOn: string) => ({ ...start.safety[0], dueOn });

  test('the committee is alerted from 30 days before a date', () => {
    expect(['2026-12-22', today, '2027-01-22', '2027-01-23'].map((d) => safetyState(item(d), today))).toEqual(['passed', 'close', 'close', 'fine']);
    expect(safetyAlerts(start, anita, today).map((s) => s.id)).toEqual(['f1', 'f2']);
    expect(safetyAlerts(start, sarah, today)).toEqual([]);
    expect(safetyAlerts(start, anita, addDays(today, 60)).map((s) => s.id)).toEqual(['f1', 'f2', 'f3']);
  });
  test('only a later date clears an alert, and it keeps who wrote it', () => {
    expect(renewSafetyItem(start, anita, 'f1', today, today)).toBe(start);
    expect(renewSafetyItem(start, sarah, 'f1', '2027-12-20', today)).toBe(start);
    const done = renewSafetyItem(start, anita, 'f1', '2027-12-20', today);
    expect(done.safety[0].renewed).toEqual({ by: 'Anita', on: today });
    expect(safetyAlerts(done, anita, today).map((s) => s.id)).toEqual(['f2']);
  });
  test('only the committee changes the list', () => {
    const lift = { kind: 'Lift', place: 'Block C', dueOn: '2026-01-01' } as const;
    expect(addSafetyItem(start, sarah, lift)).toBe(start);
    expect(removeSafetyItem(start, sarah, 'f1')).toBe(start);
    const added = addSafetyItem(start, anita, lift);
    expect(safetyAlerts(added, anita, today)[0]).toMatchObject({ ...lift, id: 'f8' });
    expect(removeSafetyItem(added, anita, 'f8')).toEqual(start);
  });
  test('a certificate is close 60 days before its last day', () => {
    const paper = { ...item(addDays(today, 60)), kind: 'Fire certificate' } as const;
    expect([safetyState(paper, today), safetyState({ ...paper, dueOn: addDays(today, 61) }, today)]).toEqual(['close', 'fine']);
  });
  test('fire safety: the worst date counts, and what is missing is not passed over', () => {
    const states = (extras: typeof start) => Object.fromEntries(fireList(extras, today).map((p) => [p.kind, p.state]));
    expect(states(start)).toMatchObject({ 'Fire extinguisher': 'passed', 'Fire certificate': 'fine', 'Fire drill': 'missing' });
    expect(fireStanding(start, today)).toEqual({ state: 'care', passed: 1, missing: 3, close: 0 });
    expect(fireStanding({ ...start, safety: [] }, today).state).toBe('empty');
    expect(setFireNeeded(start, sarah, 'Fire drill', false)).toBe(start);
    expect(setFireNeeded(start, anita, 'Fire alarm', false)).toBe(start); // It is on the list.
    const none = setFireNeeded(start, anita, 'Fire drill', false);
    expect(states(none)['Fire drill']).toBe('notNeeded');
    const added = addSafetyItem(none, anita, { kind: 'Fire drill', place: 'Block A', dueOn: addDays(today, 90) });
    expect([states(added)['Fire drill'], states(removeSafetyItem(added, anita, 'f8'))['Fire drill']]).toEqual(['fine', 'missing']);
  });
  test('dates are read as day, month, year, and must exist', () => {
    expect(readLabelDate('05012028')).toBe('2028-01-05');
    expect(readLabelDate('29022028')).toBe('2028-02-29');
    for (const wrong of ['', '0501202', '31022028', '01132028', '00012028', '05010028']) expect(readLabelDate(wrong)).toBeNull();
  });
});

describe('broken things', () => {
  const at = '2026-12-23T09:00';
  const other = { ...sarah, id: 'p9', flat: 'A-101' };
  const told = reportProblem(start, sarah, { kind: 'Water', where: 'flat', words: ' No water ', photo: null }, at);
  const mine = () => ownProblems(told, sarah)[0];

  test('a flat sees only its own reports, and the committee sees all', () => {
    expect(mine()).toMatchObject({ id: 'b3', flat: 'B-402', words: 'No water', seen: true });
    expect(ownProblems(told, other)).toEqual([]);
    expect(findProblem(told, other, 'b3')).toBeNull();
    expect(allProblems(told, sarah)).toEqual([]);
    expect(allProblems(told, anita).map((p) => p.id)).toEqual(['b3', 'b2', 'b1']); // Unanswered first.
    expect(unansweredProblems(told, anita)).toHaveLength(2);
  });
  test('a shared place needs words', () => {
    expect(reportProblem(start, sarah, { kind: 'Lights', where: 'shared', words: ' ', photo: 'x' }, at)).toBe(start);
  });
  test('the committee answers, the flat is told, and may say it is still broken', () => {
    expect(answerProblem(told, sarah, 'b3', 'coming', at)).toBe(told);
    expect(answerProblem(told, other, 'b3', 'fixed', at)).toBe(told);
    const fixed = answerProblem(answerProblem(told, anita, 'b3', 'coming', at), anita, 'b3', 'fixed', at);
    const now = findProblem(fixed, sarah, 'b3')!;
    expect(now.steps.map((s) => s.state)).toEqual(['new', 'coming', 'fixed']);
    expect(now.seen).toBe(false);
    expect(markSeen(fixed, anita, 'b3')).toBe(fixed);
    expect(findProblem(markSeen(fixed, sarah, 'b3'), sarah, 'b3')!.seen).toBe(true);
    expect(nextStates(now, anita)).toEqual([]);
    const again = answerProblem(fixed, sarah, 'b3', 'again', at);
    expect(unansweredProblems(again, anita).map((p) => p.id)).toContain('b3');
  });
  test('only the last answer can be undone, and only by who gave it', () => {
    expect(undoAnswer(told, sarah, 'b3')).toBe(told); // The report itself stays.
    const coming = answerProblem(told, anita, 'b3', 'coming', at);
    expect(undoAnswer(coming, sarah, 'b3')).toBe(coming);
    expect(undoAnswer(coming, anita, 'b3')).toEqual(told);
    expect(stateOf(findProblem(answerProblem(told, sarah, 'b3', 'fixed', at), sarah, 'b3')!)).toBe('fixed');
  });
});

describe('notices', () => {
  const at = '2026-12-23T09:00';
  const sent = sendNotice(start, anita, ' Lift off at 5 ', at);

  test('only the committee sends one or takes one down', () => {
    expect(sendNotice(start, sarah, 'Hello', at)).toBe(start);
    expect(sendNotice(start, anita, '  ', at)).toBe(start);
    expect(getNotices(sent).map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(getNotices(sent)[0]).toMatchObject({ words: 'Lift off at 5', by: 'Anita' });
    expect(takeDownNotice(sent, sarah, 'n2')).toBe(sent);
    const down = takeDownNotice(sent, anita, 'n2');
    expect(getNotices(down).map((n) => n.id)).toEqual(['n1']);
    expect(down.notices[1].takenDownBy).toBe(anita.id); // Still on record.
    expect(getNotices(sendNotice(down, anita, 'New', at))[0].id).toBe('n3');
  });
  test('each person has their own unread notices', () => {
    expect(unreadNotices(sent, sarah)).toHaveLength(2);
    expect(unreadNotices(sent, anita)).toHaveLength(1); // Not her own.
    const read = markNoticesRead(sent, sarah);
    expect(unreadNotices(read, sarah)).toEqual([]);
    expect(unreadNotices(read, anita)).toHaveLength(1);
    expect(markNoticesRead(read, sarah)).toBe(read);
  });
  test('the home page shows the start, cut between words', () => {
    const notice = (words: string) => ({ ...sent.notices[0], words });
    expect(startOf(notice('Short\nnotice'))).toBe('Short notice');
    expect(startOf(notice('No water tomorrow'), 10)).toBe('No water…');
    expect(startOf(notice('abcdefghijkl'), 5)).toBe('abcde…');
  });
});

describe('accounts', () => {
  const bill = 'file:///bill.jpg';
  const repair = { kind: 'Repairs', words: '', amount: 2500, paidOn: today, bill } as const;
  const added = addExpense(start, anita, repair, today);

  test('a month adds up, largest first', () => {
    const november = spentIn(start, '2026-11');
    expect(november.amount).toBe(504500);
    expect(november.kinds.reduce((sum, k) => sum + k.amount, 0)).toBe(504500);
    expect(november.kinds[0]).toMatchObject({ kind: 'Security guards', amount: 180000 });
    expect(november.kinds.find((k) => k.kind === 'Water tankers')!.expenses.map((e) => e.amount)).toEqual([24000, 30000]); // Newest first.
    expect(spentIn(start, '2026-10')).toEqual({ amount: 0, kinds: [] });
  });
  test('only the committee adds one, with an amount, a day and what it was', () => {
    expect(spentIn(added, '2026-12').amount).toBe(spentIn(start, '2026-12').amount + 2500);
    expect(addExpense(start, sarah, repair, today)).toBe(start);
    const wrong = [{ amount: 0 }, { amount: 1.5 }, { bill: '' }, { paidOn: '2026-12-24' }, { paidOn: '2026-09-30' }, { kind: 'Something else', words: ' ' }] as const;
    for (const part of wrong) expect(addExpense(start, anita, { ...repair, ...part }, today)).toBe(start);
    expect(addExpense(start, anita, { ...repair, kind: 'Gardening', bill: null }, today).expenses.at(-1)).toMatchObject({ kind: 'Gardening', bill: null }); // It says so to everyone.
    expect(accountMonths('2027-01-05')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(canBePaidOn('2026-10-01', today)).toBe(true);
  });
  test('a cancelled expense stays, with its reason, and is not counted', () => {
    const id = added.expenses.at(-1)!.id;
    expect(cancelExpense(added, sarah, id, 'It was added twice', today)).toBe(added);
    const cancelled = cancelExpense(added, anita, id, 'It was added twice', today);
    expect(spentIn(cancelled, '2026-12').amount).toBe(spentIn(start, '2026-12').amount);
    expect(cancelled.expenses).toHaveLength(added.expenses.length);
    expect(cancelled.expenses.at(-1)!.cancelled).toEqual({ by: 'Anita', on: today, reason: 'It was added twice' });
    expect(cancelExpense(cancelled, anita, id, 'Something else', today)).toBe(cancelled);
  });
  test('the report lists what counts by day, and nothing typed can break the page', () => {
    const id = added.expenses.at(-1)!.id;
    const cancelled = cancelExpense(added, anita, id, 'It was added twice', today);
    const listed = reported(spentIn(cancelled, '2026-12').kinds);
    expect(listed.map((e) => e.amount)).toEqual([180000, 18000, 18000, 7500]);
    expect(listed.reduce((sum, e) => sum + e.amount, 0)).toBe(spentIn(cancelled, '2026-12').amount);
    const line = { what: '<b>Pipes & "taps"', detail: '', amount: '₹5' };
    const page = reportPage({ society: 'Green View', title: 'T', total: line, kinds: [], each: 'E', expenses: [line], made: 'M' });
    expect(page).toContain('&lt;b&gt;Pipes &amp; &quot;taps&quot;');
    expect(page).not.toContain('<b>');
  });
  test('money in matches the committee’s own total', () => {
    const setup = newSetup();
    const answers: Checks[] = [{}, { m1: 'found' }, { m1: 'missing', m2: 'found' }];
    for (const checks of answers) {
      expect(getMoneyIn(sarah, setup, checks, '2026-12')).toBe(summarise(applyChecks(getCommittee(anita, setup)!, checks)).collected);
    }
  });
});

describe('monthly statements', () => {
  const moneyIn = (month: string) => getMoneyIn(sarah, newSetup(), {}, month);
  const interest = { amount: 1200, words: 'Bank interest' };
  const out = publishStatement(start, anita, '2026-11', moneyIn, interest, today);
  const january = '2027-01-04';

  test('opening balance plus money in minus money out is the closing balance', () => {
    expect(draftStatement(start, moneyIn, null)).toMatchObject({ month: '2026-11', opening: 297400, received: 600000, spent: 504500, correction: 0, closing: 392900 });
    expect(out.books.statements).toHaveLength(1);
    expect(out.books.statements[0]).toMatchObject({ closing: 394100, other: interest, by: 'Anita', on: today });
    expect(draftStatement(out, moneyIn, null)).toMatchObject({ month: '2026-12', opening: 394100, correction: 0 });
  });
  test('only the committee publishes, in order, once a month has ended', () => {
    expect(publishStatement(start, sarah, '2026-11', moneyIn, null, today)).toBe(start);
    expect(publishStatement(start, anita, '2026-12', moneyIn, null, january)).toBe(start);
    expect(publishStatement(out, anita, '2026-11', moneyIn, null, january)).toBe(out);
    expect(publishStatement(start, anita, '2026-11', moneyIn, { amount: 5, words: ' ' }, today)).toBe(start);
    expect(isReady(out, today)).toBe(false);
    expect(isReady(out, '2026-12-31')).toBe(false);
    expect(isReady(out, january)).toBe(true);
    expect([lastDay('2026-12'), lastDay('2027-02'), lastDay('2028-02')]).toEqual(['2026-12-31', '2027-02-28', '2028-02-29']);
  });
  test('a late change leaves the published month alone and is counted once, in the next', () => {
    const late = addExpense(out, anita, { kind: 'Repairs', words: '', amount: 2000, paidOn: '2026-11-28', bill: 'file:///b.jpg' }, today);
    expect(late.books.statements[0]).toEqual(out.books.statements[0]);
    expect(draftStatement(late, moneyIn, null)!.correction).toBe(-2000);
    const december = publishStatement(late, anita, '2026-12', moneyIn, null, january);
    expect(december.books.statements[1].closing).toBe(394100 + 495000 - 223500 - 2000);
    expect(draftStatement(december, moneyIn, null)!.correction).toBe(0);
    const cancelled = cancelExpense(december, anita, late.expenses.at(-1)!.id, 'It was added twice', january);
    expect(draftStatement(cancelled, moneyIn, null)!.correction).toBe(2000);
  });
  test('the opening balance is the committee’s, and stands once a statement is out', () => {
    const fresh = newExtras(today).new;
    expect(nextMonth(fresh)).toBeNull();
    expect(draftStatement(fresh, moneyIn, null)).toBeNull();
    expect(writeOpening(fresh, sarah, 100, today)).toBe(fresh);
    const written = writeOpening(fresh, anita, 0, today);
    expect(written.books.opening).toEqual({ month: '2026-12', amount: 0, by: 'Anita' });
    expect(writeOpening(written, anita, 500, january).books.opening).toMatchObject({ month: '2026-12', amount: 500 });
    expect(writeOpening(out, anita, 1, today)).toBe(out);
  });
  test('an amount below zero reads correctly', () => {
    expect([formatRupees(-500), formatRupees(-504500), formatRupees(0)]).toEqual(['−₹500', '−₹5,04,500', '₹0']);
  });
});

test('daily help: a night shift is one day, a search needs no dash, and a forgotten exit lets go', () => {
  const at = (iso: string) => new Date(iso).getTime();
  expect(helperDays([{ came: at('2026-12-02T07:00'), left: null }, { came: at('2026-12-01T20:00'), left: at('2026-12-02T06:00') }, { came: at('2026-12-02T06:30'), left: at('2026-12-02T06:45') }])).toEqual([
    { date: '2026-12-02', times: [{ came: '2026-12-02T06:30', left: '2026-12-02T06:45' }, { came: '2026-12-02T07:00', left: null }] },
    { date: '2026-12-01', times: [{ came: '2026-12-01T20:00', left: '2026-12-02T06:00' }] },
  ]);
  const now = at('2026-12-02T09:00');
  const help = helperCame(newHelp(now), '9800000301', {}, now);
  expect(helperCame(help, '9800000301', {}, now + 1)).toBe(help); // Inside already.
  const list = helpersAtGate(help, now);
  for (const words of ['402', 'b402', 'B-402', 'laksh', 'B 203']) expect(findHelpers(list, words).map((h) => h.name)).toEqual(['Lakshmi']);
  expect(list.map((h) => !!h.inside)).toEqual([false, true]);
  expect(helpersAtGate(help, now + 17 * 60 * 60_000).some((h) => h.inside)).toBe(false);
});

describe('water', () => {
  const at = (clock: string, day = '2026-12-23') => new Date(`${day}T${clock}`).getTime();
  const water: Water = { times: [{ id: 'w2', from: '17:00', to: '18:30' }, { id: 'w1', from: '06:00', to: '08:00' }], supplies: [], since: null };
  test('how today stands, from before the first time until after the last', () => {
    expect(['05:00', '06:00', '08:00', '17:30', '18:30'].map((clock) => waterNow(water, at(clock)).state)).toEqual(['soon', 'late', 'soon', 'late', 'none']);
    const { water: came, id } = waterCame(water, at('06:10'));
    expect(waterNow(came, at('07:00')).state).toBe('running');
    expect(waterCame(came, at('07:00')).id).toBe(id); // Not twice.
    expect(waterNow(waterStopped(came, id, at('07:30')), at('07:31')).state).toBe('came');
    expect(waterNow(came, at('19:00')).state).toBe('came'); // Nobody wrote down that it stopped.
    const night = waterCame(water, at('23:00')).water;
    expect(waterNow(night, at('01:00', '2026-12-24')).state).toBe('running'); // Past midnight.
    expect(waterDays(night, 7, at('12:00', '2026-12-24')).map((d) => [d.date, d.supplies.length])).toEqual([['2026-12-23', 1]]);
  });
  test('days before anything was written down are not counted as days without water', () => {
    expect(waterDays(water, 7, at('12:00'))).toEqual([]);
    expect(waterDays({ ...water, since: at('06:00', '2026-12-20') }, 7, at('12:00')).map((d) => d.date)).toEqual(['2026-12-22', '2026-12-21', '2026-12-20']);
  });
  test('times: half hours, the end after the start and on the same day', () => {
    expect(startsIn('In the morning').slice(0, 2)).toEqual(['04:00', '04:30']);
    expect(startsIn('In the evening').at(-1)).toBe('23:00');
    expect(endsAfter('06:30').slice(0, 2)).toEqual(['07:00', '07:30']);
    expect(endsAfter('23:00')).toEqual(['23:30']);
    expect([isStart('06:00'), isStart('06:10'), isStart(undefined)]).toEqual([true, false, false]);
  });
});
