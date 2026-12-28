import { localIso } from '@/i18n/translate';
import { server } from '@/server';

import { need } from './online';
import { heldSince, type People } from './online-people';
import type { Names } from './online-shared';
import type { MoveOut, SharedWork } from './types';

// Moving out on the online project. A home reads its own requests, the committee everyone's.

type Row = { id: string; person_id: string; whole_home: boolean; last_day: string; pay_to: string | null; asked_at: string; closed_at: string | null; flats: { name: string } };

export async function loadMoves(names: Names): Promise<MoveOut[]> {
  const rows = (await need(server!.from('move_outs').select('id, person_id, whole_home, last_day, pay_to, asked_at, closed_at, flats(name)').is('cancelled_at', null).order('asked_at'))) as unknown as Row[];
  return rows.map((m) => ({
    id: m.id,
    flat: m.flats.name,
    person: m.person_id,
    name: names[m.person_id] ?? '',
    whole: m.whole_home,
    lastDay: m.last_day,
    payTo: m.pay_to,
    askedAt: localIso(Date.parse(m.asked_at)),
    closedOn: m.closed_at && localIso(Date.parse(m.closed_at)).slice(0, 10),
  }));
}

export async function askToMove(flatId: string, { whole, lastDay, payTo }: Parameters<SharedWork['askToMove']>[0]): ReturnType<SharedWork['askToMove']> {
  const { error } = await server!.rpc('ask_to_move', { p_flat: flatId, p_whole_home: whole, p_last_day: lastDay, p_pay_to: payTo });
  return !error ? 'saved' : error.message === 'asked_already' ? 'taken' : 'away';
}

/** Gone already is as good. */
export async function cancelMove(id: string) {
  const { error } = await server!.rpc('cancel_move', { p_id: id });
  return !error || error.message === 'no_such_move';
}

export async function closeMove(people: People, id: string): ReturnType<SharedWork['closeMove']> {
  const { error } = await server!.rpc('close_move', { p_id: id });
  if (error) return error.message === 'no_such_move' ? 'taken' : 'away';
  return heldSince(people);
}
