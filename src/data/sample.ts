import { addDays, todayIso, localIso } from '@/i18n/translate';

import { isOwn } from './own';
import { dueFor, lastReceipt, missingAmount, reached, paymentsFor } from './payments';
import { asPerson, billedTo, findListed, lastBilled, listedNow, NEW_DAYS, newBlocks, newFlats, newSetup, stillHere } from './setup';
import { foundIn } from './summary';
import type { Checks, CommitteeData, ExpectedGuest, FlatAnswer, Gate, GatePhone, HomeData, ListedPerson, PaymentToCheck, Person, Receipt, Setup, Visit, Visitor } from './types';

// MADE-UP DATA. Nothing here is a real person, flat or payment.
// Supabase replaces this file; the screens only use the functions exported below.

const people: ListedPerson[] = [
  { id: 'p4', name: 'Mr Das', phone: '9800000200', flat: 'A-401', role: 'committee', kind: 'owner' },
  { id: 'p1', name: 'Sarah', phone: '9800000001', flat: 'B-402', role: 'resident', kind: 'owner' },
  { id: 'p2', name: 'Anita', phone: '9800000002', flat: 'B-203', role: 'committee', kind: 'owner' },
  { id: 'p3', name: 'Tapan', phone: '9800000005', flat: 'C-204', role: 'resident', kind: 'tenant' },
  { id: 'p5', name: 'Omar', phone: '9800000201', flat: 'A-102', role: 'resident', kind: 'tenant' },
  { id: 'p6', name: 'Dev', phone: '9800000202', flat: 'B-104', role: 'resident', kind: 'owner' },
  { id: 'p7', name: 'Mitali', phone: '9800000203', flat: 'B-104', role: 'resident', kind: 'family' },
  { id: 'p8', name: 'Kabir', phone: '9800000204', flat: 'A-301', role: 'resident', kind: 'owner' },
  { id: 'p9', name: 'Meera', phone: '9800000205', flat: 'B-503', role: 'resident', kind: 'tenant' },
  { id: 'p10', name: 'Rina', phone: '9800000206', flat: 'C-1103', role: 'resident', kind: 'owner' },
];

const gates: Omit<Gate, 'guards'>[] = [
  {
    id: 'g1',
    number: 1,
    phone: '9800000003',
  },
];

const SAMPLE_CODE = '123456';
const MONTHLY = 5000;

const blocks = [
  { name: 'A', floors: 8, flatsPerFloor: 4 },
  { name: 'B', floors: 10, flatsPerFloor: 4 },
  { name: 'C', floors: 12, flatsPerFloor: 4 },
];

const unpaid = {
  A: [301, 504, 802],
  B: [102, 203, 301, 402, 503, 604, 701, 803, 902, 1004],
  C: [103, 204, 402, 601, 703, 901, 1103, 1202],
};
const unpaidFlats = Object.entries(unpaid).flatMap(([block, flats]) => flats.map((n) => `${block}-${n}`));

const visitors: Visitor[] = [{ id: 'v1', name: 'Arun', reason: 'Repair', flat: 'B-402', guardName: 'Ramesh' }, { id: 'v2', name: 'Ajoy', reason: 'Delivery', company: 'Amazon', flat: 'B-104', guardName: 'Ramesh' }];

const receipts: Receipt[] = [
  { flat: 'B-402', month: '2026-11', amount: MONTHLY, earlier: 0, paidBy: 'Sarah', paidOn: '2026-11-04', number: 'GV-2026-1183' },
  { flat: 'B-203', month: '2026-11', amount: MONTHLY, earlier: 0, paidBy: 'Anita', paidOn: '2026-11-07', number: 'GV-2026-1201' },
];

const payments: PaymentToCheck[] = [
  { id: 'm1', flat: 'A-301', paidBy: 'Kabir', amount: 2500, reportedAt: '2026-12-22T19:05', reference: '6354 1977 6025', why: null },
  { id: 'm2', flat: 'C-1103', paidBy: 'Rina', amount: MONTHLY, reportedAt: '2026-12-23T08:40', reference: null, why: null },
  { id: 'm3', flat: 'B-503', paidBy: 'Meera', amount: MONTHLY, reportedAt: '2026-12-23T09:12', reference: '6355 2190 8476', why: null },
];

