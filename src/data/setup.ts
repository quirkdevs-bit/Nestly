import { dueBy } from './bills';
import type { Bill, HomeKind, ListedPerson, Person, Setup } from './types';

// MADE-UP DATA for a society that has just joined. Nothing here is a real person, flat or payment.
// The rules below must also be enforced by the database once there is one.

export const NEW_SOCIETY = 'Palm Court';
export const FIRST_PERSON = 's1';
const SAMPLE_PIN = '1234';

export const newBlocks = [
  { name: 'A', floors: 3, flatsPerFloor: 4 },
  { name: 'B', floors: 3, flatsPerFloor: 4 },
];
export const newFlats = newBlocks.flatMap((b) =>
  Array.from({ length: b.floors * b.flatsPerFloor }, (_, i) => `${b.name}-${(Math.floor(i / b.flatsPerFloor) + 1) * 100 + (i % b.flatsPerFloor) + 1}`),
);

export const homeKinds = [
  { kind: 'owner', label: 'Owner', detail: 'The flat is theirs' },
  { kind: 'tenant', label: 'Tenant', detail: 'They rent the flat' },
  { kind: 'family', label: 'Family', detail: 'They live with the owner or tenant' },
] as const;

const names = ['Farida', 'Bimal', 'Rekha', 'Joseph', 'Lakhi', 'Imran', 'Mitali', 'Dev', 'Sunita', 'Paul', 'Nazia', 'Hiren', 'Kavita', 'Anil', 'Ruksana', 'Tapan', 'Grace', 'Manoj', 'Pallavi', 'Salim', 'Usha', 'Bipul', 'Jaya', 'Karan'];

/** The society as the Nestly team hands it over: flats and people loaded, one person on the committee. */
export const newSetup = (): Setup => ({
  flatsOk: false,
  upi: null,
  people: names.map((name, i) => ({
    id: `s${i + 1}`,
    name,
    role: i === 0 ? 'committee' : 'resident',
    flat: newFlats[i],
    phone: i === 0 ? '9800000004' : `98000001${String(i + 1).padStart(2, '0')}`,
    kind: name === 'Joseph' ? 'tenant' : 'owner',
  })),
  peopleOk: false,
  lastChange: null,
  open: false,
  finished: false,
  movedOut: [],
  movedIn: [],
  joinAsks: [],
  listAsks: [],
  gates: null,
  guards: [
    { id: 'u1', name: 'Ramesh', pin: SAMPLE_PIN },
    { id: 'u2', name: 'Bikram', pin: SAMPLE_PIN },
  ],
  roles: {},
  phones: {},
  oldDues: [
    { flat: 'A-103', amount: 5000, checkedBy: null },
    { flat: 'A-302', amount: 12500, checkedBy: null },
    { flat: 'B-104', amount: 2500, checkedBy: null },
  ],
  monthlyAmount: 4000,
  bills: [],
  payments: [],
});

/** Family count as the people they live with. */
const ownHome = (people: ListedPerson[], { flat, kind }: ListedPerson) => kind === 'owner' || (kind === 'family' && people.some((p) => p.flat === flat && p.kind === 'owner'));

export const asPerson = (people: ListedPerson[], listed: ListedPerson, society: Person['society']): Person | null => {
  const { id, name, phone, flat, role, since } = listed;
  return phone && flat ? { id, name, phone, flat, committee: role === 'committee', ownHome: ownHome(people, listed), society, ...(since && { since }) } : null;
};

/** Everyone still living there. Those who moved out stay in `people`, so what they did can still be traced to them. */
export const listedNow = (setup: Setup) => stillHere(setup, setup.people);

/** Without those who moved out, and with the role and number each one has now. */
export const stillHere = ({ movedOut, roles, phones }: Setup, people: ListedPerson[]) =>
  people.filter((p) => !movedOut.includes(p.id)).map((p): ListedPerson => ({ ...p, role: roles[p.id] ?? p.role, phone: phones[p.id] ?? p.phone }));

