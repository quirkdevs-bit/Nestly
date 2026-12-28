import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { keepEmergency } from '@/data/emergency';
import { newExtras } from '@/data/extras';
import { acceptMissing, askForCode, correctCheck, enterCode, finishChecking, leave, loadAccount, loadChecked, noteReminder, reportPayment, saveCheck, visitorCounts, type OnlineAccount } from '@/data/online';
import { addPerson, answerJoin, answerList, changeGatePhone, changePhone, holder, moveOut, payBack, setCommittee, signOutGate, signOutPhones, takeBackList, undoPayBack } from '@/data/online-people';
import { answerVisit, cancelExpected, cancelGuest, collectParcel, expectVisit, forgetCodes, loadVisitor, makeGuest } from '@/data/online-gate';
import { saveContact } from '@/data/online-emergency';
import { loadArrivals } from '@/data/online-arrivals';
import { addHelper, endHelper, loadHelperDays, setHelperTell } from '@/data/online-helpers';
import { addExpense, addSafety, answerHall, answerProblem, askForHall, cancelExpense, cancelHall, photoLink, publishStatement, readNotices, removeSafety, renewSafety, reporterPhone, seeProblem, sendBills, sendNotice, sendReport, setFireNeeded, setHall, setMonthlyAmount, setTenantsSeeAccounts, takeDownNotice, writeOpening } from '@/data/online-shared';
import { askToMove, cancelMove, closeMove } from '@/data/online-moving';
import { addWaterTime, removeWaterTime } from '@/data/online-water';
import { agree, stopAgreeing } from '@/data/online-privacy';
import * as onlineSetup from '@/data/online-setup';
import { agreement, pageChanged, stoppedAgreeing } from '@/data/privacy';
import { newSetup } from '@/data/setup';
import type { Checks, PaymentReport, PaymentState, VisitDraft } from '@/data/types';
import { todayIso } from '@/i18n/translate';
import { useOnlineGate } from '@/online-gate';
import { clearKind } from '@/phone-alerts';
import { server } from '@/server';
import { accessFor, SessionContext, untilAgreed, type NewPerson, type SessionValue } from '@/session';
import { useAlerts } from '@/use-alerts';

/** How often an open home looks for someone at the gate, and reads everything else again. */
const VISITOR_MS = 5000;
const OPENING_MS = 6000;
const EVERYTHING_MS = 60_000;
const noFlats = {};