const gatePhone = ({ phones }: Pick<Setup, 'phones'>, { id, phone }: Pick<Gate, 'id' | 'phone'>) => phones[id] ?? phone;

export type Account = { kind: 'person'; id: string } | { kind: 'gate'; id: string };

const running = (setup: Setup) => stillHere(setup, [...people, ...setup.movedIn]);

/** The first committee member still living there. */
const firstOnCommittee = (list: ListedPerson[]) => list.find((p) => p.role === 'committee')!.name;
export const secretaryName = (setup: Setup) => firstOnCommittee(running(setup));

/** Everyone with a flat who still lives there, for the committee. Guards have their own list. */
export const getPeople = (person: Person, setup: Setup) =>
  person.committee ? (person.society === 'running' ? running(setup) : listedNow(setup)).filter((p) => p.flat).sort((a, b) => a.name.localeCompare(b.name)) : [];

/** Whose phone a reminder goes to: someone living in the flat before an owner elsewhere, and family last. The list keeps that order. */
export function whoToRemind(people: ListedPerson[], flat: string) {
  const there = people.filter((p) => p.phone && p.role !== 'guard' && (p.flat === flat || p.otherFlats?.includes(flat)));
  return there.find((p) => p.kind !== 'family') ?? there[0] ?? null;
}

/** Someone the committee may move out. Not themselves: another member does that, so the committee is never left empty. Moving out ends everything, so not someone who has another flat. */
export const canMoveOut = (person: Person, setup: Setup, id: string) => id !== person.id && getPeople(person, setup).some((p) => p.id === id && !p.otherFlats) && enoughWithout(setup, person, [id]);

/** The account for a phone number the society has listed, or null. */
export function findAccount(phone: string, setup: Setup): Account | null {
  const person = running(setup).find((p) => p.phone === phone) ?? findListed(setup, { phone });
  if (person) return { kind: 'person', id: person.id };
  const gate = gates.find((g) => gatePhone(setup, g) === phone);
  return gate ? { kind: 'gate', id: gate.id } : null;
}

/** One phone number is one person, even across societies and gates. Nor is it promised to two. Online this knows only the society's own list, and the server decides. */
export const phoneTaken = (phone: string, setup: Setup, online = false) => listedNow(setup).some((p) => p.phone === phone) || setup.listAsks.some((a) => a.phone === phone) || (!online && !!findAccount(phone, setup));

/** Indian mobile numbers start with 6 to 9. */
export const looksLikeMobile = (phone: string) => /^[6-9][0-9]{9}$/.test(phone);

/** The blocks of this person's own society. */
export const getFlatBlocks = (person: Person) => (person.society === 'new' ? newBlocks : blocks);

/** Requests to join the committee that still stand. One ends when either person leaves. */
export const joinAsks = (setup: Setup, person: Person) => {
  const here = getPeople(person, setup);
  return setup.joinAsks.flatMap((ask) => {
    const who = here.find((p) => p.id === ask.person);
    const by = here.find((p) => p.id === ask.by);
    return who && by ? [{ who, by, on: ask.on }] : [];
  });
};

/** Never the one who asked, or anyone in their flat: that would be one person deciding alone. */
export const mayAnswer = (p: ListedPerson, by: ListedPerson) => p.role === 'committee' && p.id !== by.id && ![p.flat, ...(p.otherFlats ?? [])].some((f) => f === by.flat || by.otherFlats?.includes(f!));
export const joinAsksToAnswer = (setup: Setup, person: Person) => {
  const me = getPeople(person, setup).find((p) => p.id === person.id);
  return joinAsks(setup, person).filter(({ by }) => me && mayAnswer(me, by));
};

/** Whether anyone on the committee could agree to a request made by this person. */
export const someoneCanAgree = (setup: Setup, person: Person, by: string) => {
  const here = getPeople(person, setup);
  const asker = here.find((p) => p.id === by);
  return !!asker && here.some((p) => mayAnswer(p, asker));
};

/** Two members who share no flat must always be left, or nobody could agree to anything any more. False when these people can't leave the committee yet. */
export const enoughWithout = (setup: Setup, person: Person, gone: string[]) => {
  const here = getPeople(person, setup);
  if (!here.some((p) => p.role === 'committee' && gone.includes(p.id))) return true;
  const members = here.filter((p) => p.role === 'committee' && !gone.includes(p.id));
  return members.some((a) => members.some((b) => mayAnswer(a, b)));
};

