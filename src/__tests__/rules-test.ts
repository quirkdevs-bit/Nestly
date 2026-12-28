import fs from 'fs';
import path from 'path';

import { nextBills } from '@/data/bills';
import { acceptMissing, checkedPayments, checkPayment, correctPayment, dueFor, lastReceipt, missingAmount, ownPaymentState, paymentsFor, paymentState, reportPayment } from '@/data/payments';
import { answerList, askGateNumber, askNumber, askToAdd, listAsks, listAsksToAnswer, takeBackList } from '@/data/list-asks';
import { answerJoin, askToJoin, canChangePhone, canMoveOut, changePhone, checkCode, checkPin, findAccount, findFlat, getCommittee, getGate, getGuards, getHome, getLastReceipt, getPeople, getPerson, getVisits, joinAsksToAnswer, makeGuestCode, moveIn, phoneTaken, someoneCanAgree, takeBackJoin, takeOff } from '@/data/sample';
import { creditOf, heldCredits, holdCredit, payBack, undoPayBack } from '@/data/credits';
import { canSeeAccounts, setTenantsSeeAccounts, spentIn } from '@/data/expenses';
import { newExtras } from '@/data/extras';
import { addGuard, addPerson, allChecked, answerUpi, billedTo, canConfirmUpi, checkOldDue, enoughCommittee, findListed, FIRST_PERSON, newFlats, newSetup, oldDuesFor, openSociety, readyForBills, removeGuard, removePerson, sendBills, setGuardPin, setKind, setMonthlyAmount, setRole, undoOldDue, undoPeople, writeUpi } from '@/data/setup';
import { applyChecks, summarise } from '@/data/summary';
import { answerOf, canChange, changeAnswer, finish, insideNow, recordCall } from '@/data/visits';
import { fontFor } from '@/components/text';
import { formatDay, formatRupees, formatWhen, greeting, translate } from '@/i18n/translate';
import words from '@/i18n/words.json';
import { agreement, pageChanged, PRIVACY_VERSION, privacyPage, readConsents, stoppedAgreeing } from '@/data/privacy';
import { accessFor, readAccount, type Session } from '@/session';
import { fonts } from '@/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- plain Node script
const { buildWords } = require('../../scripts/build-words');

const setup = newSetup();
const sarah = getPerson('p1', setup)!;
const anita = getPerson('p2', setup)!;
const tapan = getPerson('p3', setup)!; // A tenant.
const gate = getGate('g1')!;
const { running, new: starting } = newExtras('2026-12-23');

describe('access', () => {
  const none = { signedOut: false, consent: false, resident: false, shared: false, sharedWork: false, accounts: false, committee: false, startShift: false, guard: false, setup: false, starting: false, bills: false, payments: false };
  test.each([
    ['nobody', { person: null, gate: null, guard: null }, { signedOut: true }],
    ['resident', { person: sarah, gate: null, guard: null }, { resident: true, shared: true, accounts: true }],
    ['tenant', { person: tapan, gate: null, guard: null }, { resident: true, shared: true }],
    ['committee member', { person: anita, gate: null, guard: null }, { resident: true, shared: true, sharedWork: true, accounts: true, committee: true, payments: true }],
    ['first person of a new society', { person: findListed(setup, { id: FIRST_PERSON }), gate: null, guard: null }, { setup: true }],
    ['gate phone before a shift', { person: null, gate, guard: null }, { startShift: true }],
    ['guard on shift', { person: null, gate, guard: gate.guards[0] }, { guard: true }],
  ])('%s', (_, session, open) => {
    expect(accessFor({ ...session, setup, extras: running })).toEqual({ ...none, ...open });
  });

  test('online, only what is connected opens, whatever the role', () => {
    const online = (session: Pick<Session, 'person' | 'gate'>, committee = false, accounts = false) => accessFor({ ...session, guard: null, setup, extras: running }, { committee, accounts });
    expect(online({ person: anita, gate: null }, true)).toEqual({ ...none, resident: true, shared: true, sharedWork: true, committee: true, payments: true, bills: true });
    expect(online({ person: anita, gate: null })).toEqual({ ...none, resident: true, shared: true, sharedWork: true, bills: true }); // No figures yet.
    expect(online({ person: sarah, gate: null }, true)).toEqual({ ...none, resident: true, shared: true });
    expect(online({ person: sarah, gate: null }, false, true)).toEqual({ ...none, resident: true, shared: true, accounts: true }); // The server decides.
    const early = (stage: 'setup' | 'starting', person = anita) => accessFor({ person, gate: null, guard: null, setup, extras: running }, { committee: false, accounts: true, stage });
    expect(early('setup')).toEqual({ ...none, setup: true });
    expect(early('starting')).toEqual({ ...none, resident: true, shared: true, sharedWork: true, accounts: true, committee: true, starting: true, bills: true });
    expect(online({ person: null, gate })).toEqual({ ...none, startShift: true });
    expect(online({ person: null, gate: null })).toEqual({ ...none, signedOut: true });
  });

  test('tenants see the accounts only if the committee shows them', () => {
    expect(canSeeAccounts(running, tapan)).toBe(false);
    expect(setTenantsSeeAccounts(running, tapan, true)).toBe(running);
    expect(setTenantsSeeAccounts(running, sarah, true)).toBe(running);
    expect(canSeeAccounts(setTenantsSeeAccounts(running, anita, true), tapan)).toBe(true);
    expect(canSeeAccounts(running, { ...tapan, committee: true })).toBe(true);
  });

  test('family see what the people they live with see', () => {
    const sees = (kind: 'owner' | 'tenant') => {
      const flat = 'A-103';
      const others = addPerson({ ...setKind(setup, 's3', kind), open: true }, { name: 'Omar', role: 'resident', flat, phone: '9811111111', kind: 'family' });
      return canSeeAccounts(starting, findListed(others, { phone: '9811111111' })!);
    };
    expect(sees('owner')).toBe(true);
    expect(sees('tenant')).toBe(false);
  });

  test('a changed owner or tenant is checked again', () => {
    expect(setKind({ ...setup, peopleOk: true }, 's3', 'tenant').peopleOk).toBe(false);
    expect(setKind({ ...setup, peopleOk: true }, 's3', 'owner').peopleOk).toBe(true); // Nothing changed.
  });

  test('a resident gets no committee data', () => {
    expect(getCommittee(sarah, setup)).toBeNull();
    expect(getCommittee(anita, setup)).not.toBeNull();
  });

  test('a receipt is only shown to its own flat', () => {
    expect(getLastReceipt(sarah, setup)?.flat).toBe(sarah.flat);
    expect(getLastReceipt({ ...sarah, flat: 'A-101' }, setup)).toBeNull();
  });

  test('a visitor is only shown to their own flat', () => {
    expect(getHome(sarah, setup).visitor?.flat).toBe(sarah.flat);
    expect(getHome(anita, setup).visitor).toBeNull();
  });
});