/** The session of the app that talks to the server. Nothing is kept here that the server should know: every change is sent, then read back. */
export function OnlineSessionProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<OnlineAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [away, setAway] = useState(false);
  /** What was said on this phone: that the payment app was opened, or that they were not sure. */
  const [said, setSaid] = useState<PaymentReport | null>(null);
  /** Answers given on this phone, so that a payment leaves the list at once. */
  const [checks, setChecks] = useState<Checks>({});
  const [newPerson, setNewPerson] = useState<NewPerson>({});
  const [draft, setDraft] = useState<VisitDraft>({});
  /** The last change to a new society's list, and how to take it back. */
  const [listChange, setListChange] = useState<{ name: string; kind: 'saved' | 'removed'; undo: (() => Promise<boolean>) | null } | null>(null);
  /** The first person has opened the society here, and has not yet read what comes next. */
  const [justOpened, setJustOpened] = useState(false);
  const gateWork = useOnlineGate(account?.gate ?? null, account?.flatIds ?? noFlats);
  const answered = useRef(false);
  /** What is being marked as read, or could not be just now, so that it is not sent again meanwhile. */
  const reading = useRef(new Set<string>());
  const [empty] = useState(() => ({ setup: { ...newSetup(), people: [], oldDues: [] }, extras: newExtras(todayIso()).new }));
  /** Counts what was asked for, so that a slow answer never replaces a newer one or signs someone back in. */
  const asked = useRef(0);

  /** Whether there is anything on the screen that a failed read could keep. */
  const loaded = useRef(false);

  /** Reads everything again. `quiet` keeps what is on the screen when the server can't be reached. */
  const refresh = useCallback(async (quiet = false) => {
    const mine = ++asked.current;
    try {
      const next = await loadAccount();
      if (mine !== asked.current) return;
      loaded.current = !!next;
      setAccount(next);
      setAway(false);
      // Answered on another phone, or by the guard's call.
      if (next?.home && !next.home.visitor) clearKind('visitors');
      // Signed in, but no longer on any list: this phone forgets the sign-in.
      if (!next) {
        keepEmergency(null);
        await leave();
      }
      setReady(true);
      return !!next;
    } catch {
      if (mine !== asked.current) return; // The newer question decides what to show.
      if (!quiet || !loaded.current) setAway(true);
    }
    setReady(true);
  }, []);
  // Without internet, renewing a sign-in can take half a minute. The emergency calls must not wait for that: the page goes away by itself if the answer still comes.
  useEffect(() => {
    if (ready) return;
    const enough = setTimeout(() => {
      setAway(true);
      setReady(true);
    }, OPENING_MS);
    return () => clearTimeout(enough);
  }, [ready]);
  // A shift may end because the committee took the guard off the list, so the names are read again.
  const noShift = !!account?.gate && !gateWork.guardId;
  useEffect(() => {
    if (!noShift) return;
    const soon = setTimeout(() => refresh(true));
    return () => clearTimeout(soon);
  }, [noShift, refresh]);

  useEffect(() => {
    // The first read of what is kept on this phone; the screen waits for it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const watching = AppState.addEventListener('change', (state) => {
      const open = state === 'active';
      if (Platform.OS !== 'web') server!.auth[open ? 'startAutoRefresh' : 'stopAutoRefresh']();
      if (open) refresh(true);
    });
    return () => watching.remove();
  }, [refresh]);

  const flatId = account?.person && !account.person.livesElsewhere ? account.flatId : null;
  const flat = account?.person?.flat;
  const signedIn = !!account;
  const alerts = useAlerts(!!account?.person && !!agreement(account.consents, account.person.id), useCallback(() => void refresh(true), [refresh]));
  useEffect(() => {
    if (!signedIn) return;
    const open = () => AppState.currentState !== 'background';
    const everything = setInterval(() => {
      reading.current.clear();
      if (open()) refresh(true);
    }, EVERYTHING_MS);
    const visitors = setInterval(async () => {
      if (!flatId || !flat || !open()) return;
      const mine = asked.current;
      const visitor = await loadVisitor(flatId, flat).catch(() => undefined);
      if (visitor === undefined || mine !== asked.current) return;
      setAccount((now) => (now?.home && now.home.visitor?.id !== visitor?.id ? { ...now, home: { ...now.home, visitor } } : now));
    }, VISITOR_MS);
    return () => {
      clearInterval(everything);
      clearInterval(visitors);
    };
  }, [signedIn, flatId, flat, refresh]);

  const guardPhone = account?.home?.phones?.guard ?? null;
  const { name: contactName, phone: contactPhone } = account?.contact ?? {};
  const isPerson = !!account?.person;
  useEffect(() => {
    if (isPerson) keepEmergency({ guard: guardPhone, contact: contactName && contactPhone ? { name: contactName, phone: contactPhone } : null });
  }, [isPerson, guardPhone, contactName, contactPhone]);

  const finish = useCallback(() => {
    if (answered.current) finishChecking();
    answered.current = false;
  }, []);

  const value = useMemo<SessionValue>(() => {
    const gate = account?.gate ?? null;
    const making = account?.setup;
    const session = { person: account?.person ?? null, gate, guard: gate?.guards.find((g) => g.id === gateWork.guardId) ?? null, setup: account?.people ? { ...empty.setup, people: [...account.people.listed, ...account.people.guards], joinAsks: account.people.asks, listAsks: account.people.listAsks, gates: account.people.gates, ...making?.state, lastChange: listChange && { name: listChange.name, kind: listChange.kind, before: listChange.undo && [] } } : empty.setup, extras: account?.person ? { ...empty.extras, notices: account.notices, problems: account.problems, hall: account.hall, safety: account.safety, fireNotNeeded: account.fireNotNeeded, water: account.water, moves: account.moves, tenantsSeeAccounts: account.tenantsSeeAccounts, expenses: account.accounts?.expenses ?? [], credits: account.people?.held ?? account.accounts?.credits ?? [], books: account.accounts?.books ?? empty.extras.books } : empty.extras };
    const consents = account?.consents ?? [];
    const me = session.person?.id ?? session.guard?.id;
    const checking = account?.payment;
    /** Read again whether it was saved or not: a refusal means something changed. */
    const then = async <T,>(saved: T) => {
      if (saved && saved !== 'away') await refresh(true);
      return saved;
    };
    const named = (id: string) => session.setup.people.find((p) => p.id === id);
    /** The new society's list was changed. */
    const changed = async (name: string, kind: 'saved' | 'removed', undo: (() => Promise<boolean>) | null) => {
      setListChange({ name, kind, undo });
      await refresh(true);
    };
    const read = async (what: string, mark: () => Promise<void>) => {
      if (reading.current.has(what)) return;
      reading.current.add(what);
      try {
        await mark();
        await refresh(true);
        reading.current.delete(what);
      } catch {
        // Tried again with the next minute's read, never at once: the screen would ask without end.
      }
    };
    const signOut = () => {
      alerts.stop(); // First, while the server still knows who this is.
      asked.current++;
      loaded.current = false;
      setAccount(null);
      setSaid(null);
      setChecks({});
      setDraft({});
      setNewPerson({});
      setListChange(null);
      setJustOpened(false);
      gateWork.leaveGate();
      forgetCodes();
      keepEmergency(null);
      leave();
    };
    const payment: PaymentState | null = checking === 'waiting' ? (said === 'unsure' ? 'unsure' : 'paid') : checking === 'missing' ? 'missing' : said === 'opened' ? 'opened' : null;
    return {
      ...session,
      ready,
      online: true,
      tryAgain: away ? () => refresh() : null,
      access: untilAgreed(accessFor(session, { committee: !!account?.society, accounts: !!account?.accounts, stage: making ? (making.first && (!making.state.open || justOpened) ? 'setup' : 'starting') : null }), !!me && !!agreement(consents, me)),
      askForCode: async (phone) => ({ result: await askForCode(phone) }),
      enterCode: async (phone, code) => {
        const result = await enterCode(phone, code);
        if (result === 'in') {
          gateWork.leaveGate();
          setSaid(null);
          // The code was right, but they are on no list, or their society is not open yet.
          if ((await refresh()) === false) return 'closed';
        }
        return result;
      },
      home: account?.home ?? null,
      societyName: account?.societyName ?? '',
      billing: account?.billing ?? null,
      moneyIn: (month) => account?.accounts?.received[month] ?? 0,
      nextStatement: (other) => {
        const next = account?.accounts?.draft;
        return next ? { ...next, other, closing: next.closing + (other?.amount ?? 0) } : null;
      },
      receipt: account?.receipt ?? null,
      committee: account?.society?.data ?? null,
      payment,
      setPayment: async (report) => {
        const flat = account?.flatId;
        const due = account?.home?.due;
        if (!flat || !due) return false;
        if (report === 'paid' || report === 'unsure') {
          if (!(await reportPayment(flat, (checking === 'missing' && account.home?.missing) || due.amount, report))) return false;
        } else if (!report && checking === 'missing' && !(await acceptMissing(flat))) return false;
        setSaid(report);
        if (report === 'opened') return true;
        // Shown at once, so that "Pay" can't come back even if the next read fails.
        setAccount((now) => now && { ...now, payment: report ? 'waiting' : null });
        await refresh(true);
        return true;
      },
      checks,
      setCheck: async (id, result) => {
        const saved = await saveCheck(id, result);
        if (saved === 'away') return saved;
        if (saved === 'saved' && result) {
          answered.current = true;
          setChecks((all) => ({ ...all, [id]: result }));
          refresh(true);
        } else {
          await refresh(true);
          if (saved === 'saved') setChecks(({ [id]: _, ...others }) => others);
        }
        return saved;
      },
      finishChecking: finish,
      reminded: account?.society?.reminded ?? [],
      addReminder: async (flat) => {
        const id = account?.society?.flatIds[flat];
        if (!id) return 'away';
        const saved = await noteReminder(id);
        if (saved !== 'away') await refresh(true);
        return saved;
      },
      shared: {
        sendNotice: async (words) => !!account?.person && then(await sendNotice(account.person.id, words.trim(), account.notices.map((n) => n.id))),
        takeDownNotice: async (id) => then(await takeDownNotice(id)),
        // Newest ones first, so that none is marked before it could be seen.
        readNotices: () =>
          void read('notices', async () => {
            await refresh(true);
            await readNotices();
          }),
        report: async (report) => {
          if (!account?.person || !account.flatId || !account.societyId) return 'away';
          return then(await sendReport({ personId: account.person.id, flatId: account.flatId, society: account.societyId }, report, account.problems.map((p) => p.id)));
        },
        answerProblem: async (id, state) => then(await answerProblem(id, state)),
        seeProblem: (id) => void read(id, () => seeProblem(id)),
        askForHall: async (ask) => (account?.person && account.flatId ? then(await askForHall(account.person.id, account.flatId, ask)) : 'away'),
        answerHall: async (id, yes) => then(await answerHall(id, yes)),
        cancelHall: async (id) => then(await cancelHall(id)),
        setHall: async (to) => !!account && then(await setHall({ on: account.hall.on, charge: account.hall.charge, ...to })),
        addSafety: async (item) => !!account && then(await addSafety(item, account.safety.map((s) => s.id))),
        renewSafety: async (id, dueOn) => then(await renewSafety(id, dueOn)),
        removeSafety: async (id) => then(await removeSafety(id)),
        setFireNeeded: async (kind, needed) => then(await setFireNeeded(kind, needed)),
        addWaterTime: async (time) => then(await addWaterTime(time)),
        removeWaterTime: async (id) => then(await removeWaterTime(id)),
        addExpense: async (expense) => {
          if (!account?.person || !account.societyId) return 'away';
          return then(await addExpense({ personId: account.person.id, society: account.societyId }, expense, (account.accounts?.expenses ?? []).map((e) => e.id)));
        },
        cancelExpense: async (id, reason) => then(await cancelExpense(id, reason)),
        setTenantsSeeAccounts: async (on) => then(await setTenantsSeeAccounts(on)),
        setMonthlyAmount: async (amount) => then(await setMonthlyAmount(amount)),
        sendBills: async (month, amount) => then(await sendBills(month, amount)),
        addPerson: async (added) => (account?.people ? then(await addPerson(account.people, added)) : 'away'),
        addGuard: async (name, pin) => then(!!(await onlineSetup.addGuard(name, pin))),
        setGuardPin: async (id, pin) => then(await onlineSetup.setPin(id, pin)),
        removeGuard: async (id) => then(await onlineSetup.endGuard(id)),
        moveOut: async (id) => (account?.people ? then(await moveOut(account.people, id)) : 'away'),
        askToMove: async (move) => (account?.flatId ? then(await askToMove(account.flatId, move)) : 'away'),
        cancelMove: async (id) => then(await cancelMove(id)),
        closeMove: async (id) => (account?.people ? then(await closeMove(account.people, id)) : 'away'),
        changePhone: async (id, phone) => {
          const saved = await changePhone(id, phone);
          // Their own: this sign-in has ended, and the screen says so before it closes.
          return id === account?.person?.id ? saved : then(saved === 'saved' ? 'asked' : saved);
        },
        changeGatePhone: async (id, phone) => then(await changeGatePhone(id, phone)),
        answerList: async (id, yes) => (account?.person ? then(await answerList(account.person.id, id, yes)) : 'away'),
        takeBackList: async (id) => then(await takeBackList(id)),
        signOutPhones,
        signOutGate: async (id) => then(await signOutGate(id)),
        askToJoin: async (id) => then(await setCommittee(id, true)),
        takeBackJoin: async (id) => then(await setCommittee(id, false)),
        takeOff: async (id) => then(await setCommittee(id, false)),
        answerJoin: async (id, yes) => {
          const ask = account?.people?.asks.find((a) => a.person === id);
          return account?.person && ask ? then(await answerJoin(account.person.id, ask.id, yes)) : 'away';
        },
        payBack: async (id, on) => then(await payBack(id, on)),
        undoPayBack: async (id) => then(await undoPayBack(id)),
        writeOpening: async (amount) => then(await writeOpening(amount)),
        publishStatement: async (looked) => (account?.person ? then(await publishStatement(account.person.id, looked)) : 'away'),
        photoLink,
        reporterPhone,
        visitorCounts,
        checkedPayments: async () => (account?.person && account.society ? loadChecked(account.person.id, account.society.flatIds) : 'away'),
        correctCheck: async (id, to, was) => (account?.person ? then(await correctCheck(account.person.id, id, was, to)) : 'away'),
      },
      alerts,
      signOut,
      answerVisitor: async (id, answer) => {
        const stands = await answerVisit(id, answer);
        if (stands !== 'away') refresh(true);
        return stands;
      },
      guests: account?.guests ?? [],
      makeGuest: async (name) => {
        if (!account?.flatId) return 'away';
        const guest = await makeGuest(account.flatId, name);
        if (typeof guest === 'object') {
          setAccount((now) => now && { ...now, guests: [guest, ...now.guests] });
          refresh(true);
        }
        return guest;
      },
      cancelGuest: async (id) => {
        const result = await cancelGuest(id);
        if (result !== 'away') {
          setAccount((now) => now && { ...now, guests: now.guests.filter((g) => g.id !== id) });
          refresh(true);
        }
        return result;
      },
      expected: account?.expected ?? [],
      expect: async (wanted) => (account?.flatId ? then(await expectVisit(account.flatId, wanted)) : 'away'),
      cancelExpected: async (id) => then(await cancelExpected(id)),
      privacy: {
        who: gate ? 'guard' : 'resident',
        agreed: me ? agreement(consents, me) : null,
        changed: !!me && pageChanged(consents, me),
        agree: async (language) => then(await agree(language)),
        stop: async () => {
          if (!(await stopAgreeing())) return false;
          if (gate) {
            gateWork.endShift();
            await refresh(true);
          } else signOut();
          return true;
        },
        stopped: (id) => stoppedAgreeing(consents, id),
      },
      emergency: { guard: account?.home?.phones?.guard ?? null, contact: account?.contact ?? null },
      setContact: async (contact) => then(await saveContact(contact)),
      parcels: account?.parcels ?? [],
      collectParcel: async ({ id }, collected) => then(await collectParcel(id, collected)),
      arrivals: async () => (account?.flatId ? loadArrivals(account.flatId) : 'away'),
      helpers: account?.helpers ?? [],
      helperWork: {
        add: async (helper) => (account?.flatId ? then(await addHelper(account.flatId, helper)) : 'away'),
        end: async (id) => then(await endHelper(id)),
        tell: async (id, on) => then(await setHelperTell(id, on)),
        days: loadHelperDays,
      },
      gateWork: {
        ...gateWork,
        startShift: async (guard, pin) => {
          const result = await gateWork.startShift(guard, pin);
          if (result === 'away') await refresh(true); // They may be off the list since this phone last read it.
          return result;
        },
      },
      draft,
      setDraft,
      flats: account?.people ? Object.keys(account.people.flatIds) : null,
      newPerson,
      setNewPerson,
      setupWork: {
        confirmFlats: async () => then(await onlineSetup.confirmFlats()),
        confirmPeople: async () => {
          const saved = await then(await onlineSetup.confirmPeople());
          if (saved) setListChange(null);
          return saved;
        },
        open: async () => {
          setJustOpened(true); // First: the next read may show it open even if this answer is lost.
          return then(await onlineSetup.openSociety());
        },
        finish: () => setJustOpened(false),
        add: async ({ pin, ...added }) => {
          const { name, role, flat, phone, kind } = added;
          if (role === 'guard') {
            const id = await onlineSetup.addGuard(name, pin ?? '');
            if (!id) return 'away';
            await changed(name, 'saved', () => onlineSetup.endGuard(id));
            return 'saved';
          }
          if (!account?.people || !flat || !phone || !kind) return 'away';
          const saved = await addPerson(account.people, { name, role, flat, phone, kind });
          if (saved === 'saved')
            await changed(name, 'saved', async () => {
              const id = await holder(phone).catch(() => null);
              return !!id && (await moveOut(account.people!, id)) !== 'away';
            });
          return saved;
        },
        setRole: async (id, role) => {
          if (!(await setCommittee(id, role === 'committee'))) return false;
          await changed(named(id)?.name ?? '', 'saved', () => setCommittee(id, role !== 'committee'));
          return true;
        },
        setKind: async (id, kind) => {
          const who = named(id);
          const flat = account?.people?.flatIds[who?.flat ?? ''];
          if (!who?.kind || !flat || !(await onlineSetup.setHomeKind(id, flat, kind))) return false;
          await changed(who.name, 'saved', () => onlineSetup.setHomeKind(id, flat, who.kind!));
          return true;
        },
        setPin: async (id, pin) => {
          if (!(await onlineSetup.setPin(id, pin))) return false;
          await changed(named(id)?.name ?? '', 'saved', null);
          return true;
        },
        remove: async (id) => {
          const who = named(id);
          const people = account?.people;
          if (!who || !people) return false;
          if (who.role === 'guard') {
            if (!(await onlineSetup.endGuard(id))) return false;
            await changed(who.name, 'removed', null); // Their secret number is gone.
            return true;
          }
          if ((await moveOut(people, id)) === 'away') return false;
          const { name, role, flat, phone, kind } = who;
          const back = flat && phone && kind && !who.otherFlats ? async () => (await addPerson(people, { name, role: role as 'resident' | 'committee', flat, phone, kind })) === 'saved' : null;
          await changed(name, 'removed', back);
          return true;
        },
        undo: async () => {
          if (!listChange?.undo || !(await listChange.undo())) return false;
          await refresh(true);
          setListChange(null); // After the list, so that it never shows the old one without Undo.
          return true;
        },
        writeUpi: async (id) => then(await onlineSetup.writeUpi(id)),
        answerUpi: async (right) => (account?.person && making?.waitingUpi ? then(await onlineSetup.answerUpi(account.person.id, making.waitingUpi, right)) : 'away'),
        checkOldDue: async (flat, amount) => {
          const id = account?.people?.flatIds[flat];
          return account?.person && id ? then(await onlineSetup.checkOldDue(account.person.id, id, amount)) : 'away';
        },
        undoOldDue: async (flat, before) => {
          const id = account?.people?.flatIds[flat];
          return id ? then(await onlineSetup.undoOldDue(id, before)) : 'away';
        },
      },
    };
  }, [account, ready, away, said, checks, draft, newPerson, listChange, justOpened, gateWork, alerts, empty, refresh, finish]);
  return <SessionContext value={value}>{children}</SessionContext>;
}