/** Until the society opens, only its first person can sign in. */
export function findListed(setup: Setup, by: { id: string } | { phone: string }): Person | null {
  const people = listedNow(setup);
  const listed = people.find((p) => ('id' in by ? p.id === by.id : p.phone === by.phone));
  return listed && (setup.open || listed.id === FIRST_PERSON) ? asPerson(people, listed, 'new') : null;
}

/** For how many days a home is told that someone was added to it. */
export const NEW_DAYS = 7;

export const looksLikeUpi = (id: string) => /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(id);

/** Money needs two pairs of eyes, so the committee needs members from at least two flats. */
export const enoughCommittee = ({ people }: Setup) => new Set(people.filter((p) => p.role === 'committee').map((p) => p.flat)).size >= 2;

export const allChecked = (setup: Setup) => setup.flatsOk && !!setup.upi && setup.peopleOk;

/** Any change to the list must be checked again before the society opens. */
function changePeople(setup: Setup, people: ListedPerson[], lastChange: { name: string; kind: 'saved' | 'removed' }): Setup {
  return { ...setup, people, peopleOk: false, lastChange: { ...lastChange, before: setup.people } };
}

export function addPerson(setup: Setup, person: Omit<ListedPerson, 'id'>): Setup {
  const id = `s${Math.max(...setup.people.map((p) => Number(p.id.slice(1)))) + 1}`;
  return changePeople(setup, [...setup.people, { ...person, id }], { name: person.name, kind: 'saved' });
}

const looksLikePin = (pin: string) => /^[0-9]{4}$/.test(pin);

/** A guard of an open society. The made-up new society has no gate phone, so its guards' numbers are not kept. */
export function addGuard(setup: Setup, person: Person, name: string, pin: string): Setup {
  if (!person.committee || !name.trim() || !looksLikePin(pin)) return setup;
  if (person.society === 'new') return { ...setup, people: addPerson(setup, { name: name.trim(), role: 'guard', flat: null, phone: null, kind: null }).people };
  const id = `u${Math.max(0, ...setup.guards.map((g) => Number(g.id.slice(1)))) + 1}`;
  return { ...setup, guards: [...setup.guards, { id, name: name.trim(), pin }] };
}

export const setGuardPin = (setup: Setup, person: Person, id: string, pin: string): Setup =>
  person.committee && looksLikePin(pin) ? { ...setup, guards: setup.guards.map((g) => (g.id === id ? { ...g, pin } : g)) } : setup;

export const removeGuard = (setup: Setup, person: Person, id: string): Setup =>
  !person.committee ? setup : person.society === 'new' ? { ...setup, people: setup.people.filter((p) => p.id !== id || p.role !== 'guard') } : { ...setup, guards: setup.guards.filter((g) => g.id !== id) };

/** The first person can't leave the committee during setup: nobody else could finish it. */
export function setRole(setup: Setup, id: string, role: 'resident' | 'committee'): Setup {
  const person = setup.people.find((p) => p.id === id);
  if (!person || !person.flat || id === FIRST_PERSON) return setup;
  return changePeople(setup, setup.people.map((p) => (p.id === id ? { ...p, role } : p)), { name: person.name, kind: 'saved' });
}

export function setKind(setup: Setup, id: string, kind: HomeKind): Setup {
  const person = setup.people.find((p) => p.id === id);
  if (!person?.flat || person.kind === kind) return setup;
  return changePeople(setup, setup.people.map((p) => (p.id === id ? { ...p, kind } : p)), { name: person.name, kind: 'saved' });
}

export function removePerson(setup: Setup, id: string): Setup {
  const person = setup.people.find((p) => p.id === id);
  if (!person || id === FIRST_PERSON) return setup;
  return changePeople(setup, setup.people.filter((p) => p.id !== id), { name: person.name, kind: 'removed' });
}

export const undoPeople = (setup: Setup): Setup => (setup.lastChange?.before ? { ...setup, people: setup.lastChange.before, peopleOk: false, lastChange: null } : setup);

/** The people and the UPI ID stay as they were checked. */
export const openSociety = (setup: Setup): Setup => (allChecked(setup) && enoughCommittee(setup) ? { ...setup, open: true, lastChange: null } : setup);