describe('signing in', () => {
  test('only listed numbers with the right code', () => {
    expect(findAccount('9811111111', setup)).toBeNull();
    expect(checkCode('9800000001', '000000', setup)).toBeNull();
    expect(checkCode('9811111111', '123456', setup)).toBeNull();
    expect(checkCode('9800000001', '123456', setup)).toEqual({ kind: 'person', id: 'p1' });
  });
  test('PIN belongs to a guard of this gate', () => {
    expect(checkPin(setup, 'u1', '1234')).toBe(true);
    expect(checkPin(setup, 'u1', '9999')).toBe(false);
    expect(checkPin(setup, 'someone', '1234')).toBe(false);
  });
  test('only the committee changes the guards, and a new number replaces the old one', () => {
    for (const nobody of [sarah, tapan]) {
      expect(addGuard(setup, nobody, 'Omar', '4321')).toBe(setup);
      expect(setGuardPin(setup, nobody, 'u1', '4321')).toBe(setup);
      expect(removeGuard(setup, nobody, 'u1')).toBe(setup);
      expect(getGuards(nobody, setup)).toEqual([]);
    }
    for (const wrong of ['', '123', '12345', 'abcd']) expect(addGuard(setup, anita, 'Omar', wrong)).toBe(setup);
    const added = addGuard(setup, anita, ' Omar ', '4321');
    expect(getGuards(anita, added).map((g) => g.name)).toEqual(['Ramesh', 'Bikram', 'Omar']);
    expect(checkPin(added, 'u3', '4321')).toBe(true);
    const changed = setGuardPin(added, anita, 'u1', '5678');
    expect([checkPin(changed, 'u1', '1234'), checkPin(changed, 'u1', '5678')]).toEqual([false, true]);
    expect(getGate('g1', removeGuard(changed, anita, 'u1'))!.guards.map((g) => g.id)).toEqual(['u2', 'u3']);
    const first = findListed(setup, { id: FIRST_PERSON })!;
    const [omar] = getGuards(first, addGuard(setup, first, 'Omar', '4321'));
    expect(omar.name).toBe('Omar');
    expect(getGuards(first, removeGuard(addGuard(setup, first, 'Omar', '4321'), first, omar.id))).toEqual([]);
  });
  test('a damaged or unknown saved account means signed out', () => {
    for (const saved of [null, '', '{', 'null', '{"kind":"person","id":"gone"}', '{"kind":"boss","id":"p1"}']) expect(readAccount(saved)).toBeNull();
    expect(readAccount('{"kind":"gate","id":"g1"}')).toEqual({ kind: 'gate', id: 'g1' });
  });
});

describe('moving in', () => {
  const at = new Date(2026, 11, 23, 9).getTime();
  const nila = { name: ' Nila ', role: 'resident', flat: 'B-402', phone: '9811111111', kind: 'tenant' } as const;
  const add = (over = {}, by = anita, to = setup) => moveIn(to, by, { ...nila, ...over }, at);

  test('they can sign in at once, with their own name, flat and kind', () => {
    const now = add();
    expect(findAccount('9811111111', now)).toEqual({ kind: 'person', id: 'p11' });
    expect(getPerson('p11', now)).toMatchObject({ name: 'Nila', flat: 'B-402', committee: false, ownHome: false, society: 'running', since: '2026-12-23T09:00' });
    expect(getPeople(anita, now)).toHaveLength(11);
    expect(getPerson('p12', add({ phone: '9811111112' }, anita, now))?.name).toBe('Nila');
  });

  test('only the committee adds people, with a real flat and a number nobody has', () => {
    expect(add({}, sarah)).toBe(setup);
    for (const wrong of [{ name: ' ' }, { role: 'guard' }, { kind: null }, { flat: null }, { flat: 'A-999' }, { flat: 'D-101' }, { phone: '98' }, { phone: null }]) expect(add(wrong)).toBe(setup);
    for (const phone of ['9800000001', '9800000003', '9800000103']) expect(add({ phone })).toBe(setup); // A resident, a gate, and the other society.
  });

  test('a number is free again once its owner has moved out', () => {
    const gone = { ...setup, movedOut: ['p5'] };
    const back = add({ phone: '9800000201' }, anita, gone);
    expect(findAccount('9800000201', back)).toEqual({ kind: 'person', id: 'p11' });
  });

  test('they never see the last resident’s receipt', () => {
    expect(getLastReceipt(getPerson('p11', add())!, setup)).toBeNull();
    expect(getLastReceipt(sarah, setup)).not.toBeNull();
  });

  test('they have no claim to credit from before they came, whichever is recorded first', () => {
    const both = add({ flat: 'A-102' });
    const staying = getPeople(anita, { ...both, movedOut: ['p5'] });
    expect(creditOf(holdCredit(running, staying, 'A-102', '2026-12-23'), 'A-102')).toBe(0);
  });
});