/** One member asks for someone to join the committee. Nothing changes for that person until a second member agrees. */
export function askToJoin(setup: Setup, person: Person, id: string, on: string): Setup {
  const right = getPeople(person, setup).some((p) => p.id === id && p.role === 'resident') && !joinAsks(setup, person).some((a) => a.who.id === id);
  return right ? { ...setup, joinAsks: [...setup.joinAsks.filter((a) => a.person !== id), { person: id, by: person.id, on }] } : setup;
}

const endAsk = (setup: Setup, id: string): Setup => ({ ...setup, joinAsks: setup.joinAsks.filter((a) => a.person !== id) });

export function answerJoin(setup: Setup, person: Person, id: string, yes: boolean): Setup {
  if (!joinAsksToAnswer(setup, person).some((a) => a.who.id === id)) return setup;
  return { ...endAsk(setup, id), roles: yes ? { ...setup.roles, [id]: 'committee' } : setup.roles };
}

/** Any member can take a request back, as nobody gains anything by it. */
export const takeBackJoin = (setup: Setup, person: Person, id: string): Setup => (joinAsks(setup, person).some((a) => a.who.id === id) ? endAsk(setup, id) : setup);

/** Another member does it, so the committee is never left empty. Requests they made end with it. */
export const canTakeOff = (person: Person, setup: Setup, id: string) => id !== person.id && getPeople(person, setup).some((p) => p.id === id && p.role === 'committee') && enoughWithout(setup, person, [id]);
export const takeOff = (setup: Setup, person: Person, id: string): Setup =>
  canTakeOff(person, setup, id) ? { ...setup, roles: { ...setup.roles, [id]: 'resident' }, joinAsks: setup.joinAsks.filter((a) => a.by !== id), listAsks: setup.listAsks.filter((a) => a.by !== id) } : setup;

/** Whoever holds a number acts as that person, so nobody else changes a committee member's. */
export const canChangePhone = (person: Person, setup: Setup, id: string) => getPeople(person, setup).some((p) => p.id === id && (p.role !== 'committee' || id === person.id));

/** The old number stops working at once. A request for them to join the committee ends, as the second member would be agreeing to another number. */
export const changePhone = (setup: Setup, person: Person, id: string, phone: string): Setup =>
  canChangePhone(person, setup, id) && /^[0-9]{10}$/.test(phone) && !phoneTaken(phone, setup) ? { ...endAsk(setup, id), phones: { ...setup.phones, [id]: phone } } : setup;

/** Someone new in an open society, once a second member has agreed. They can sign in at once, and see only what happens from now on and what the flat owes. For the committee, they start as a resident until a second member agrees. */
export function moveIn(setup: Setup, person: Person, added: Omit<ListedPerson, 'id' | 'since'>, now = Date.now()): Setup {
  const { name, role, flat, phone, kind } = added;
  const [block, number] = (flat ?? '').split('-');
  const right = person.committee && !!name.trim() && role !== 'guard' && !!kind && /^[0-9]{10}$/.test(phone ?? '') && !phoneTaken(phone!, setup) && !!findFlat(block, number, getFlatBlocks(person));
  if (!right) return setup;
  const id = person.society === 'new' ? `s${Math.max(...setup.people.map((p) => Number(p.id.slice(1)))) + 1}` : `p${people.length + setup.movedIn.length + 1}`;
  const entry: ListedPerson = { ...added, id, name: name.trim(), role: 'resident', since: localIso(now) };
  const next = person.society === 'new' ? { ...setup, people: [...setup.people, entry] } : { ...setup, movedIn: [...setup.movedIn, entry] };
  return role === 'committee' ? askToJoin(next, person, id, localIso(now)) : next;
}

export const checkCode = (phone: string, code: string, setup: Setup) =>
  code === SAMPLE_CODE ? findAccount(phone, setup) : null;

export const checkPin = (setup: Setup, guardId: string, pin: string) => setup.guards.some((g) => g.id === guardId && g.pin === pin);

