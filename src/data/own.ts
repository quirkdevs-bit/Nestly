import type { Person } from './types';

/** A record of this person's own flat, made since they moved in. What was there before belongs to the last resident. */
export const isOwn = (person: Person, flat: string, at: string) => flat === person.flat && at >= (person.since ?? '');