describe('joining the committee', () => {
  const das = getPerson('p4', setup)!; // A-401, on the committee.
  const on = '2026-12-23';
  const asked = askToJoin(setup, anita, 'p6', on);
  const waiting = (s: typeof setup, by = das) => joinAsksToAnswer(s, by).map((a) => a.who.id);

  test('a request changes nothing until a second member agrees', () => {
    expect(getPerson('p6', asked)?.committee).toBe(false);
    expect(waiting(asked)).toEqual(['p6']);
    const yes = answerJoin(asked, das, 'p6', true);
    expect(getPerson('p6', yes)?.committee).toBe(true);
    expect(getPeople(anita, yes).find((p) => p.id === 'p6')?.role).toBe('committee');
    expect(waiting(yes)).toEqual([]);
    const no = answerJoin(asked, das, 'p6', false);
    expect([getPerson('p6', no)?.committee, waiting(no)]).toEqual([false, []]);
  });

  test('never the one who asked, their flat, or a resident', () => {
    const cousin = { id: 'p11', name: 'Rahul', phone: '9811111112', flat: anita.flat, role: 'committee', kind: 'family' } as const;
    const both = { ...asked, movedIn: [cousin] };
    expect(joinAsksToAnswer(both, getPerson('p11', both)!)).toEqual([]);
    for (const p of [anita, sarah, { ...sarah, flat: 'B-104' }]) {
      expect(joinAsksToAnswer(asked, p)).toEqual([]);
      expect(answerJoin(asked, p, 'p6', true)).toBe(asked);
    }
    expect(askToJoin(setup, sarah, 'p6', on)).toBe(setup);
  });

  test('asked once, and only for a resident of the same society', () => {
    expect(askToJoin(asked, das, 'p6', on)).toBe(asked);
    for (const id of ['p4', 's2', 'nobody']) expect(askToJoin(setup, anita, id, on)).toBe(setup);
  });

  test('it ends when either person leaves, or it is taken back', () => {
    for (const id of ['p6', 'p2']) expect(answerJoin({ ...asked, movedOut: [id] }, das, 'p6', true).roles).toEqual({});
    const later = askToJoin({ ...asked, movedOut: ['p2'], roles: { p5: 'committee' } }, das, 'p6', on);
    expect(waiting(later, getPerson('p5', later)!)).toEqual(['p6']); // It can be asked again.
    expect(takeBackJoin(asked, sarah, 'p6')).toBe(asked);
    expect(waiting(takeBackJoin(asked, anita, 'p6'))).toEqual([]);
  });

  test('it is known when nobody could agree', () => {
    expect(someoneCanAgree(setup, anita, 'p2')).toBe(true);
    expect(someoneCanAgree({ ...setup, movedOut: ['p4'] }, anita, 'p2')).toBe(false);
  });

  test('someone new for the committee starts as a resident, in both societies', () => {
    const nila = { name: 'Nila', role: 'committee', flat: 'A-103', phone: '9811111111', kind: 'owner' } as const;
    const now = moveIn(setup, anita, nila);
    expect([getPerson('p11', now)?.committee, waiting(now)]).toEqual([false, ['p11']]);
    const palm = { ...setRole(setup, 's2', 'committee'), open: true };
    const [farida, bimal] = [FIRST_PERSON, 's2'].map((id) => findListed(palm, { id })!);
    const added = moveIn(palm, farida, nila);
    const id = findListed(added, { phone: nila.phone })!.id;
    expect(findListed(added, { id })?.committee).toBe(false);
    expect(findListed(answerJoin(added, bimal, id, true), { id })?.committee).toBe(true);
  });
});

describe('a second yes for people and numbers', () => {
  const das = getPerson('p4', setup)!;
  const nila = { name: 'Nila', role: 'committee', flat: 'B-402', phone: '9811111111', kind: 'family' } as const;

  test('someone new gets in only when a second member agrees', () => {
    const asked = askToAdd(setup, anita, nila);
    const [{ id }] = asked.listAsks;
    expect(findAccount(nila.phone, asked)).toBeNull();
    expect(phoneTaken(nila.phone, asked)).toBe(true); // Promised.
    for (const p of [anita, sarah]) expect(answerList(asked, p, id, true)).toBe(asked);
    expect([listAsksToAnswer(asked, anita), listAsks(asked, sarah)]).toEqual([[], []]);
    const yes = answerList(asked, das, id, true);
    expect(findAccount(nila.phone, yes)).toEqual({ kind: 'person', id: 'p11' });
    expect(yes.joinAsks).toMatchObject([{ person: 'p11', by: 'p2' }]);
    expect(findAccount(nila.phone, answerList(asked, das, id, false))).toBeNull();
    expect(answerList(yes, das, id, true)).toBe(yes);
    expect(askToAdd(setup, sarah, nila)).toBe(setup);
    expect(askToAdd(setup, anita, { ...nila, phone: '9800000001' })).toBe(setup);
    expect(takeBackList(asked, sarah, id)).toBe(asked);
    expect(takeBackList(asked, anita, id).listAsks).toEqual([]);
  });

  test('the home is told for a week, and not about itself', () => {
    const now = new Date(2026, 11, 23, 9).getTime();
    const asked = askToAdd(setup, anita, nila, now);
    const yes = answerList(asked, das, asked.listAsks[0].id, true, now);
    expect(['2026-12-23', '2026-12-30', '2026-12-31'].map((day) => getHome(sarah, yes, day).newHere)).toEqual([['Nila'], ['Nila'], []]);
    expect(getHome(getPerson('p11', yes)!, yes, '2026-12-23').newHere).toEqual([]);
    expect(getHome(anita, yes, '2026-12-23').newHere).toEqual([]);
  });

  test('a new number: the last one asked for counts, and it ends when either person leaves', () => {
    const asked = askNumber(askNumber(setup, anita, 'p1', '9811111111'), anita, 'p1', '9811111112');
    expect(asked.listAsks).toHaveLength(1);
    expect(getPerson('p1', asked)?.phone).toBe('9800000001');
    const [{ id }] = asked.listAsks;
    expect(getPerson('p1', answerList(asked, das, id, true))?.phone).toBe('9811111112');
    expect(listAsks({ ...asked, movedOut: ['p1'] }, das)).toEqual([]);
    expect(listAsks({ ...asked, movedOut: ['p2'] }, das)).toEqual([]);
    for (const other of ['p2', 'p4']) expect(askNumber(setup, anita, other, '9811111111')).toBe(setup); // Her own is changed at once, a member's never.
  });

  test('a gate phone’s number', () => {
    expect(askGateNumber(setup, sarah, 'g1', '9811111111')).toBe(setup);
    expect(askGateNumber(setup, anita, 'g1', '9800000001')).toBe(setup);
    const asked = askGateNumber(setup, anita, 'g1', '9811111111');
    expect(findAccount('9800000003', asked)).toEqual({ kind: 'gate', id: 'g1' });
    const yes = answerList(asked, das, asked.listAsks[0].id, true);
    expect([findAccount('9800000003', yes), findAccount('9811111111', yes)]).toEqual([null, { kind: 'gate', id: 'g1' }]);
  });
});

