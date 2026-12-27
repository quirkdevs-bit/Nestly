import { load, save } from '@/storage';

import type { EmergencyNumbers } from './types';

/** India's one number for police, fire and ambulance. */
export const HELPLINE = '112';

// This phone keeps its own copy, because an emergency doesn't wait for the internet.
const KEY = 'nestly.emergency';

export const keepEmergency = (numbers: EmergencyNumbers | null) => save(KEY, numbers && JSON.stringify(numbers));

/** Null when nobody has signed in on this phone, or when the copy is damaged. */
export async function keptEmergency(): Promise<EmergencyNumbers | null> {
  try {
    const { guard, contact } = JSON.parse((await load(KEY)) ?? 'null');
    return { guard: guard ?? null, contact: contact?.name && contact?.phone ? contact : null };
  } catch {
    return null;
  }
}
