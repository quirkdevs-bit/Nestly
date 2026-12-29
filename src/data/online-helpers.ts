import { need } from '@/data/online';
import { addMonths, todayIso } from '@/i18n/translate';
import { server } from '@/server';

import { gateHelpers, helperDays, STAY_MS } from './helpers';
import type { GateHelper, Helper, HelperDay, HelperKind, HelperSaid } from './types';

// What a home and the gate phone ask the server about daily help.

const from = (isoDate: string) => new Date(`${isoDate}T00:00`).toISOString();

// At home ----------------------------------------------------------------------

export async function loadHelpers(flatId: string): Promise<Helper[]> {
  const [homes, today] = await Promise.all([
    need(server!.from('helper_homes').select('id, helper_id, name, kind, tell, works_here, helpers(phone)').eq('flat_id', flatId).is('ended_at', null).order('added_at')) as unknown as Promise<{ id: string; helper_id: string; name: string; kind: HelperKind; tell: boolean; works_here: boolean | null; helpers: { phone: string } }[]>,
    need(server!.from('helper_visits').select('helper_id').gte('came_at', from(todayIso()))),
  ]);
  return homes.map((h) => ({ id: h.id, helperId: h.helper_id, name: h.name, kind: h.kind, tell: h.tell, worksHere: h.works_here, phone: h.helpers.phone, cameToday: !!h.works_here && today.some((v) => v.helper_id === h.helper_id) }));
}

/** This month and the last. */
export async function loadHelperDays({ helperId }: Pick<Helper, 'helperId'>): Promise<HelperDay[] | 'away'> {
  const since = from(`${addMonths(todayIso().slice(0, 7), -1)}-01`);
  const { data, error } = await server!.from('helper_visits').select('came_at, left_at').eq('helper_id', helperId).gte('came_at', since).order('came_at');
  return error ? 'away' : helperDays(data.map((v) => ({ came: Date.parse(v.came_at), left: v.left_at && Date.parse(v.left_at) })));
}

/** `no`: they said at the gate, less than 7 days ago, that they don't work here. */
export async function addHelper(flatId: string, { name, phone, kind }: Pick<Helper, 'name' | 'phone' | 'kind'>): Promise<'saved' | 'taken' | 'many' | 'no' | 'away'> {
  const { error } = await server!.rpc('add_helper', { p_flat: flatId, p_name: name, p_phone: phone, p_kind: kind });
  return !error ? 'saved' : error.message === 'already_listed' ? 'taken' : error.message === 'too_many' ? 'many' : error.message === 'said_no' ? 'no' : 'away';
}

/** `taken`: someone else at home was first. */
export async function endHelper(id: string): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('end_helper', { p_home: id });
  return !error ? 'saved' : error.message === 'no_such_helper' ? 'taken' : 'away';
}

/** Messages to everyone in this home when they come and when they leave. */
export const setHelperTell = async (id: string, on: boolean) => !(await server!.rpc('set_helper_tell', { p_home: id, p_on: on })).error;

// At the gate ------------------------------------------------------------------

export async function loadGateHelpers(): Promise<GateHelper[]> {
  const [homes, inside] = await Promise.all([
    need(server!.from('helper_homes').select('id, helper_id, name, kind, tell, works_here, ended_at, flats(name)').order('added_at')) as unknown as Promise<{ id: string; helper_id: string; name: string; kind: HelperKind; tell: boolean; works_here: boolean | null; ended_at: string | null; flats: { name: string } }[]>,
    need(server!.from('helper_visits').select('id, helper_id, came_at').is('left_at', null).gte('came_at', new Date(Date.now() - STAY_MS).toISOString())),
  ]);
  return gateHelpers(
    homes.map((h) => ({ id: h.id, worksHere: h.works_here, helperId: h.helper_id, name: h.name, kind: h.kind, flat: h.flats.name, tell: h.tell, ended: !!h.ended_at })),
    inside.map((v) => ({ id: v.id, helperId: v.helper_id, came: Date.parse(v.came_at) })),
  );
}

/** The entry's id. `none`: they said that they work for no flat. `gone`: no flat has them on its list any more. */
export async function helperCame(entry: string, helperId: string, said: HelperSaid): Promise<{ id: string } | 'none' | 'gone' | 'away'> {
  const { data, error } = await server!.rpc('helper_came', { p_entry: entry, p_helper: helperId, p_said: said });
  return !error ? (data ? { id: data as string } : 'none') : error.message === 'no_such_helper' ? 'gone' : 'away';
}

export const undoCame = async (id: string | null, said: HelperSaid) => !(await server!.rpc('undo_helper_came', { p_visit: id, p_homes: Object.keys(said) })).error;
export const helperLeft = async (id: string, left: boolean) => !(await server!.rpc('helper_left', { p_visit: id, p_left: left })).error;