describe('changing a number and leaving the committee', () => {
  const das = getPerson('p4', setup)!;
  const change = (id: string, phone = '9811111111', by = anita, to = setup) => changePhone(to, by, id, phone);

  test('the new number signs in as the same person, and the old one is free', () => {
    const now = change('p5');
    expect([findAccount('9811111111', now), findAccount('9800000201', now)]).toEqual([{ kind: 'person', id: 'p5' }, null]);
    expect(getPerson('p5', now)).toMatchObject({ name: 'Omar', flat: 'A-102', phone: '9811111111' });
    expect(findAccount('9800000201', change('p8', '9800000201', anita, now))).toEqual({ kind: 'person', id: 'p8' });
    const palm = { ...setRole(setup, 's2', 'committee'), open: true };
    const next = change('s3', '9811111111', findListed(palm, { id: FIRST_PERSON })!, palm);
    expect([findListed(next, { phone: '9811111111' })?.id, findListed(next, { phone: '9800000103' })]).toEqual(['s3', null]);
  });

  test('only by the committee, with a whole number nobody has', () => {
    expect(change('p5', '9811111111', sarah)).toBe(setup);
    expect(change('p1', '9811111111', sarah)).toBe(setup); // Their own.
    for (const phone of ['98', '9800000001', '9800000003', '9800000103']) expect(change('p5', phone)).toBe(setup);
    for (const id of ['s2', 'nobody']) expect(change(id)).toBe(setup);
  });

  test('a committee member changes only their own, until they are off the committee', () => {
    expect(change('p4')).toBe(setup);
    expect(getPerson('p2', change('p2'))?.phone).toBe('9811111111');
    expect(takeOff(setup, anita, 'p4')).toBe(setup); // Two must stay.
    expect(takeOff({ ...setup, movedIn: [{ id: 'p11', name: 'Rahul', phone: '9811111112', flat: 'B-203', role: 'committee', kind: 'family' }] }, anita, 'p4').roles).toEqual({}); // And not two from one flat.
    const off = takeOff({ ...setup, roles: { p6: 'committee' } }, anita, 'p4');
    expect(getPerson('p4', off)?.committee).toBe(false);
    expect(canChangePhone(anita, off, 'p4')).toBe(true);
  });

  test('never yourself, a resident, or by a resident', () => {
    expect(takeOff(setup, anita, 'p2')).toBe(setup);
    expect(takeOff(setup, anita, 'p5')).toBe(setup);
    expect(takeOff(setup, sarah, 'p4')).toBe(setup);
  });

  test('requests to join end with a new number, or when the one who asked leaves', () => {
    const asked = askToJoin(setup, anita, 'p6', '2026-12-23');
    expect(joinAsksToAnswer(change('p6', '9811111111', anita, asked), das)).toEqual([]);
    const three = askNumber({ ...asked, roles: { p5: 'committee' } }, anita, 'p1', '9811111112');
    expect(three.listAsks).toHaveLength(1);
    expect([takeOff(three, das, 'p2').joinAsks, takeOff(three, das, 'p2').listAsks]).toEqual([[], []]);
    expect(change('p5', '9811111111', anita, asked).joinAsks).toHaveLength(1);
  });

  test('someone who left can join again with a second yes', () => {
    const three = { ...setup, roles: { p6: 'committee' } as const };
    const back = askToJoin(takeOff(three, anita, 'p4'), anita, 'p4', '2026-12-23');
    expect(getPerson('p4', answerJoin(back, getPerson('p6', back)!, 'p4', true))?.committee).toBe(true);
  });
});

describe('moving out', () => {
  const gone = (...ids: string[]) => ({ ...setup, movedOut: ids });
  const without = (...ids: string[]) => getPeople(anita, gone(...ids));

  test('they cannot sign in, and are off the list', () => {
    expect(findAccount('9800000005', gone('p3'))).toBeNull();
    expect(getPerson('p3', gone('p3'))).toBeNull();
    expect(findListed({ ...setup, open: true, movedOut: ['s2'] }, { id: 's2' })).toBeNull();
    expect(without('p3').some((p) => p.id === 'p3')).toBe(false);
  });

  test('only the committee does it, and never for themselves', () => {
    expect(getPeople(sarah, setup)).toEqual([]);
    expect(canMoveOut(sarah, setup, 'p3')).toBe(false);
    expect(canMoveOut(anita, setup, 'p2')).toBe(false);
    expect(canMoveOut(anita, setup, 's2')).toBe(false); // Another society.
    expect(canMoveOut(anita, gone('p3'), 'p3')).toBe(false);
    expect(canMoveOut(anita, setup, 'p3')).toBe(true);
    expect(canMoveOut(anita, setup, 'p4')).toBe(false); // Two must stay on the committee.
    expect(canMoveOut(anita, { ...setup, roles: { p6: 'committee' } }, 'p4')).toBe(true);
  });

  test('someone else on the committee is then the one to call', () => {
    expect(getHome(sarah, setup).secretaryName).toBe('Mr Das');
    expect(getHome(sarah, gone('p4')).secretaryName).toBe('Anita');
  });

  test('credit is held only when nobody is left in the flat', () => {
    expect(holdCredit(running, without('p6'), 'B-104', '2026-12-23')).toBe(running);
    const held = holdCredit(running, without('p6', 'p7'), 'B-104', '2026-12-23');
    expect([creditOf(running, 'B-104'), creditOf(held, 'B-104'), creditOf(held, 'A-102')]).toEqual([500, 0, 1000]);
    expect(heldCredits(held, anita)).toMatchObject([{ id: 'c2', name: 'Dev', heldOn: '2026-12-23' }]);
    expect(heldCredits(held, sarah)).toEqual([]);
  });

  test('it is paid back once, by another flat, on a possible day, and counts as money spent', () => {
    const held = holdCredit(running, without('p5'), 'A-102', '2026-12-20');
    const pay = (from: typeof held, by = anita, on = '2026-12-22') => payBack(from, by, 'c1', on, '2026-12-23');
    expect(pay(running)).toBe(running); // Not held.
    expect(pay(held, sarah)).toBe(held);
    expect(pay(held, { ...anita, flat: 'A-102' })).toBe(held);
    for (const day of ['2026-12-19', '2026-12-24']) expect(pay(held, anita, day)).toBe(held);
    const paid = pay(held);
    expect(pay(paid)).toBe(paid);
    expect(spentIn(paid, '2026-12').amount - spentIn(held, '2026-12').amount).toBe(1000);
    expect(spentIn(paid, '2026-12').kinds).toContainEqual({ kind: 'Credit paid back', amount: 1000, expenses: [] });
    expect(undoPayBack(paid, sarah, 'c1')).toBe(paid);
    expect(undoPayBack(paid, anita, 'c1')).toEqual(held);
  });
});

