import { localIso } from '@/i18n/translate';
import { server } from '@/server';

import { ARRIVAL_DAYS } from './arrivals';
import type { Arrival, Company, FlatAnswer, HelperKind, Reason } from './types';

const time = (iso: string) => localIso(Date.parse(iso));

/** Visitors and daily help of the last 90 days. The database shows no older ones, and none from before this person lived here. */
export async function loadArrivals(flatId: string): Promise<Arrival[] | 'away'> {
  const since = new Date(Date.now() - ARRIVAL_DAYS * 24 * 60 * 60_000).toISOString();
  const [visits, homes] = await Promise.all([
    server!.from('visits').select('id, name, reason, company, plate, logged_at, left_at, answer').eq('flat_id', flatId).gte('logged_at', since).order('logged_at', { ascending: false }),
    server!.from('helper_homes').select('helper_id, name, kind').eq('flat_id', flatId).is('ended_at', null),
  ]);
  if (visits.error || homes.error) return 'away';
  const helpers = homes.data as { helper_id: string; name: string; kind: HelperKind }[];
  const days = helpers.length ? await server!.from('helper_visits').select('id, helper_id, came_at, left_at').in('helper_id', helpers.map((h) => h.helper_id)).gte('came_at', since).order('came_at', { ascending: false }) : { data: [], error: null };
  if (days.error) return 'away';
  return [
    ...visits.data.map((v) => ({ id: v.id, name: v.name, why: v.reason as Reason, company: v.company as Company | null, plate: v.plate as string | null, came: time(v.logged_at), left: v.left_at && time(v.left_at), answer: v.answer as FlatAnswer['result'] | null })),
    ...days.data.map((v) => {
      const { name, kind } = helpers.find((h) => h.helper_id === v.helper_id)!;
      return { id: v.id, name, why: kind, came: time(v.came_at), left: v.left_at && time(v.left_at), answer: 'in' as const };
    }),
  ];
}