export const writeUpi = (setup: Setup, person: Person, id: string): Setup =>
  person.committee && !setup.upi?.confirmedBy && looksLikeUpi(id) ? { ...setup, upi: { id, enteredBy: person.id, confirmedBy: null } } : setup;

/** Every flat of someone on the list. Most have one. */
const flatsOf = ({ people }: Setup, id: string | undefined) => people.flatMap((p) => (p.id === id && p.flat ? [p.flat, ...(p.otherFlats ?? [])] : []));

/** Nobody confirms a UPI ID they wrote, or one written by someone in their own flat. */
export function canConfirmUpi(setup: Setup, person: Person) {
  const { upi } = setup;
  const own = [person.flat, ...flatsOf(setup, person.id)];
  return !!upi && !upi.confirmedBy && person.committee && person.id !== upi.enteredBy && !flatsOf(setup, upi.enteredBy).some((f) => own.includes(f));
}

/** A wrong UPI ID is thrown away, so someone has to write it again and another person check it. */
export const answerUpi = (setup: Setup, person: Person, right: boolean): Setup =>
  setup.upi && canConfirmUpi(setup, person) ? { ...setup, upi: right ? { ...setup.upi, confirmedBy: person.id } : null } : setup;

/** Old dues this person may check. Never their own flat's. */
export const oldDuesFor = (setup: Setup, person: Person) => (person.committee ? setup.oldDues.filter((d) => !d.checkedBy && d.flat !== person.flat && !flatsOf(setup, person.id).includes(d.flat)) : []);

export function checkOldDue(setup: Setup, person: Person, flat: string, amount: number): Setup {
  if (!oldDuesFor(setup, person).some((d) => d.flat === flat)) return setup;
  return { ...setup, oldDues: setup.oldDues.map((d) => (d.flat === flat ? { ...d, amount, checkedBy: person.id } : d)) };
}

/** Takes this person's own answer back. The amount they were shown must be checked again. */
export const undoOldDue = (setup: Setup, person: Person, flat: string, before: number): Setup =>
  setup.bills.length ? setup : { ...setup, oldDues: setup.oldDues.map((d) => (d.flat === flat && d.checkedBy === person.id ? { ...d, amount: before, checkedBy: null } : d)) };

export const readyForBills = ({ upi, oldDues }: Setup) => !!upi?.confirmedBy && oldDues.every((d) => d.checkedBy);

export const earlierDues = ({ oldDues }: Setup) => oldDues.reduce((sum, d) => sum + d.amount, 0);

/** For the bills that are not sent yet: a sent bill never changes. */
export const setMonthlyAmount = (setup: Setup, person: Person, amount: number): Setup =>
  person.committee && Number.isInteger(amount) && amount > 0 ? { ...setup, monthlyAmount: amount } : setup;

/** Bills every flat for the month, and once for what it owed before. A flat already billed is skipped, so sending twice changes nothing. */
export function sendBills(setup: Setup, person: Person, month: string): Setup {
  if (!person.committee || !readyForBills(setup)) return setup;
  const wanted: Bill[] = [
    ...setup.oldDues.filter((d) => d.amount > 0).map(({ flat, amount }) => ({ flat, month: null, amount, dueBy: dueBy(month), sentBy: person.id })),
    ...newFlats.map((flat) => ({ flat, month, amount: setup.monthlyAmount, dueBy: dueBy(month), sentBy: person.id })),
  ];
  const added = wanted.filter((w) => !setup.bills.some((b) => b.flat === w.flat && b.month === w.month));
  return added.length ? { ...setup, bills: [...setup.bills, ...added] } : setup;
}

/** The newest month billed. */
export const lastBilled = ({ bills }: Setup) => bills.reduce<string | null>((last, { month }) => (month && (!last || month > last) ? month : last), null);

/** What one flat has been billed, with everything besides the newest month shown apart. */
export function billedTo({ bills }: Setup, flat: string) {
  const own = bills.filter((b) => b.flat === flat);
  const monthly = own.filter((b) => b.month).at(-1);
  if (!monthly) return null;
  const amount = own.reduce((sum, b) => sum + b.amount, 0);
  return { month: monthly.month!, amount, earlier: amount - monthly.amount, by: monthly.dueBy };
}