test('committee totals add up', () => {
  const data = getCommittee(anita, setup)!;
  const s = summarise(data);
  expect(s).toMatchObject({ flats: 120, paid: 99, billed: 600000, collected: 495000, owed: 105000 });
  expect(s.collected + s.owed).toBe(s.billed);
  expect(s.blocks.map((b) => b.paid)).toEqual([29, 30, 40]);
  expect(new Set(data.owing.map((o) => o.flat)).size).toBe(data.owing.length);
});

test('only money found in the bank lowers what is owed', () => {
  const data = getCommittee(anita, setup)!;
  const after = (checks: Parameters<typeof applyChecks>[1]) => applyChecks(data, checks);
  expect(summarise(after({ m3: 'missing' }))).toEqual(summarise(data));
  expect(after({ m3: 'missing' }).paymentsToCheck).toHaveLength(2);
  expect(summarise(after({ m3: 'found' }))).toMatchObject({ paid: 100, collected: 500000, owed: 100000 });
  // A part payment counts as money but the flat stays on the list.
  const part = after({ m1: 'found' });
  expect(summarise(part)).toMatchObject({ paid: 99, collected: 497500, owed: 102500 });
  expect(part.owing.find((o) => o.flat === 'A-301')?.amount).toBe(2500);
  // Another amount in the bank than the flat said.
  expect(after({ m1: 1000 }).owing.find((o) => o.flat === 'A-301')?.amount).toBe(4000);
});

test('nobody is asked to check their own payment', () => {
  const flats = getCommittee({ ...anita, flat: 'B-503' }, setup)!.paymentsToCheck.map((p) => p.flat);
  expect(flats).toEqual(['A-301', 'C-1103']);
});

test('only real flats can be asked', () => {
  expect([findFlat('B', '402'), findFlat('B', '0402'), findFlat('C', '1204')]).toEqual(['B-402', 'B-402', 'C-1204']);
  for (const [block, number] of [['B', ''], ['B', '405'], ['B', '400'], ['B', '1101'], ['B', '2'], ['D', '101'], ['', '101']]) expect(findFlat(block, number)).toBeNull();
});

test('a guest code has six digits and is never given twice', () => {
  const random = jest.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.9999999);
  const first = makeGuestCode('Nilima', []);
  const second = makeGuestCode('Omar', [first]);
  expect([first.code, second.code]).toEqual(['100000', '999999']);
  random.mockRestore();
});