export function getPerson(id: string, setup: Setup): Person | null {
  const list = running(setup);
  const listed = list.find((p) => p.id === id);
  return listed ? asPerson(list, listed, 'running') : findListed(setup, { id });
}
export const getGate = (id: string, setup = newSetup()): Gate | null => {
  const gate = gates.find((g) => g.id === id);
  return gate ? { ...gate, phone: gatePhone(setup, gate), guards: setup.guards.map(({ id, name }) => ({ id, name })) } : null;
};

/** For the committee only. The made-up new society has none. */
export const getGatePhones = (person: Person, setup: Setup): GatePhone[] =>
  !person.committee ? [] : (setup.gates ?? (person.society === 'running' ? gates.map((g) => ({ id: g.id, number: g.number, phone: gatePhone(setup, g) })) : []));

/** The guards of this person's society, for the committee only. */
export const getGuards = (person: Person, setup: Setup): ListedPerson[] =>
  !person.committee ? [] : person.society === 'running' ? setup.guards.map(({ id, name }) => ({ id, name, role: 'guard', flat: null, phone: null, kind: null })) : setup.people.filter((p) => p.role === 'guard');

const newHere = (person: Person, people: ListedPerson[], today: string) =>
  people.filter((p) => p.id !== person.id && p.flat === person.flat && !!p.since && p.since.slice(0, 10) > (person.since ?? '').slice(0, 10) && p.since.slice(0, 10) >= addDays(today, -NEW_DAYS)).map((p) => p.name);

export function getHome(person: Person, setup: Setup, today = todayIso()): Omit<HomeData, 'credit'> {
  if (person.society === 'new') {
    return { secretaryName: firstOnCommittee(listedNow(setup)), phones: null, upi: null, missing: missingAmount(setup, person), due: dueFor(setup, person.flat), visitor: null, newHere: newHere(person, listedNow(setup), today) };
  }
  return {
    secretaryName: secretaryName(setup),
    phones: null, upi: null, missing: null,
    due: unpaidFlats.includes(person.flat) ? { month: '2026-12', amount: MONTHLY, earlier: 0, by: '2026-12-31' } : null,
    visitor: visitors.find((v) => v.flat === person.flat) ?? null,
    newHere: newHere(person, running(setup), today),
  };
}

/** The newest receipt for this person's own flat. */
export const getLastReceipt = (person: Person, setup: Setup) =>
  person.society === 'new' ? lastReceipt(setup, person.flat, person.since) : (receipts.find((r) => isOwn(person, r.flat, r.paidOn)) ?? null);

/** Only for committee members; the database must enforce the same rule. */
export function getCommittee(person: Person, setup: Setup): CommitteeData | null {
  if (!person.committee) return null;
  if (person.society === 'new') {
    const last = lastBilled(setup);
    if (!last) return null;
    const monthlyAmount = setup.bills.find((b) => b.month === last)!.amount;
    // What each flat had to pay once the newest bills were out.
    const toPay = newFlats.reduce((sum, flat) => {
      const before = setup.payments.filter((p) => p.flat === flat && p.result === 'found' && p.month !== last).reduce((all, p) => all + p.amount, 0);
      return sum + Math.max(0, billedTo(setup, flat)!.amount - before);
    }, 0);
    return {
      blocks: newBlocks,
      monthlyAmount,
      earlier: toPay - newFlats.length * monthlyAmount,
      owing: newFlats.map((flat) => ({ flat, amount: dueFor(setup, flat)?.amount ?? 0 })).filter((o) => o.amount > 0),
      paymentsToCheck: paymentsFor(setup, person),
    };
  }
  return {
    blocks,
    monthlyAmount: MONTHLY,
    earlier: 0,
    owing: unpaidFlats.map((flat) => ({ flat, amount: MONTHLY })),
    paymentsToCheck: payments.filter((p) => p.flat !== person.flat),
  };
}

/** Maintenance found in the bank in one month, for the whole society. Everyone may see it. */
export function getMoneyIn(person: Person, setup: Setup, checks: Checks, month: string) {
  if (person.society === 'new') return setup.payments.reduce((total, p) => (p.reportedAt.startsWith(month) ? total + reached(p) : total), 0);
  const flats = blocks.reduce((total, b) => total + b.floors * b.flatsPerFloor, 0);
  if (month === '2026-11') return flats * MONTHLY;
  return month === '2026-12' ? (flats - unpaidFlats.length) * MONTHLY + payments.reduce((total, p) => total + foundIn(checks, p), 0) : 0;
}

