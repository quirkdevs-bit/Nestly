import { createContext, use, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';

import { answerJoin, askToJoin, canMoveOut, changePhone, checkCode, enoughWithout, checkGuestCode, checkPin, findAccount, getCommittee, getGate, getHome, getLastReceipt, getMoneyIn, getPeople, phoneTaken, takeBackJoin, takeOff, getPerson, getVisitorCounts, getVisits, makeGuestCode, secretaryName, type Account } from '@/data/sample';
import type { AskResult, EnterResult } from '@/data/online';
import { newAnswered, sampleArrivals, type Answered } from '@/data/arrivals';
import { acceptMissing, checkedPayments, checkPayment, correctPayment, ownPaymentState, reportPayment } from '@/data/payments';
import { addGuard, addPerson, answerUpi, checkOldDue, earlierDues, FIRST_PERSON, lastBilled, NEW_SOCIETY, newFlats, newSetup, openSociety, readyForBills, removeGuard, removePerson, sendBills, setGuardPin, setKind, setMonthlyAmount, setRole, undoOldDue, undoPeople, writeUpi } from '@/data/setup';
import type { Alerts, Arrival, Billing, CheckResult, Checks, CheckSaved, CommitteeData, Consent, EmergencyContact, EmergencyNumbers, Expected, ExpectedGuest, Extras, FlatAnswer, Gate, GateWork, Helper, HelperDay, HomeData, HomeKind, OtherMoney, Parcel, PaymentReport, PaymentState, Person, Receipt, ReminderSaved, Role, Setup, SetupWork, SharedWork, StatementDraft, Visit, VisitDraft, VisitorAnswer } from '@/data/types';
import { creditOf, creditToHold, holdCredit, payBack, undoPayBack } from '@/data/credits';
import { addExpense, cancelExpense, canSeeAccounts, setTenantsSeeAccounts } from '@/data/expenses';
import { newExtras } from '@/data/extras';
import { addHelper, daysOf, endHelper, helperCame, helperLeft, helpArrivals, helpersAtGate, helpersOf, newHelp, setHelperTell, undoCame } from '@/data/helpers';
import { answerRequest, askForHall, cancelBooking, holdsMany, setHall } from '@/data/hall';
import { addExpected, answerOf, changeAnswer, finish, newParcel, newVisit, recordCall, setLeft } from '@/data/visits';
import { foundIn } from '@/data/summary';
import { answerList, askGateNumber, askNumber, askToAdd, listAsksToAnswer, takeBackList } from '@/data/list-asks';
import { draftStatement, publishStatement, writeOpening } from '@/data/statements';
import { markNoticesRead, sendNotice, takeDownNotice } from '@/data/notices';
import { agreement, newConsent, pageChanged, readConsents, stopConsents, stoppedAgreeing } from '@/data/privacy';
import { answerProblem, markSeen, reportProblem, undoAnswer } from '@/data/problems';
import { addSafetyItem, removeSafetyItem, renewSafetyItem, setFireNeeded } from '@/data/safety';
import { askToMove, cancelMove, canConfirm, closeMoves, leavers } from '@/data/moving';
import { addWaterTime, removeWaterTime, undoWaterCame, waterCame, waterStopped } from '@/data/water';
import { localIso, todayIso, type Language } from '@/i18n/translate';
import { load, save } from '@/storage';

const KEY = 'nestly.account';
const CONSENTS = 'nestly.consents';

export type Session = { person: Person | null; gate: Gate | null; guard: Gate['guards'][number] | null; setup: Setup; extras: Extras };

/** Which areas a sign-in opens. The one place in the app where roles turn into access.
    `online`: only what is connected to the server opens, so made-up data is never shown as real.
    There, `committee` and `accounts` say whether the server gave them the society's figures and its accounts.
    `stage` is how far a new society has come: the first person is setting it up, or its first bills are not out yet. */
export function accessFor({ person, gate, guard, setup, extras }: Session, online?: { committee: boolean; accounts: boolean; stage?: 'setup' | 'starting' | null }) {
  if (online) {
    if (person && online.stage === 'setup') return { ...closed, setup: true };
    const member = !!person?.committee;
    const payments = member && online.committee;
    const starting = member && online.stage === 'starting';
    return { ...closed, signedOut: !person && !gate, resident: !!person, shared: !!person, sharedWork: member, accounts: !!person && online.accounts, startShift: !!gate && !guard, guard: !!gate && !!guard, committee: payments || starting, starting, payments, bills: member };
  }
  const settingUp = person?.id === FIRST_PERSON && !setup.finished;
  const member = !!person?.committee && !settingUp;
  return {
    ...closed,
    signedOut: !person && !gate,
    /** The first person of a new society, before it opens. */
    setup: settingUp,
    resident: !!person && !settingUp,
    /** What residents have besides their home and maintenance: notices, broken things, the hall and safety. */
    shared: !!person && !settingUp,
    /** What the committee does with them, adding expenses, making the statements, people, and the app's settings. */
    sharedWork: member,
    /** Society accounts, their bills, the expense report and the monthly statements. */
    accounts: !!person && !settingUp && canSeeAccounts(extras, person),
    /** The committee's home. */
    committee: member,
    /** Committee of a new society that has not sent its first bills. */
    starting: member && person.society === 'new' && !setup.bills.length,
    bills: member && person.society === 'new',
    payments: member && (person.society === 'running' || !!setup.bills.length),
    startShift: !!gate && !guard,
    guard: !!gate && !!guard,
  };
}

/** The screen each kind of sign-in lands on. Closed screens send people here. */
export function landingFor(access: ReturnType<typeof accessFor>) {
  if (access.signedOut) return 'index';
  if (access.consent) return 'consent';
  if (access.startShift) return 'duty';
  if (access.setup) return 'setup';
  return access.guard ? 'gate' : 'home';
}

/** Nothing opens for a person, or a guard on shift, who has not agreed to the privacy page as it is now. */
export const untilAgreed = (access: ReturnType<typeof accessFor>, agreed: boolean) => (agreed || access.signedOut || access.startShift ? access : { ...closed, consent: true });

/** Reads a saved account, ignoring anything damaged or no longer on the society's list. */
export function readAccount(saved: string | null): Account | null {
  if (!saved) return null;
  try {
    const { kind, id } = JSON.parse(saved);
    if (kind === 'person' && getPerson(id, newSetup())) return { kind, id };
    if (kind === 'gate' && getGate(id)) return { kind, id };
  } catch {
    // Damaged value: treat as signed out.
  }
  return null;
}

const closed = { signedOut: false, consent: false, setup: false, resident: false, shared: false, sharedWork: false, accounts: false, committee: false, starting: false, bills: false, payments: false, startShift: false, guard: false };

export type NewPerson = { name?: string; role?: Role; flat?: string; kind?: HomeKind };

export type SessionValue = Session & {
  ready: boolean;
  /** Whether this app talks to the server, or runs on made-up data. */
  online: boolean;
  /** Set when the server can't be reached and there is nothing to show. Trying again is all there is to do. */
  tryAgain: (() => void | Promise<unknown>) | null;
  askForCode: (phone: string) => Promise<{ result: AskResult; call?: string }>;
  /** Signs in when the code is right. */
  enterCode: (phone: string, code: string) => Promise<EnterResult>;
  home: HomeData | null;
  societyName: string;
  /** Null for everyone but the committee, and until a society is ready for its first bills. */
  billing: Billing | null;
  /** Maintenance found in the bank in one month, for the whole society. */
  moneyIn: (month: string) => number;
  /** The statement to make next, as it stands now. Null until the opening balance is written. */
  nextStatement: (other: OtherMoney | null) => StatementDraft | null;
  /** The newest receipt of this person's own flat. */
  receipt: Receipt | null;
  /** The society's figures, for the committee only. */
  committee: CommitteeData | null;
  access: ReturnType<typeof accessFor>;
  /** The answer that stands: someone else at home, or the guard's call, may have been first. */
  answerVisitor: (visitorId: string, answer: VisitorAnswer) => Promise<FlatAnswer['result'] | 'away'>;
  /** Newest first. Old days' codes stay until sign-out but are no longer shown. */
  guests: ExpectedGuest[];
  /** `taken`: it was used or cancelled already. */
  cancelGuest: (id: string) => Promise<'saved' | 'taken' | 'away'>;
  makeGuest: (name: string) => Promise<ExpectedGuest | 'many' | 'away'>;
  /** Deliveries and cabs this home expects today, newest first. */
  expected: Expected[];
  expect: (wanted: Omit<Expected, 'id' | 'madeAt'>) => Promise<{ id: string } | 'many' | 'away'>;
  /** `taken`: it has come, or was cancelled already. */
  cancelExpected: (id: string) => Promise<'saved' | 'taken' | 'away'>;
  privacy: {
    who: 'resident' | 'guard';
    agreed: Consent | null;
    /** They agreed to an older page. */
    changed: boolean;
    /** Both are false when it could not be saved. */
    agree: (language: Language) => Promise<boolean>;
    /** Signs a person out, or ends the guard's shift. */
    stop: () => Promise<boolean>;
    /** For the committee: when this person or guard stopped agreeing. */
    stopped: (id: string) => string | null;
  };
  emergency: EmergencyNumbers;
  /** Null takes them off. False when it could not be saved. */
  setContact: (contact: EmergencyContact | null) => Promise<boolean>;
  /** Kept at the gate for this flat, oldest first. */
  parcels: Parcel[];
  collectParcel: (parcel: Parcel, collected: boolean) => Promise<boolean>;
  /** Visitors and daily help of the last 90 days. */
  arrivals: () => Promise<Arrival[] | 'away'>;
  /** People who come to this flat most days. */
  helpers: Helper[];
  helperWork: {
    /** `taken`: this flat has that number already. `no`: they said lately that they don't work here. */
    add: (helper: Pick<Helper, 'name' | 'phone' | 'kind'>) => Promise<'saved' | 'taken' | 'many' | 'no' | 'away'>;
    /** `taken`: someone else at home was first. */
    end: (id: string) => Promise<'saved' | 'taken' | 'away'>;
    /** Messages to this home when they come and leave. False when it could not be saved. */
    tell: (id: string, on: boolean) => Promise<boolean>;
    /** This month and the last, newest first. */
    days: (helper: Pick<Helper, 'id' | 'helperId'>) => Promise<HelperDay[] | 'away'>;
  };
  /** Where this flat's payment stands. */
  payment: PaymentState | null;
  /** False when it could not be saved. */
  setPayment: (report: PaymentReport | null) => Promise<boolean>;
  /** Committee answers this session. Saved with the society once there is a server. */
  checks: Checks;
  setCheck: (paymentId: string, result: CheckResult | number | null) => Promise<CheckSaved>;
  /** The member has left the checking screen, so Undo closes and receipts go out. */
  finishChecking: () => void;
  reminded: string[];
  addReminder: (flat: string) => Promise<ReminderSaved>;
  shared: SharedWork;
  gateWork: GateWork;
  alerts: Alerts;
  draft: VisitDraft;
  setDraft: Dispatch<SetStateAction<VisitDraft>>;
  /** What a new society's first person and committee do before its first bills. */
  setupWork: SetupWork;
  /** Every flat of the society, for the committee online. The made-up societies have the same number of flats on every floor. */
  flats: string[] | null;
  /** What has been filled in so far for someone being added to the list. */
  newPerson: NewPerson;
  setNewPerson: Dispatch<SetStateAction<NewPerson>>;
  signOut: () => void;
};

const nothing = () => {};
/** Made-up data comes from no server, so nothing can send an alert. */
const noAlerts: Alerts = { state: null, offer: false, turnOn: async () => 'off', notNow: nothing, tapped: null, opened: nothing };

export const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [guardId, setGuardId] = useState<string | null>(null);
  const [visitorAnswer, setVisitorAnswer] = useState<Answered | null>(null);
  const [guests, setGuests] = useState<ExpectedGuest[]>([]);
  const [expected, setExpected] = useState<Expected[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [payment, setPayment] = useState<PaymentReport | null>(null);
  const [checks, setChecks] = useState<Checks>({});
  const [reminded, setReminded] = useState<string[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [draft, setDraft] = useState<VisitDraft>({});
  const [setup, setSetup] = useState<Setup>(newSetup);
  const [societies, setSocieties] = useState(() => newExtras(todayIso()));
  const [newPerson, setNewPerson] = useState<NewPerson>({});
  const [contacts, setContacts] = useState<Record<string, EmergencyContact | null>>({});
  const [consents, setConsents] = useState<Consent[]>([]);
  const [help, setHelp] = useState(() => newHelp());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([load(KEY), load(CONSENTS)]).then(([saved, agreed]) => {
      setConsents(readConsents(agreed));
      const known = readAccount(saved);
      setAccount(known);
      setVisits(getVisits(known));
      setReady(true);
    });
  }, []);

  const value = useMemo<SessionValue>(() => {
    const person = account?.kind === 'person' ? getPerson(account.id, setup) : null;
    const gate = account?.kind === 'gate' ? getGate(account.id, setup) : null;
    const guard = gate?.guards.find((g) => g.id === guardId) ?? null;
    const society = person?.society === 'new' ? 'new' : 'running';
    const session = { person, gate, guard, setup, extras: societies[society] };
    const me = person?.id ?? guard?.id;
    const keepConsents = (next: Consent[]) => {
      setConsents(next);
      save(CONSENTS, JSON.stringify(next));
    };
    const change = (next: Account | null) => {
      setAccount(next);
      setGuardId(null);
      setVisitorAnswer(null);
      setGuests([]);
      setExpected([]);
      setParcels([]);
      setPayment(null);
      setChecks({});
      setReminded([]);
      setVisits(getVisits(next));
      setDraft({});
      setNewPerson({});
      save(KEY, next && JSON.stringify(next));
    };
    // A society set up in the app keeps its payments with the society, so they pass between residents and the committee.
    const shared = person?.society === 'new' ? person : null;
    const setExtras = (change: (extras: Extras) => Extras) => setSocieties((all) => ({ ...all, [society]: change(all[society]) }));
    const moneyIn = (month: string) => (person ? getMoneyIn(person, setup, checks, month) : 0);
    /** Credit keeps the number to call if they move out. */
    const moveCredits = (old: string, phone: string) => setExtras((e) => ({ ...e, credits: e.credits.map((c) => (c.phone === old && !c.heldOn ? { ...c, phone } : c)) }));
    /** Changes the notices or broken things as this person. */
    const as = (change: (extras: Extras, person: Person, now: string) => Extras) => person && setExtras((e) => change(e, person, localIso(Date.now())));
    return {
      ...session,
      ready,
      online: false,
      alerts: noAlerts,
      tryAgain: null,
      askForCode: async (phone) => (findAccount(phone, setup) ? { result: 'sent' } : { result: 'not_listed', call: secretaryName(setup) }),
      enterCode: async (phone, code) => {
        const found = checkCode(phone, code, setup);
        if (found) change(found);
        return found ? 'in' : 'wrong';
      },
      home: person && { ...getHome(person, setup), credit: creditOf(societies[society], person.flat), ...(visitorAnswer && { visitor: null }) },
      societyName: society === 'new' ? NEW_SOCIETY : 'Green View',
      billing: person?.committee && person.society === 'new' && (readyForBills(setup) || setup.bills.length) ? { monthlyAmount: setup.monthlyAmount, flats: newFlats.length, last: lastBilled(setup), earlier: setup.bills.length ? 0 : earlierDues(setup) } : null,
      moneyIn,
      nextStatement: (other) => draftStatement(societies[society], moneyIn, other),
      receipt: person && getLastReceipt(person, setup),
      committee: person && getCommittee(person, setup),
      access: untilAgreed(accessFor(session), !!me && !!agreement(consents, me)),
      answerVisitor: async (_, answer) => {
        const visitor = person && getHome(person, setup).visitor;
        if (visitor) setVisitorAnswer(newAnswered(visitor, answer));
        if (visitor && answer === 'gate') setParcels([newParcel(visitor)]);
        return answer;
      },
      privacy: {
        who: gate ? 'guard' : 'resident',
        agreed: me ? agreement(consents, me) : null,
        changed: !!me && pageChanged(consents, me),
        agree: async () => {
          if (me) keepConsents([...consents, newConsent(me)]);
          return true;
        },
        stop: async () => {
          if (me) keepConsents(stopConsents(consents, me));
          if (person) {
            setContacts((all) => ({ ...all, [person.id]: null }));
            change(null);
          } else setGuardId(null);
          return true;
        },
        stopped: (id) => stoppedAgreeing(consents, id),
      },
      emergency: { guard: null, contact: (person && contacts[person.id]) ?? null },
      setContact: async (contact) => {
        if (person) setContacts((all) => ({ ...all, [person.id]: contact }));
        return true;
      },
      parcels,
      collectParcel: async (parcel, collected) => {
        setParcels((all) => [...all.filter((p) => p.id !== parcel.id), ...(collected ? [] : [parcel])]);
        return true;
      },
      guests,
      makeGuest: async (name) => {
        const guest = makeGuestCode(name, guests);
        setGuests([guest, ...guests]);
        return guest;
      },
      cancelGuest: async (id) => {
        setGuests((all) => all.filter((g) => g.id !== id));
        return 'saved';
      },
      expected,
      expect: async (wanted) => {
        const { all, id } = addExpected(expected, wanted);
        setExpected(all);
        return { id };
      },
      cancelExpected: async (id) => {
        setExpected((all) => all.filter((e) => e.id !== id));
        return 'saved';
      },
      arrivals: async () => (person ? [...sampleArrivals(person, visitorAnswer), ...helpArrivals(help, person)] : []),
      helpers: person ? helpersOf(help, person) : [],
      helperWork: {
        add: async (helper) => {
          const next = person && addHelper(help, person, helper);
          if (!next) return 'taken';
          setHelp(next);
          return 'saved';
        },
        end: async (id) => {
          if (person) setHelp((h) => endHelper(h, person, id));
          return 'saved';
        },
        tell: async (id, on) => {
          if (person) setHelp((h) => setHelperTell(h, person, id, on));
          return true;
        },
        days: async ({ id }) => daysOf(help, id),
      },
      payment: (shared && ownPaymentState(setup, shared)) ?? payment,
      setPayment: async (report) => {
        const reported = report === 'paid' || report === 'unsure';
        setPayment(shared && reported ? null : report);
        if (shared && report !== 'opened') setSetup((s) => (reported ? reportPayment(s, shared, report) : acceptMissing(s, shared)));
        return true;
      },
      checks,
      setCheck: async (id, result) => {
        if (shared) setSetup((s) => checkPayment(s, shared, id, result));
        else setChecks(({ [id]: _, ...others }) => (result ? { ...others, [id]: result } : others));
        return 'saved';
      },
      finishChecking: nothing,
      reminded,
      addReminder: async (flat) => {
        setReminded((flats) => [...flats, flat]);
        return 'saved';
      },
      gateWork: {
        visits,
        stale: false,
        answerOf,
        // The shift is not saved: a restarted gate phone asks for the guard's PIN again.
        startShift: async (id, pin) => {
          if (!gate || !checkPin(setup, id, pin)) return 'wrong';
          setGuardId(id);
          return 'ok';
        },
        endShift: () => {
          setGuardId(null);
          setDraft({});
        },
        newEntry: () => `v${visits.length + 1}`,
        askFlat: async (_, details) => {
          const visit = newVisit(visits, { ...details, guardId: guardId! });
          setVisits([...visits, visit]);
          return visit.id;
        },
        numberToCall: async () => 'none',
        recordCall: async (id, result) => {
          setVisits((all) => recordCall(all, id, result, Date.now()));
          return true;
        },
        changeAnswer: async (id, result) => {
          setVisits((all) => changeAnswer(all, id, result, Date.now()));
          return true;
        },
        finish: (id) => setVisits((all) => finish(all, id, Date.now())),
        setLeft: async (id, left) => {
          setVisits((all) => setLeft(all, id, left ? Date.now() : null));
          return true;
        },
        takeCode: async (code) => {
          const guest = checkGuestCode(code, visits);
          if (typeof guest === 'string') return guest;
          const visit = newVisit(visits, { ...guest, reason: 'Guest', phone: null, guardId: guardId! }, code);
          setVisits([...visits, visit]);
          return { id: visit.id };
        },
        helpers: helpersAtGate(help),
        readHelpers: nothing,
        helperCame: async (id, said) => {
          const next = helperCame(help, id, said);
          setHelp(next);
          const works = next.homes.some((h) => h.helperId === id && h.worksHere);
          return works ? { id: next.entries.findLast((e) => e.helperId === id)!.id } : 'none';
        },
        undoCame: async (id, said) => {
          setHelp((h) => undoCame(h, id, said));
          return true;
        },
        helperLeft: async (id, left) => {
          setHelp((h) => helperLeft(h, id, left ? Date.now() : null));
          return true;
        },
        water: societies[society].water,
        waterCame: async () => {
          const { water, id } = waterCame(societies[society].water, Date.now());
          setExtras((e) => ({ ...e, water }));
          return id;
        },
        undoWaterCame: async (id) => {
          setExtras((e) => ({ ...e, water: undoWaterCame(e.water, id) }));
          return true;
        },
        waterStopped: async (id, stopped) => {
          setExtras((e) => ({ ...e, water: waterStopped(e.water, id, stopped ? Date.now() : null) }));
          return true;
        },
      },
      draft,
      setDraft,
      setupWork: {
        confirmFlats: async () => {
          setSetup((s) => ({ ...s, flatsOk: true }));
          return true;
        },
        confirmPeople: async () => {
          setSetup((s) => ({ ...s, peopleOk: true, lastChange: null }));
          return true;
        },
        open: async () => {
          setSetup(openSociety);
          return true;
        },
        finish: () => setSetup((s) => ({ ...s, finished: true })),
        // The made-up society has no gate phone, so a guard's secret number has nowhere to go.
        add: async ({ pin: _, ...added }) => {
          setSetup((s) => addPerson(s, added));
          return 'saved';
        },
        setRole: async (id, role) => {
          setSetup((s) => setRole(s, id, role));
          return true;
        },
        setKind: async (id, kind) => {
          setSetup((s) => setKind(s, id, kind));
          return true;
        },
        setPin: async () => true,
        remove: async (id) => {
          setSetup((s) => removePerson(s, id));
          return true;
        },
        undo: async () => {
          setSetup(undoPeople);
          return true;
        },
        writeUpi: async (id) => {
          if (person) setSetup((s) => writeUpi(s, person, id));
          return true;
        },
        answerUpi: async (right) => {
          if (person) setSetup((s) => answerUpi(s, person, right));
          return 'saved';
        },
        checkOldDue: async (flat, amount) => {
          if (person) setSetup((s) => checkOldDue(s, person, flat, amount));
          return 'saved';
        },
        undoOldDue: async (flat, before) => {
          if (person) setSetup((s) => undoOldDue(s, person, flat, before));
          return 'saved';
        },
      },
      shared: {
        sendNotice: async (words) => {
          as((e, p, now) => sendNotice(e, p, words, now));
          return true;
        },
        takeDownNotice: async (id) => {
          as((e, p) => takeDownNotice(e, p, id));
          return true;
        },
        readNotices: () => as(markNoticesRead),
        report: async (report) => {
          as((e, p, now) => reportProblem(e, p, report, now));
          return 'sent';
        },
        answerProblem: async (id, state) => {
          as((e, p, now) => (state ? answerProblem(e, p, id, state, now) : undoAnswer(e, p, id)));
          return 'saved';
        },
        seeProblem: (id) => as((e, p) => markSeen(e, p, id)),
        askForHall: async (ask) => {
          if (person && holdsMany(societies[society], person, todayIso())) return 'many';
          as((e, p) => askForHall(e, p, ask, todayIso()));
          return 'sent';
        },
        answerHall: async (id, yes) => {
          as((e, p) => answerRequest(e, p, id, yes));
          return 'saved';
        },
        cancelHall: async (id) => {
          as((e, p) => cancelBooking(e, p, id));
          return 'saved';
        },
        setHall: async (to) => {
          as((e, p) => setHall(e, p, to));
          return true;
        },
        addSafety: async (item) => {
          as((e, p) => addSafetyItem(e, p, item));
          return true;
        },
        renewSafety: async (id, dueOn) => {
          as((e, p) => renewSafetyItem(e, p, id, dueOn, todayIso()));
          return 'saved';
        },
        setFireNeeded: async (kind, needed) => {
          as((e, p) => setFireNeeded(e, p, kind, needed));
          return true;
        },
        addWaterTime: async (time) => {
          const water = person && addWaterTime(societies[society].water, person, time);
          if (!water) return 'taken';
          setExtras((e) => ({ ...e, water }));
          return 'saved';
        },
        removeWaterTime: async (id) => {
          as((e, p) => ({ ...e, water: removeWaterTime(e.water, p, id) }));
          return true;
        },
        removeSafety: async (id) => {
          as((e, p) => removeSafetyItem(e, p, id));
          return true;
        },
        photoLink: async (photo) => photo,
        addExpense: async (expense) => {
          as((e, p) => addExpense(e, p, expense, todayIso()));
          return 'sent';
        },
        cancelExpense: async (id, reason) => {
          as((e, p) => cancelExpense(e, p, id, reason, todayIso()));
          return 'saved';
        },
        setTenantsSeeAccounts: async (on) => {
          as((e, p) => setTenantsSeeAccounts(e, p, on));
          return true;
        },
        setMonthlyAmount: async (amount) => {
          if (person) setSetup((s) => setMonthlyAmount(s, person, amount));
          return true;
        },
        sendBills: async (month) => {
          if (person) setSetup((s) => sendBills(s, person, month));
          return 'sent';
        },
        addPerson: async (added) => {
          if (phoneTaken(added.phone, setup)) return 'phone';
          if (person) setSetup((s) => askToAdd(s, person, added));
          return 'saved';
        },
        addGuard: async (name, pin) => {
          if (person) setSetup((s) => addGuard(s, person, name, pin));
          return true;
        },
        setGuardPin: async (id, pin) => {
          if (person) setSetup((s) => setGuardPin(s, person, id, pin));
          return true;
        },
        removeGuard: async (id) => {
          if (person) setSetup((s) => removeGuard(s, person, id));
          return true;
        },
        moveOut: async (id) => {
          if (!person || !canMoveOut(person, setup, id)) return { held: 0 };
          const everyone = getPeople(person, setup);
          const staying = everyone.filter((p) => p.id !== id);
          const flat = everyone.find((p) => p.id === id)!.flat!;
          setSetup((s) => ({ ...s, movedOut: [...s.movedOut, id] }));
          setExtras((e) => closeMoves(holdCredit(e, staying, flat, todayIso()), todayIso(), (m) => m.person === id));
          return { held: creditToHold(societies[society], staying, flat) };
        },
        askToMove: async (move) => {
          as((e, p) => askToMove(e, p, move));
          return 'saved';
        },
        cancelMove: async () => {
          as((e, p) => cancelMove(e, p));
          return true;
        },
        closeMove: async (id) => {
          const today = todayIso();
          const move = societies[society].moves.find((m) => m.id === id);
          if (!person || !move || !canConfirm(person, move, today)) return 'taken';
          const everyone = getPeople(person, setup);
          const gone = leavers(everyone, move).map((p) => p.id);
          if (!enoughWithout(setup, person, gone)) return 'taken';
          const staying = everyone.filter((p) => !gone.includes(p.id));
          setSetup((s) => ({ ...s, movedOut: [...s.movedOut, ...gone] }));
          setExtras((e) => closeMoves(holdCredit(e, staying, move.flat, today), today, (m) => m.id === id));
          return { held: creditToHold(societies[society], staying, move.flat) };
        },
        changePhone: async (id, phone) => {
          const own = id === person?.id;
          const next = person && (own ? changePhone : askNumber)(setup, person, id, phone);
          if (!next || next === setup) return 'taken';
          setSetup(next);
          if (own) moveCredits(person.phone, phone);
          return own ? 'saved' : 'asked';
        },
        changeGatePhone: async (id, phone) => {
          const next = person && askGateNumber(setup, person, id, phone);
          if (!next || next === setup) return 'taken';
          setSetup(next);
          return 'asked';
        },
        answerList: async (id, yes) => {
          const ask = person && listAsksToAnswer(setup, person).find((a) => a.id === id);
          if (!ask) return 'taken';
          setSetup(answerList(setup, person, id, yes));
          if (yes && ask.who?.phone && ask.phone) moveCredits(ask.who.phone, ask.phone);
          return 'saved';
        },
        takeBackList: async (id) => {
          if (person) setSetup((s) => takeBackList(s, person, id));
          return true;
        },
        // There is only this phone.
        signOutPhones: async () => true,
        signOutGate: async () => true,
        askToJoin: async (id) => {
          if (person) setSetup((s) => askToJoin(s, person, id, todayIso()));
          return true;
        },
        takeBackJoin: async (id) => {
          if (person) setSetup((s) => takeBackJoin(s, person, id));
          return true;
        },
        takeOff: async (id) => {
          if (person) setSetup((s) => takeOff(s, person, id));
          return true;
        },
        answerJoin: async (id, yes) => {
          if (person) setSetup((s) => answerJoin(s, person, id, yes));
          return 'saved';
        },
        payBack: async (id, on) => {
          as((e, p) => payBack(e, p, id, on, todayIso()));
          return 'saved';
        },
        undoPayBack: async (id) => {
          as((e, p) => undoPayBack(e, p, id));
          return 'saved';
        },
        writeOpening: async (amount) => {
          as((e, p) => writeOpening(e, p, amount, todayIso()));
          return 'saved';
        },
        publishStatement: async ({ month, other }) => {
          as((e, p) => publishStatement(e, p, month, moneyIn, other, todayIso()));
          return 'saved';
        },
        reporterPhone: async () => 'made-up',
        visitorCounts: async () => (person ? getVisitorCounts(person) : 'away'),
        checkedPayments: async () => {
          if (!person) return 'away';
          if (shared) return checkedPayments(setup, shared, (id) => getPerson(id ?? '', setup)?.name ?? '');
          const all = getCommittee(person, setup)?.paymentsToCheck ?? [];
          return all.flatMap(({ id, flat, paidBy, amount, reportedAt }) => (checks[id] ? [{ id, flat, paidBy, amount: foundIn(checks, { id, amount }) || amount, reportedAt, result: checks[id] === 'missing' ? 'missing' : 'found', checkedBy: person.name, waiting: all.some((p) => p.flat === flat && !checks[p.id]) }] : []));
        },
        correctCheck: async (id, to) => {
          if (shared) setSetup((s) => correctPayment(s, shared, id, to));
          else setChecks((all) => ({ ...all, [id]: to }));
          return 'saved';
        },
      },
      flats: null,
      newPerson,
      setNewPerson,
      signOut: () => change(null),
    };
  }, [account, guardId, visitorAnswer, guests, expected, parcels, payment, checks, reminded, visits, draft, setup, societies, newPerson, help, contacts, consents, ready]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession needs SessionProvider');
  return value;
}