describe('setting up a society', () => {
  const as = (from: typeof setup, id: string) => findListed(from, { id })!;
  /** Checked by Farida (A-101), with Bimal (A-102) and Joseph (A-104) on the committee. */
  const checked = () => {
    const chosen = setRole(setRole(newSetup(), 's2', 'committee'), 's4', 'committee');
    return writeUpi({ ...chosen, flatsOk: true, peopleOk: true }, as(chosen, FIRST_PERSON), 'palmcourt@bank');
  };
  const open = openSociety(checked());

  test('only the first person can sign in until it opens', () => {
    expect(newFlats).toHaveLength(24);
    expect(findAccount('9800000004', setup)).toEqual({ kind: 'person', id: FIRST_PERSON });
    expect(findAccount('9800000102', setup)).toBeNull();
    expect(findAccount('9800000102', open)).toEqual({ kind: 'person', id: 's2' });
  });
  test('it opens only after all three checks, with two committee flats', () => {
    expect(openSociety(setup).open).toBe(false);
    for (const missing of [{ flatsOk: false }, { upi: null }, { peopleOk: false }]) expect(openSociety({ ...checked(), ...missing }).open).toBe(false);
    expect(openSociety({ ...checked(), people: setup.people }).open).toBe(false);
    expect(allChecked(checked()) && open.open).toBe(true);
  });
  test('two committee members from one flat are not enough', () => {
    const sameFlat = addPerson(setup, { name: 'Omar', role: 'committee', flat: 'A-101', phone: '9811111111', kind: 'family' });
    expect(enoughCommittee(sameFlat)).toBe(false);
    expect(enoughCommittee(checked())).toBe(true);
  });
  test('any change to the list must be checked again, and can be undone', () => {
    const changed = removePerson(checked(), 's5');
    expect(changed).toMatchObject({ peopleOk: false, lastChange: { name: 'Lakhi', kind: 'removed' } });
    expect(undoPeople(changed).people).toEqual(checked().people);
    expect(removePerson(setup, FIRST_PERSON)).toBe(setup);
    expect(setRole(setup, FIRST_PERSON, 'resident')).toBe(setup);
  });
  test('the UPI ID needs a second person from another flat', () => {
    expect(writeUpi(setup, as(setup, FIRST_PERSON), 'not a upi').upi).toBeNull();
    expect(canConfirmUpi(open, as(open, FIRST_PERSON))).toBe(false);
    expect(canConfirmUpi(open, as(open, 's5'))).toBe(false); // A resident.
    expect(canConfirmUpi(open, { ...as(open, 's2'), flat: 'A-101' })).toBe(false);
    expect(answerUpi(open, as(open, FIRST_PERSON), true)).toBe(open);
    expect(answerUpi(open, as(open, 's2'), true).upi).toMatchObject({ confirmedBy: 's2' });
    const refused = answerUpi(open, as(open, 's2'), false);
    expect(refused.upi).toBeNull();
    expect(canConfirmUpi(writeUpi(refused, as(open, 's2'), 'new@bank'), as(open, FIRST_PERSON))).toBe(true);
    // Once confirmed, it can't be quietly replaced.
    const done = answerUpi(open, as(open, 's2'), true);
    expect(writeUpi(done, as(open, 's2'), 'other@bank')).toBe(done);
  });
  test('nobody checks their own flat’s old dues, and bills wait for all of them', () => {
    const own = { ...as(open, 's2'), flat: 'A-103' };
    expect(oldDuesFor(open, own).map((d) => d.flat)).toEqual(['A-302', 'B-104']);
    expect(checkOldDue(open, own, 'A-103', 0)).toBe(open);
    expect(oldDuesFor(open, as(open, 's5'))).toEqual([]);
    let now = answerUpi(open, as(open, 's2'), true);
    for (const flat of ['A-103', 'A-302', 'B-104']) {
      expect(readyForBills(now)).toBe(false);
      now = checkOldDue(now, as(open, FIRST_PERSON), flat, 100);
    }
    expect(readyForBills(now)).toBe(true);
  });
  test('the first bills go to every flat once, with its earlier dues', () => {
    const first = as(open, FIRST_PERSON);
    let now = answerUpi(open, as(open, 's2'), true);
    const checked = checkOldDue(open, first, 'A-103', 1);
    expect(undoOldDue(checked, as(open, 's2'), 'A-103', 5000)).toEqual(checked); // Only their own answer.
    expect(undoOldDue(checked, first, 'A-103', 5000)).toEqual(open);
    expect(sendBills(open, first, '2027-01')).toBe(open); // The UPI ID is not confirmed.
    expect(sendBills(now, first, '2027-01')).toBe(now); // Old dues are not checked.
    now = checkOldDue(checkOldDue(checkOldDue(now, first, 'A-103', 5000), first, 'A-302', 12500), first, 'B-104', 0);
    expect(sendBills(now, as(open, 's5'), '2027-01')).toBe(now); // A resident.
    expect(setMonthlyAmount(now, as(open, 's5'), 1)).toBe(now);
    for (const wrong of [0, -5, 1.5]) expect(setMonthlyAmount(now, first, wrong)).toBe(now);
    now = setMonthlyAmount(now, first, 3000);
    expect(accessFor({ person: first, gate: null, guard: null, setup: { ...now, finished: true }, extras: starting })).toMatchObject({ starting: true, payments: false });
    expect(getCommittee(first, now)).toBeNull();
    expect(getHome(first, now).due).toBeNull();

    const sent = sendBills(now, first, '2027-01');
    expect(sent.bills).toHaveLength(26); // 24 flats, and 2 that owed before.
    expect(sendBills(sent, as(open, 's2'), '2027-01')).toBe(sent);
    const dearer = setMonthlyAmount(sent, first, 4000);
    expect(dearer.bills).toBe(sent.bills); // Only the next ones cost more.
    expect(summarise(getCommittee(first, dearer)!).billed).toBe(89500);
    const two = sendBills(dearer, first, '2027-02');
    expect(two.bills).toHaveLength(50);
    expect(billedTo(two, 'A-103')).toEqual({ month: '2027-02', amount: 12000, earlier: 8000, by: '2027-02-28' });
    expect(summarise(getCommittee(first, two)!)).toMatchObject({ paid: 0, billed: 89500 + 96000, collected: 0 });
    expect(accessFor({ person: first, gate: null, guard: null, setup: { ...sent, finished: true }, extras: starting })).toMatchObject({ starting: false, payments: true });
    expect(billedTo(sent, 'A-103')).toEqual({ month: '2027-01', amount: 8000, earlier: 5000, by: '2027-01-31' });
    expect(billedTo(sent, 'B-104')).toMatchObject({ amount: 3000, earlier: 0 });
    expect(getHome(as(open, 's5'), sent).due?.amount).toBe(3000);
    expect(summarise(getCommittee(first, sent)!)).toMatchObject({ flats: 24, paid: 0, billed: 89500, owed: 89500, collected: 0 });
    expect(getCommittee(as(open, 's5'), sent)).toBeNull();
  });

  test('the next bills: a missed month first, and never far too early', () => {
    expect(nextBills('2026-12', '2026-12-19')).toEqual({ month: '2027-01', from: '2026-12-20', ready: false });
    expect(nextBills('2026-12', '2026-12-20')).toMatchObject({ month: '2027-01', ready: true });
    expect(nextBills('2026-11', '2026-12-26')).toMatchObject({ month: '2026-12', ready: true });
    expect(nextBills('2027-01', '2026-12-26')).toEqual({ month: '2027-02', from: '2027-01-20', ready: false });
    expect(nextBills(null, '2026-12-05')).toMatchObject({ month: '2026-12', ready: true });
    expect(nextBills(null, '2026-12-23')).toMatchObject({ month: '2027-01', ready: true });
  });

  describe('payments', () => {
    const farida = as(open, FIRST_PERSON);
    const bimal = as(open, 's2');
    const rekha = as(open, 's3'); // A-103, with ₹5,000 from before.
    let ready = answerUpi(open, bimal, true);
    for (const { flat, amount } of open.oldDues) ready = checkOldDue(ready, farida, flat, amount);
    const sent = sendBills(ready, farida, '2027-01');
    const at = new Date(2027, 0, 5, 9, 30).getTime();
    const reported = reportPayment(sent, rekha, 'paid', at);

    test('a report alone does not lower what is owed, and a flat reports once', () => {
      expect(reportPayment(ready, rekha, 'paid')).toBe(ready); // Nothing is billed yet.
      expect(dueFor(reported, 'A-103')).toMatchObject({ amount: 9000, earlier: 5000 });
      expect(paymentState(reported, 'A-103')).toBe('paid');
      expect(reportPayment(reported, { ...rekha, id: 's99' }, 'unsure')).toBe(reported);
      expect(lastReceipt(reported, 'A-103')).toBeNull();
    });
    test('only a committee member from another flat can check it', () => {
      expect(paymentsFor(reported, farida)).toHaveLength(1);
      expect(paymentsFor(reported, rekha)).toEqual([]);
      for (const nobody of [rekha, { ...farida, flat: 'A-103' }]) {
        expect(paymentsFor(reported, nobody)).toEqual([]);
        expect(checkPayment(reported, nobody, 'n1', 'found')).toBe(reported);
      }
    });
    test('found: the flat owes nothing and gets a receipt', () => {
      const found = checkPayment(reported, farida, 'n1', 'found');
      expect(dueFor(found, 'A-103')).toBeNull();
      expect(lastReceipt(found, 'A-103')).toEqual({ flat: 'A-103', month: '2027-01', amount: 9000, earlier: 5000, paidBy: 'Rekha', paidOn: '2027-01-05', number: 'PC-2027-0001' });
      expect(lastReceipt(found, 'A-104')).toBeNull();
      expect(summarise(getCommittee(farida, found)!)).toMatchObject({ paid: 1, collected: 9000, owed: 107000, billed: 116000 });
      expect(checkPayment(found, bimal, 'n1', 'missing')).toBe(found); // Already answered.
      expect(checkPayment(found, bimal, 'n1', null)).toBe(found); // Not their answer to undo.
      expect(checkPayment(found, farida, 'n1', null)).toEqual(reported);
      const next = checkPayment(reportPayment(found, as(open, 's4'), 'paid'), farida, 'n2', 'found');
      expect(lastReceipt(next, 'A-104')?.number).toBe('PC-2027-0002');
    });
    test('a wrong answer is put right later, by anyone on the committee from another flat', () => {
      const names = (id: string | null) => id ?? '';
      const found = checkPayment(reported, farida, 'n1', 'found');
      expect(checkedPayments(reported, bimal, names)).toEqual([]);
      expect(checkedPayments(found, rekha, names)).toEqual([]);
      expect(checkedPayments(found, bimal, names)).toMatchObject([{ id: 'n1', result: 'found', checkedBy: farida.id, waiting: false }]);
      for (const nobody of [rekha, { ...farida, flat: 'A-103' }]) expect(correctPayment(found, nobody, 'n1', 'missing')).toBe(found);
      const missing = correctPayment(found, bimal, 'n1', 'missing');
      expect(paymentState(missing, 'A-103')).toBe('missing');
      expect(dueFor(missing, 'A-103')?.amount).toBe(9000);
      expect(lastReceipt(missing, 'A-103')).toBeNull();
      expect(dueFor(correctPayment(missing, farida, 'n1', 'found'), 'A-103')).toBeNull();
      const more = { ...missing, payments: missing.payments.map((p) => ({ ...p, amount: 1000 })) }; // Less than is due.
      expect(missingAmount(more, rekha)).toBe(1000);
      expect(reportPayment(more, rekha, 'paid', at).payments.at(-1)?.amount).toBe(1000);
      const again = reportPayment(missing, rekha, 'paid', at);
      expect(correctPayment(again, farida, 'n1', 'found')).toBe(again); // The newer one is checked instead.
    });
    test('another amount in the bank is what counts, and Undo forgets it', () => {
      const part = checkPayment(reported, farida, 'n1', 4000);
      expect(dueFor(part, 'A-103')).toMatchObject({ amount: 5000, earlier: 1000 });
      expect(lastReceipt(part, 'A-103')).toMatchObject({ amount: 4000, earlier: 4000 });
      expect(checkedPayments(part, bimal, () => '')).toMatchObject([{ amount: 4000, result: 'found' }]);
      expect(dueFor(correctPayment(part, bimal, 'n1', 9000), 'A-103')).toBeNull();
      const undone = checkPayment(part, farida, 'n1', null);
      expect(dueFor(checkPayment(undone, farida, 'n1', 'found'), 'A-103')).toBeNull();
    });
    test('missing: the flat can ask again or pay, and nothing is lost', () => {
      const missing = checkPayment(reported, farida, 'n1', 'missing');
      expect(paymentState(missing, 'A-103')).toBe('missing');
      expect(dueFor(missing, 'A-103')?.amount).toBe(9000);
      const again = reportPayment(missing, rekha, 'paid', at);
      expect(paymentsFor(again, bimal)).toMatchObject([{ id: 'n2', why: 'again' }]);
      expect(again.payments).toHaveLength(2);
      expect(checkPayment(again, farida, 'n1', null)).toBe(again); // Too late to undo.
      const paying = acceptMissing(missing, rekha);
      expect(paymentState(paying, 'A-103')).toBeNull();
      expect(checkPayment(paying, farida, 'n1', null)).toBe(paying);
      expect(paymentsFor(reportPayment(sent, rekha, 'unsure'), bimal)).toMatchObject([{ why: 'unsure' }]);
    });
  });
  test('someone new in a new society sees a payment being checked, but not the last resident’s answers or receipts', () => {
    const first = as(open, FIRST_PERSON);
    let now = answerUpi(open, as(open, 's2'), true);
    for (const { flat, amount } of open.oldDues) now = checkOldDue(now, first, flat, amount);
    now = reportPayment(sendBills(now, first, '2027-01'), as(open, 's3'), 'paid', new Date(2027, 0, 5, 9).getTime());
    now = moveIn(now, first, { name: 'Nila', role: 'resident', flat: 'A-103', phone: '9811111111', kind: 'tenant' }, new Date(2027, 0, 6, 9).getTime());
    const nila = findListed(now, { phone: '9811111111' })!;
    expect(nila).toMatchObject({ society: 'new', since: '2027-01-06T09:00' });
    expect(moveIn(now, first, { name: 'X', role: 'resident', flat: 'A-801', phone: '9811111112', kind: 'owner' })).toBe(now); // Only in the other society.
    expect(ownPaymentState(now, nila)).toBe('paid');
    const missing = checkPayment(now, first, 'n1', 'missing');
    expect([ownPaymentState(missing, nila), ownPaymentState(missing, as(open, 's3'))]).toEqual([null, 'missing']);
    expect(getHome(nila, missing).due?.amount).toBe(9000);
    const found = checkPayment(now, first, 'n1', 'found');
    expect([getLastReceipt(nila, found), getLastReceipt(as(open, 's3'), found)?.paidBy]).toEqual([null, 'Rekha']);
  });
  test('a new society never sees the other society’s records', () => {
    // B-203 and B-402 exist in both.
    const neighbour = { ...as(open, 's2'), flat: 'B-203' };
    expect(getCommittee(neighbour, setup)).toBeNull();
    expect(getLastReceipt(neighbour, setup)).toBeNull();
    expect(getHome({ ...neighbour, flat: 'B-402' }, open)).toEqual({ secretaryName: 'Farida', phones: null, upi: null, missing: null, due: null, visitor: null, newHere: [] });
  });
});

