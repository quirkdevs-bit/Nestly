import { need } from '@/data/online';
import { server } from '@/server';

import type { EmergencyContact } from './types';

/** The person's own. The server gives nobody else's. */
export async function loadContact(): Promise<EmergencyContact | null> {
  const [own] = await need(server!.from('emergency_contacts').select('name, phone'));
  return own ? { name: own.name, phone: own.phone } : null;
}

export const saveContact = async (contact: EmergencyContact | null) =>
  !(await (contact ? server!.rpc('set_emergency_contact', { p_name: contact.name, p_phone: contact.phone }) : server!.rpc('remove_emergency_contact'))).error;
