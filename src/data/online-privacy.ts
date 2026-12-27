import { need } from '@/data/online';
import { localIso, type Language } from '@/i18n/translate';
import { server } from '@/server';

import { PRIVACY_VERSION } from './privacy';
import type { Consent } from './types';

/** The person's own. The committee gets its society's, and a gate phone its guards'. */
export async function loadConsents(): Promise<Consent[]> {
  const rows = await need(server!.from('consents').select('person_id, guard_id, version, agreed_at, withdrawn_at'));
  return rows.map((r) => ({ who: r.person_id ?? r.guard_id, version: r.version, at: localIso(Date.parse(r.agreed_at)), stoppedAt: r.withdrawn_at && localIso(Date.parse(r.withdrawn_at)) }));
}

export const agree = async (language: Language) => !(await server!.rpc('agree', { p_version: PRIVACY_VERSION, p_language: language })).error;
export const stopAgreeing = async () => !(await server!.rpc('stop_agreeing')).error;