describe('visits', () => {
  const [known] = getVisits({ kind: 'gate', id: 'g1' });
  const asked = { ...known, id: 'x', flat: 'B-402', askedAt: 0, answer: null, done: false };

  test('only a gate phone gets them', () => {
    expect(getVisits(null)).toEqual([]);
    expect(getVisits({ kind: 'person', id: 'p2' })).toEqual([]);
  });
  test('the first answer stands', () => {
    // The flat said no in the app before the guard recorded a yes by phone.
    expect(recordCall([asked], 'x', 'in', 61_000)[0].answer).toMatchObject({ result: 'out', how: 'app' });
    const called = recordCall([{ ...asked, flat: 'C-204' }], 'x', 'in', 61_000)[0];
    expect(called.answer).toEqual({ result: 'in', how: 'phone', at: 61_000 });
    expect(answerOf(called, 99_000)).toBe(called.answer);
  });
  test('a flat changes its answer by phone for 30 minutes, but not a code or someone who has left', () => {
    const at = 1_000_000;
    const seen = { ...asked, answer: { result: 'in' as const, how: 'app' as const, at }, done: true };
    expect(changeAnswer([seen], 'x', 'out', at + 60_000)[0]).toMatchObject({ answer: { result: 'out', how: 'phone' }, done: false });
    expect(canChange([seen], at + 31 * 60_000)).toEqual([]);
    for (const not of [{ done: false }, { leftAt: at }, { answer: { result: 'in' as const, how: 'code' as const, at } }]) expect(canChange([{ ...seen, ...not }], at)).toEqual([]);
    expect(changeAnswer([{ ...seen, leftAt: at }], 'x', 'out', at)[0].answer!.result).toBe('in');
  });

  test('nobody counts as inside before a yes that the guard has seen', () => {
    const yes = { ...asked, flat: 'A-101' };
    expect(insideNow([yes])).toEqual([]);
    expect(insideNow(finish([yes], 'x', 1000))).toEqual([]); // Still asking.
    expect(insideNow(finish([yes], 'x', 7000))).toHaveLength(1);
    expect(insideNow(finish([asked], 'x', 7000))).toEqual([]);
  });
});

