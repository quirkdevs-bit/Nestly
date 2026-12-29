import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { alertFlat, alertHelper, answerByPhone, endShift, loadVisits, logVisit, newEntry, numberToCall, recordExit, startShift, takeGuestCode } from '@/data/online-gate';
import { helperCame, helperLeft, loadGateHelpers, undoCame } from '@/data/online-helpers';
import { loadWater, undoWaterCame, waterCame, waterStopped } from '@/data/online-water';
import type { Gate, GateHelper, GateWork, Visit, Water } from '@/data/types';

/** While a flat is being asked, the guard is looking at the screen. */
const ASKING_MS = 3000;
const QUIET_MS = 15_000;
/** A flat adds a helper now and then, and the other gate may have let one in, or written down that water came. */
const LISTS_MS = 60_000;
/** Before a home is told that a helper came or left, so that a guard who tapped the wrong name can take it back. */
const UNDO_MS = 10_000;

/** A guard's work on a gate phone that talks to the server. The guard's PIN is asked for again after a restart. */
export function useOnlineGate(gate: Gate | null, flatIds: Record<string, string>): GateWork & { guardId: string | null; leaveGate: () => void } {
  const [guardId, setGuardId] = useState<string | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [stale, setStale] = useState(false);
  /** When the flat was asked, by this phone's clock, so that a clock that runs wrong can't spoil the 60 seconds. */
  const askedHere = useRef(new Map<string, number>());
  const seen = useRef(new Set<string>());
  /** A list asked for before the newest change must not undo it. */
  const asked = useRef(0);
  const [helpers, setHelpers] = useState<GateHelper[] | null>(null);
  const askedHelpers = useRef(0);
  const [water, setWater] = useState<Water | null>(null);
  const askedWater = useRef(0);
  const gateId = gate?.id;

  /** What is on the screen stays when the server can't be reached: every tap is checked there anyway. */
  const readHelpers = useCallback(async () => {
    const mine = ++askedHelpers.current;
    const next = await loadGateHelpers().catch(() => null);
    if (next && mine === askedHelpers.current) setHelpers(next);
  }, []);
  const readWater = useCallback(async () => {
    const mine = ++askedWater.current;
    const next = await loadWater().catch(() => null);
    if (next && mine === askedWater.current) setWater(next);
  }, []);
  const forgetLists = useCallback(() => {
    askedHelpers.current++;
    askedWater.current++;
    setHelpers(null);
    setWater(null);
  }, []);
  useEffect(() => {
    if (!guardId) return;
    const readLists = () => {
      readHelpers();
      readWater();
    };
    const first = setTimeout(readLists);
    const timer = setInterval(() => AppState.currentState !== 'background' && readLists(), LISTS_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [guardId, readHelpers, readWater]);

  const read = useCallback(async (guard: string | null) => {
    if (!gateId || !guard) return;
    const mine = ++asked.current;
    try {
      const next = await loadVisits(gateId, guard);
      if (mine !== asked.current) return;
      setStale(false);
      // Another phone started a shift at this gate.
      if (!next) return setGuardId(null);
      setVisits(next.map((v) => ({ ...v, askedAt: askedHere.current.get(v.id) ?? v.askedAt, done: v.done || seen.current.has(v.id) })));
    } catch {
      if (mine === asked.current) setStale(true);
    }
  }, [gateId]);

  const asking = visits.some((v) => !v.done && !v.answer);
  useEffect(() => {
    if (!guardId) return;
    const timer = setInterval(() => AppState.currentState !== 'background' && read(guardId), asking ? ASKING_MS : QUIET_MS);
    return () => clearInterval(timer);
  }, [guardId, asking, read]);

  return useMemo(() => {
    const change = (id: string, part: Partial<Visit>) => setVisits((all) => all.map((v) => (v.id === id ? { ...v, ...part } : v)));
    return {
      guardId,
      visits,
      stale,
      answerOf: (visit) => visit.answer,
      startShift: async (guard, pin) => {
        const result = await startShift(guard, pin);
        if (result === 'ok') {
          await read(guard);
          setGuardId(guard);
        }
        return result;
      },
      endShift: () => {
        asked.current++;
        setGuardId(null);
        setVisits([]);
        forgetLists();
        // Without internet the shift stays open on the server until the next one starts.
        endShift();
      },
      leaveGate: () => {
        asked.current++;
        setGuardId(null);
        setVisits([]);
        forgetLists();
      },
      newEntry,
      askFlat: async (entry, details) => {
        const askedAt = Date.now();
        const id = guardId && flatIds[details.flat] ? await logVisit(entry, flatIds[details.flat], details) : null;
        if (!id || !guardId) return null;
        alertFlat(id);
        asked.current++;
        askedHere.current.set(id, askedAt);
        setVisits((all) => [...all.filter((v) => v.id !== id), { ...details, id, guardId, code: null, askedAt, answer: null, done: false, leftAt: null }]);
        // The flat may have said beforehand what to do with it.
        if (details.company || details.plate) await read(guardId);
        return id;
      },
      numberToCall,
      recordCall: async (id, result) => {
        const saved = await answerByPhone(id, result);
        if (saved) change(id, { answer: { result, how: 'phone', at: Date.now() } });
        // Not saved: either there is no internet, or the flat answered in the app while the guard was calling.
        await read(guardId);
        return saved;
      },
      changeAnswer: async (id, result) => {
        if (!(await answerByPhone(id, result))) return false;
        asked.current++;
        seen.current.delete(id); // The guard must see the new answer too.
        change(id, { answer: { result, how: 'phone', at: Date.now() }, done: false });
        return true;
      },
      finish: (id) => {
        seen.current.add(id);
        change(id, { done: true });
      },
      setLeft: async (id, left) => {
        if (!(await recordExit(id, left))) return false;
        asked.current++;
        change(id, { leftAt: left ? Date.now() : null });
        if (!left) await read(guardId); // They may have dropped off the list.
        return true;
      },
      takeCode: async (code) => {
        const result = await takeGuestCode(code);
        if (typeof result === 'object') await read(guardId);
        return result;
      },
      helpers,
      readHelpers,
      helperCame: async (helperId, said) => {
        const result = await helperCame(newEntry(), helperId, said);
        if (typeof result === 'object' && helpers?.find((h) => h.helperId === helperId)?.tell) setTimeout(() => alertHelper(result.id), UNDO_MS);
        if (result !== 'away') await readHelpers();
        return result;
      },
      undoCame: async (id, said) => {
        const saved = await undoCame(id, said);
        await readHelpers();
        return saved;
      },
      helperLeft: async (id, left) => {
        const saved = await helperLeft(id, left);
        if (saved && left && helpers?.find((h) => h.inside?.visit === id)?.tell) setTimeout(() => alertHelper(id), UNDO_MS);
        await readHelpers();
        return saved;
      },
      water,
      waterCame: async () => {
        const id = await waterCame(newEntry());
        if (id) await readWater();
        return id;
      },
      undoWaterCame: async (id) => {
        const saved = await undoWaterCame(id);
        await readWater();
        return saved;
      },
      waterStopped: async (id, stopped) => {
        const saved = await waterStopped(id, stopped);
        await readWater();
        return saved;
      },
    };
  }, [guardId, visits, stale, helpers, water, flatIds, read, readHelpers, readWater, forgetLists]);
}