export const getBlocks = () => blocks.map((b) => b.name);

/** "B" and "402" make B-402, or null when the block has no such flat. */
export function findFlat(name: string, number: string, within = blocks) {
  const block = within.find((b) => b.name === name);
  const floor = Math.floor(Number(number) / 100);
  const unit = Number(number) % 100;
  return block && floor >= 1 && floor <= block.floors && unit >= 1 && unit <= block.flatsPerFloor ? `${name}-${Number(number)}` : null;
}

/** Everyone logged at this gate who may still be inside. */
export function getVisits(account: Account | null): Visit[] {
  if (account?.kind !== 'gate') return [];
  return [
    { id: 'i1', name: 'Priya', flat: 'C-204', minutesAgo: 25 },
    { id: 'i2', name: 'Dipak', flat: 'A-504', minutesAgo: 40 },
  ].map(({ minutesAgo, ...visitor }) => {
    const at = Date.now() - minutesAgo * 60_000;
    return { ...visitor, reason: 'Guest', phone: '9800000099', guardId: 'u1', code: null, askedAt: at, answer: { result: 'in', how: 'app', at }, done: true, leftAt: null };
  });
}

/** The last 14 days, today first. */
export const getVisitorCounts = (person: Person) =>
  [6, 21, 34, 29, 17, 15, 19, 16, 20, 31, 27, 14, 18, 0].map((visits, i) => ({ date: addDays(todayIso(), -i), visits: person.committee && person.society === 'running' ? visits : 0 }));

/** Stands in for the flat's own phone: block A says yes and block B says no after 6 seconds, or wants a delivery left at the gate; block C never answers. */
export function getFlatReply({ flat, reason, askedAt }: Visit, now: number): FlatAnswer | null {
  const at = askedAt + 6000;
  if (now < at || flat.startsWith('C')) return null;
  return { result: flat.startsWith('A') ? 'in' : reason === 'Delivery' ? 'gate' : 'out', how: 'app', at };
}

/** What the made-up C-204 expects today. Each works once. */
const toldByFlat = [
  { flat: 'C-204', company: 'Swiggy', plate: null, answer: 'in' },
  { flat: 'C-204', company: 'Amazon', plate: null, answer: 'gate' },
  { flat: 'C-204', company: null, plate: '4821', answer: 'in' },
] as const;

export const getToldAnswer = (visits: Visit[], { flat, company, plate }: Pick<Visit, 'flat' | 'company' | 'plate'>) => {
  const fits = (told: (typeof toldByFlat)[number], v: Pick<Visit, 'flat' | 'company' | 'plate'>) => told.flat === v.flat && (told.company ? told.company === v.company : told.plate === v.plate);
  const told = toldByFlat.find((each) => fits(each, { flat, company, plate }));
  return told && !visits.some((v) => v.answer?.how === 'told' && fits(told, v)) ? told.answer : null;
};

const guestCodes = [
  { code: '482913', name: 'Nilima', flat: 'B-402', forToday: true },
  { code: '730164', name: 'Farhan', flat: 'A-101', forToday: false },
];

/** Makes a one-day code. The server must do this, so that the gate knows the code and nobody can guess the next one. */
export function makeGuestCode(name: string, existing: ExpectedGuest[]): ExpectedGuest {
  const taken = [...existing, ...guestCodes].map((g) => g.code);
  let code;
  do code = String(100_000 + Math.floor(Math.random() * 900_000));
  while (taken.includes(code));
  return { id: code, name, code, madeAt: localIso(Date.now()) };
}

/** The guest a code belongs to, or why it is refused. A code works once, on its own day. */
export function checkGuestCode(code: string, visits: Visit[]): { name: string; flat: string } | 'wrong' | 'old' | 'used' {
  const guest = guestCodes.find((g) => g.code === code);
  if (!guest) return 'wrong';
  if (!guest.forToday) return 'old';
  return visits.some((v) => v.code === code) ? 'used' : { name: guest.name, flat: guest.flat };
}
