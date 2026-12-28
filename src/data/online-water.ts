import { need } from '@/data/online';
import { server } from '@/server';

import type { Water, WaterTime } from './types';
import { WATER_DAYS } from './water';

// What everyone, the committee and the gate phone ask the server about water.

const DAY = 24 * 60 * 60_000;

export async function loadWater(): Promise<Water> {
  const since = new Date(Date.now() - (WATER_DAYS + 1) * DAY).toISOString();
  const [times, supplies, first] = await Promise.all([
    need(server!.from('water_times').select('id, from_time, to_time').is('removed_at', null).order('from_time')),
    need(server!.from('water_supplies').select('id, came_at, stopped_at').gte('came_at', since).order('came_at', { ascending: false })),
    need(server!.from('water_supplies').select('came_at').order('came_at').limit(1)),
  ]);
  return {
    times: times.map((t) => ({ id: t.id, from: t.from_time.slice(0, 5), to: t.to_time.slice(0, 5) })),
    supplies: supplies.map((s) => ({ id: s.id, came: Date.parse(s.came_at), stopped: s.stopped_at && Date.parse(s.stopped_at) })),
    since: first.length ? Date.parse(first[0].came_at) : null,
  };
}

export async function addWaterTime({ from, to }: Omit<WaterTime, 'id'>): Promise<'saved' | 'taken' | 'away'> {
  const { error } = await server!.rpc('add_water_time', { p_from: from, p_to: to });
  return !error ? 'saved' : error.message === 'overlaps' ? 'taken' : 'away';
}
export const removeWaterTime = async (id: string) => !(await server!.rpc('remove_water_time', { p_id: id })).error;

/** The entry's id, or null when it was not saved. */
export async function waterCame(entry: string): Promise<string | null> {
  const { data, error } = await server!.rpc('water_came', { p_entry: entry });
  return error ? null : (data as string);
}
export const undoWaterCame = async (id: string) => !(await server!.rpc('undo_water_came', { p_id: id })).error;
export const waterStopped = async (id: string, stopped: boolean) => !(await server!.rpc('water_stopped', { p_id: id, p_stopped: stopped })).error;
