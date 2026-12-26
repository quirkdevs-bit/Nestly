import type { Extras, Notice, Person } from './types';

// Notices from the committee to every flat. The database must enforce the same rules once there is one.

/** What everyone sees, newest first. */
export const getNotices = ({ notices }: Extras) => notices.filter((n) => !n.takenDownBy).reverse();
export const unreadNotices = (extras: Extras, person: Person) => getNotices(extras).filter((n) => !n.readBy.includes(person.id));

export function sendNotice(extras: Extras, person: Person, words: string, at: string): Extras {
  if (!person.committee || !words.trim()) return extras;
  const { notices } = extras;
  const notice: Notice = { id: `n${notices.length + 1}`, words: words.trim(), by: person.name, at, readBy: [person.id], takenDownBy: null };
  return { ...extras, notices: [...notices, notice] };
}

/** Hides it from everyone. The record of what was sent stays. */
export const takeDownNotice = (extras: Extras, person: Person, id: string): Extras =>
  person.committee ? { ...extras, notices: extras.notices.map((n) => (n.id === id && !n.takenDownBy ? { ...n, takenDownBy: person.id } : n)) } : extras;

export const markNoticesRead = (extras: Extras, person: Person): Extras =>
  unreadNotices(extras, person).length
    ? { ...extras, notices: extras.notices.map((n) => (n.readBy.includes(person.id) ? n : { ...n, readBy: [...n.readBy, person.id] })) }
    : extras;

/** The start of a notice, cut between words, for the home page. */
export function startOf({ words }: Notice, length = 60) {
  const line = words.replace(/\s+/g, ' ');
  if (line.length <= length) return line;
  const cut = line.lastIndexOf(' ', length);
  return `${line.slice(0, cut > 0 ? cut : length)}…`;
}
