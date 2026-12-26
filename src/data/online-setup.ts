import { server } from '@/server';

import { need, RUPEE } from './online';
import type { Setup, SetupWork } from './types';

// Setting up a society on the online project, until its first bills are out. The server checks every rule again.

/** `first`: this is the person who sets the society up. `waitingUpi` is how the server knows the UPI ID that waits for a yes. */
export type OnlineSetup = { state: Pick<Setup, 'flatsOk' | 'peopleOk' | 'open' | 'upi' | 'oldDues' | 'monthlyAmount'>; first: boolean; waitingUpi: string | null };

export async function loadSetup(me: string, open: boolean, settings: { upi_id: string | null; monthly_amount: number }): Promise<OnlineSetup> {
  const [[setup], changes, dues] = await Promise.all([
    need(server!.from('society_setup').select('first_person, flats_checked, people_checked')),
    need(server!.from('upi_changes').select('id, new_id, entered_by, answered_by, state').in('state', ['waiting', 'confirmed']).order('entered_at', { ascending: false })),
    need(server!.from('earlier_dues').select('flat_id, amount, checked_by, flats(name)')) as unknown as Promise<{ flat_id: string; amount: number; checked_by: string | null; flats: { name: string } }[]>,
  ]);
  const upi = changes.find((c) => c.state === (settings.upi_id ? 'confirmed' : 'waiting'));
  return {
    state: {
      flatsOk: !!setup?.flats_checked,
      peopleOk: !!setup?.people_checked,
      open,
      upi: upi ? { id: upi.new_id, enteredBy: upi.entered_by, confirmedBy: settings.upi_id ? upi.answered_by : null } : null,
      oldDues: dues.map((d) => ({ flat: d.flats.name, amount: d.amount / RUPEE, checkedBy: d.checked_by })).sort((a, b) => a.flat.localeCompare(b.flat, 'en', { numeric: true })),
      monthlyAmount: settings.monthly_amount / RUPEE,
    },
    first: setup?.first_person === me,
    waitingUpi: upi && !settings.upi_id ? upi.id : null,
  };
}

const done = async (action: string, args?: object) => !(await server!.rpc(action, args)).error;

export const confirmFlats = () => done('confirm_flats');
export const confirmPeople = () => done('confirm_people');
/** Opening again changes nothing, so a lost answer needs no care. */
export const openSociety = () => done('open_society');
/** Writing it again puts the same one in its place. */
export const writeUpi = (id: string) => done('write_upi', { p_upi: id });
export const setHomeKind = (person: string, flat: string, kind: string) => done('set_home_kind', { p_person: person, p_flat: flat, p_kind: kind });
export const endGuard = (id: string) => done('end_guard', { p_guard: id });
export const setPin = (id: string, pin: string) => done('reset_pin', { p_guard: id, p_pin: pin });

const guardsNamed = async (name: string) => (await need(server!.from('guards').select('id').eq('name', name).is('ended_on', null))).map((g) => g.id as string);
/** A guard whose answer never came, so the server may have them. */
let doubt: { name: string; before: string[] } | null = null;

/** Gives how the server knows them, or null when it could not be saved. The secret number is written again if they were there already. */
export async function addGuard(name: string, pin: string): Promise<string | null> {
  try {
    if (doubt?.name === name) {
      const { before } = doubt;
      const id = (await guardsNamed(name)).find((g) => !before.includes(g));
      if (id) {
        if (!(await setPin(id, pin))) return null;
        doubt = null;
        return id;
      }
    } else doubt = { name, before: await guardsNamed(name) };
    const id = (await need(server!.rpc('add_guard', { p_name: name, p_pin: pin }))) as string;
    doubt = null;
    return id;
  } catch {
    return null;
  }
}

export async function answerUpi(me: string, change: string, right: boolean): ReturnType<SetupWork['answerUpi']> {
  const { error } = await server!.rpc('answer_upi', { p_change: change, p_right: right });
  if (!error) return 'saved';
  if (error.message !== 'already_answered') return 'away';
  try {
    const [now] = await need(server!.from('upi_changes').select('state, answered_by').eq('id', change));
    return now?.answered_by === me && now.state === (right ? 'confirmed' : 'refused') ? 'saved' : 'taken';
  } catch {
    return 'away';
  }
}

export async function checkOldDue(me: string, flat: string, amount: number): ReturnType<SetupWork['checkOldDue']> {
  const { error } = await server!.rpc('check_earlier_due', { p_flat: flat, p_amount: Math.round(amount * RUPEE) });
  if (!error) return 'saved';
  if (error.message !== 'already_answered') return 'away';
  try {
    const [now] = await need(server!.from('earlier_dues').select('amount, checked_by').eq('flat_id', flat));
    return now?.checked_by === me && now.amount === Math.round(amount * RUPEE) ? 'saved' : 'taken';
  } catch {
    return 'away';
  }
}

export async function undoOldDue(flat: string, before: number): ReturnType<SetupWork['undoOldDue']> {
  const { error } = await server!.rpc('undo_earlier_due', { p_flat: flat, p_amount: Math.round(before * RUPEE) });
  if (!error) return 'saved';
  return error.message === 'already_answered' ? 'taken' : 'away';
}