describe('wording', () => {
  test('words.json matches docs/02-wording.csv', () => {
    expect(words).toEqual(buildWords(fs.readFileSync(path.join(__dirname, '../../docs/02-wording.csv'), 'utf8')));
  });
  test('values are filled in, in any order', () => {
    expect(translate('bn', '{0} of {1} flats have paid', 94, 120)).toBe('120-র মধ্যে 94 ফ্ল্যাট দিয়েছে');
    expect(translate('hi', '{0} of {1} flats have paid', 94, 120)).toMatch(/^120 .* 94 /);
  });
  test('Hindi letters get a Hindi font, and nothing else does', () => {
    expect(fontFor('साइन इन', fonts.body)).toBe('Hind_400Regular');
    expect(fontFor(['{0} ', 'गेट'], fonts.heading)).toBe('TiroDevanagariHindi_400Regular');
    // Bengali and Assamese share the “।” with Hindi.
    for (const other of ['Sign in 123', 'গাৰ্ডক জনোৱা হৈছে।', 'গার্ডকে জানানো হয়েছে।']) expect(fontFor(other, fonts.body)).toBe(fonts.body);
  });
  test('rupees, days and greetings', () => {
    expect([0, 999, 5000, 47000, 504500, 12345678].map(formatRupees)).toEqual(['₹0', '₹999', '₹5,000', '₹47,000', '₹5,04,500', '₹1,23,45,678']);
    expect(formatDay('as', '2026-12-31')).toBe('31 ডিচেম্বৰ');
    const now = new Date(2026, 11, 23, 9);
    expect(formatWhen('en', '2026-12-23T00:05', now)).toBe('Today, 12:05 in the morning');
    expect(formatWhen('en', '2026-12-22T14:30', now)).toBe('Yesterday, 2:30 in the afternoon');
    expect(formatWhen('en', '2026-12-09T19:05', now)).toBe('9 December, 7:05 in the evening');
    expect([3, 4, 11, 12, 16, 17].map((h) => greeting(h).slice(5, 12))).toEqual(['evening', 'morning', 'morning', 'afterno', 'afterno', 'evening']);
  });
});

test('the privacy page: a change of wording needs a new version, so that everyone is asked again', () => {
  const text = JSON.stringify(privacyPage);
  const print = [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 1_000_000_007, 7);
  // Changed the page? Raise PRIVACY_VERSION, add the new text to docs/04-privacy.md, and write both numbers here.
  expect([PRIVACY_VERSION, print]).toEqual([3, 288880162]);
});

test('the privacy page: who agreed, to which page, and who stopped', () => {
  const yes = { who: 'a', version: PRIVACY_VERSION, at: '2026-12-01T10:00', stoppedAt: null };
  const old = { ...yes, version: PRIVACY_VERSION - 1 };
  const over = { ...yes, stoppedAt: '2026-12-02T10:00' };
  expect([agreement([yes], 'a'), agreement([old], 'a'), agreement([over], 'a'), agreement([yes], 'b')]).toEqual([yes, null, null, null]);
  expect([pageChanged([old], 'a'), pageChanged([over], 'a'), pageChanged([], 'a'), pageChanged([old, yes], 'a')]).toEqual([true, false, false, false]);
  expect([stoppedAgreeing([over], 'a'), stoppedAgreeing([over, yes], 'a'), stoppedAgreeing([], 'a')]).toEqual(['2026-12-02T10:00', null, null]);
  expect(readConsents('{')).toEqual([]);
});
