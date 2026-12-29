export type Person = {
  id: string;
  name: string;
  phone: string;
  flat: string;
  /** Committee members are residents too. Everyone on the committee can do all committee work in the MVP. */
  committee: boolean;
  /** Owns the flat, or lives there with its owner. Otherwise it is rented. */
  ownHome: boolean;
  /** They own the flat but live somewhere else, so visitors are not theirs to answer. */
  livesElsewhere?: boolean;
  /** When they were added, if the society was already open. */
  since?: string;
  /** `new`: the sample society that is set up in the app itself. */
  society: 'running' | 'new' | 'online';
};

export type Role = 'resident' | 'committee' | 'guard';

export type HomeKind = 'owner' | 'tenant' | 'family';

/** Someone on a new society's list. Guards share the gate phone, so they have no flat and no number of their own. */
export type ListedPerson = { id: string; name: string; role: Role; flat: string | null; phone: string | null; kind: HomeKind | null; since?: string; /** More flats of theirs, besides the one they live in. */ otherFlats?: string[]; /** Those of their flats where they don't live. */ elsewhere?: string[]; /** A guard whose shift is running. */ onDuty?: boolean };

/** Whoever is on a home's list, or holds a number on it, can let people into that home. So in an open society one member asks and a second one agrees.
 * home: `name` is added to `flat`. phone: `person` gets the number `phone`. gate: the phone at `gate` does. */
export type ListAsk = { id: string; what: 'home' | 'phone' | 'gate'; person: string | null; gate: string | null; name: string; flat: string | null; phone: string | null; kind: HomeKind | null; committee: boolean; by: string; on: string };
export type GatePhone = { id: string; number: number; phone: string };

/** How far a new society has come, from being handed over to being ready for its first bills. */
export type Setup = {
  flatsOk: boolean;
  upi: { id: string; enteredBy: string; confirmedBy: string | null } | null;
  people: ListedPerson[];
  peopleOk: boolean;
  /** Without `before`, it can't be undone. */
  lastChange: { name: string; kind: 'saved' | 'removed'; before: ListedPerson[] | null } | null;
  /** Everyone on the list can sign in. */
  open: boolean;
  /** The first person has read what comes next. */
  finished: boolean;
  /** Everyone who has moved out, in either sample society. Kept here because signing in looks here. */
  movedOut: string[];
  /** Added to the running sample society. A new society's people are all in `people`. */
  movedIn: ListedPerson[];
  /** Waiting for a second committee member to agree that this person joins the committee. In either sample society. */
  joinAsks: { person: string; by: string; on: string }[];
  /** Waiting for a second committee member: someone new, or a new number. */
  listAsks: ListAsk[];
  /** The gate phones of a society on the server. The made-up one has its own. */
  gates: GatePhone[] | null;
  /** The running sample society's guards. A new society's are in `people`. */
  guards: { id: string; name: string; pin: string }[];
  /** Who joined or left the committee after their society opened, by person. */
  roles: Record<string, 'resident' | 'committee'>;
  /** Phone numbers changed after their society opened, by person. */
  phones: Record<string, string>;
  /** Dues from before Nestly, one amount for each flat that owes. */
  oldDues: { flat: string; amount: number; checkedBy: string | null }[];
  /** What every flat pays each month. */
  monthlyAmount: number;
  bills: Bill[];
  /** Every payment residents reported, oldest first. Nothing is removed. */
  payments: SocietyPayment[];
};

/** One for each flat and month. Without a month, it holds the dues from before Nestly. */
export type Bill = { flat: string; month: string | null; amount: number; dueBy: string; sentBy: string };

export type Gate = { id: string; number: number; phone: string; guards: { id: string; name: string }[]; flats?: string[] };

/** Residents are not told the guard's name by the server. */
export type Visitor = { id: string; name: string; flat: string; guardName: string | null } & Why;
/** `gate`: a delivery that the guard keeps until the flat collects it. */
export type VisitorAnswer = 'in' | 'out' | 'gate';
/** One yes to the privacy page, by a person or a guard. `stoppedAt`: when they took it back. */
export type Consent = { who: string; version: number; at: string; stoppedAt: string | null };
/** Someone in the family to call in an emergency. Only the person who chose them sees it. */
export type EmergencyContact = { name: string; phone: string };
export type EmergencyNumbers = { guard: string | null; contact: EmergencyContact | null };
/** Kept at the gate for this flat. `name` is who brought it. */
export type Parcel = { id: string; name: string; company?: Company | null; at: string };

/** A guest a resident expects. The code works once, on the day it was made. */
export type ExpectedGuest = { id: string; name: string; code: string; madeAt: string };

/** A delivery or cab a home expects today. When it comes, the guard has this answer at once. Works once. */
export type Expected = { id: string; reason: 'Delivery' | 'Cab'; company: Company | null; /** Last 4 digits. */ plate: string | null; answer: 'in' | 'gate'; madeAt: string };

export type HelperKind = 'House help' | 'Cook' | 'Driver' | 'Child care' | 'Nursing care' | 'Car cleaning' | 'Milk or newspaper' | 'Something else';
/** Someone who comes to a flat most days. `id` is this flat's entry; `helperId` is the person, who may work for more flats. */
export type Helper = { id: string; helperId: string; name: string; phone: string; kind: HelperKind; cameToday: boolean; /** What they said when the guard asked if they work here. Null until then. */ worksHere: boolean | null; /** This home gets a message when they come and when they leave. */ tell: boolean };
/** Someone who came for a home, a visitor or daily help. `answer` is null when none was written down. */
export type Arrival = Omit<Why, 'reason'> & { id: string; name: string; why: Reason | HelperKind; came: string; left: string | null; answer: FlatAnswer['result'] | null };
export type ArrivalDay = { date: string; arrivals: Arrival[] };
export type HelperTime = { came: string; /** Null while inside, or when the guard forgot. */ left: string | null };
export type HelperDay = { date: string; times: HelperTime[] };
/** What a helper answered at the gate: do they work for the flat with this entry? */
export type HelperSaid = Record<string, boolean>;
/** A helper as the guard sees them. */
export type GateHelper = { helperId: string; name: string; kind: HelperKind; flats: string[]; /** Flats that they have not been asked about yet, by the entry on that flat's list. */ ask: { id: string; flat: string }[]; /** A home wants a message about them. */ tell: boolean; inside: { visit: string; came: string } | null };

/** What one flat sees on its home screen. Never holds another flat's data. */
export type HomeData = {
  secretaryName: string;
  /** Numbers to ring: the gate phone and the secretary. Null on made-up data. */
  phones: { guard: string | null; secretary: string | null } | null;
  /** Where dues are paid. Null until two committee members have agreed on it, and on made-up data. */
  upi: string | null;
  /** The amount of a payment the committee could not find. It may differ from what is due now. */
  missing: number | null;
  /** `earlier` is the part of the amount that is not from the newest bill: older months, and dues from before Nestly. */
  due: { month: string; amount: number; earlier: number; by: string } | null;
  visitor: Visitor | null;
  /** Who was added to this home lately. The home is told, in case it is not right. */
  newHere: string[];
  /** Paid beyond what the flat owes. */
  credit: number;
};

/** What the resident told us about this month's payment. `opened`: the payment app was opened and they have not said what happened. */
export type PaymentReport = 'opened' | 'paid' | 'unsure';
/** `missing`: the committee looked and did not find it in the bank account. */
export type PaymentState = PaymentReport | 'missing';

export type Receipt = { flat: string; month: string; amount: number; earlier: number; paidBy: string; paidOn: string; number: string };

/** What the committee needs to send the next month's bills. `last` is the newest month billed; `earlier` is dues from before Nestly, which go out with the first bills. */
export type Billing = { monthlyAmount: number; flats: number; last: string | null; earlier: number };

export type CommitteeData = {
  /** `flats` is given when some floors have fewer than the others. */
  blocks: { name: string; floors: number; flatsPerFloor: number; flats?: number }[];
  monthlyAmount: number;
  /** What was still owed from before when the newest bills went out, for all flats together. Below zero when flats had paid ahead. */
  earlier: number;
  /** Flats that still owe something, and how much. */
  owing: { flat: string; amount: number }[];
  /** Oldest first. Never includes this member's own flat: nobody checks their own payment. */
  paymentsToCheck: PaymentToCheck[];
};

/** A payment a flat says it made. It counts only once a committee member finds it in the bank account. */
export type PaymentToCheck = { id: string; flat: string; paidBy: string; amount: number; reportedAt: string; reference: string | null; why: 'unsure' | 'again' | null };
export type CheckResult = 'found' | 'missing';
/** `taken`: someone else answered first. `late`: Undo has closed. `away`: the server can't be reached. */
export type CheckSaved = 'saved' | 'taken' | 'late' | 'away';
/** A payment the committee has answered, whose answer still stands. `waiting`: the flat has sent a newer one, which must be checked first. */
export type CheckedPayment = Pick<PaymentToCheck, 'id' | 'flat' | 'paidBy' | 'amount' | 'reportedAt'> & { result: CheckResult; checkedBy: string; waiting: boolean };
/** `photo`: that photo can't be read or sent. */
/** `many`: this flat has sent as many as a day allows. */
export type ReportSaved = 'sent' | 'photo' | 'many' | 'away';

/** Notices, broken things, the hall, safety and expenses. The same for the made-up society and the real one. False or `away` when it could not be saved. */
export type SharedWork = {
  sendNotice: (words: string) => Promise<boolean>;
  takeDownNotice: (id: string) => Promise<boolean>;
  /** This person has the notices open. */
  readNotices: () => void;
  report: (report: Pick<Problem, 'kind' | 'where' | 'words' | 'photo'>) => Promise<ReportSaved>;
  /** `null` takes this person's own last answer back. */
  answerProblem: (id: string, state: ProblemState | null) => Promise<CheckSaved>;
  /** This person has the report open. */
  seeProblem: (id: string) => void;
  /** What the photo on a report or an expense opens with, or null when it can't be had now. */
  photoLink: (photo: string, of: 'problems' | 'bills') => Promise<string | null>;
  addExpense: (expense: Pick<Expense, 'kind' | 'words' | 'amount' | 'paidOn'> & { bill: string | null }) => Promise<ReportSaved>;
  cancelExpense: (id: string, reason: NonNullable<Expense['cancelled']>['reason']) => Promise<'saved' | 'taken' | 'away'>;
  setTenantsSeeAccounts: (on: boolean) => Promise<boolean>;
  /** 'taken' when a statement is out already, so the balance can't change. */
  /** For the bills not sent yet. Sent bills never change. */
  setMonthlyAmount: (amount: number) => Promise<boolean>;
  /** Bills every flat, once. 'changed' when the amount is not the one that was looked at. */
  sendBills: (month: string, amount: number) => Promise<'sent' | 'changed' | 'away'>;
  /** Asks for a second member's yes. 'phone' when the number is someone else's already. */
  addPerson: (person: { name: string; role: 'resident' | 'committee'; flat: string; kind: HomeKind; phone: string }) => Promise<'saved' | 'phone' | 'away'>;
  /** Guards of an open society. Each needs a secret number of 4 digits. */
  addGuard: (name: string, pin: string) => Promise<boolean>;
  setGuardPin: (id: string, pin: string) => Promise<boolean>;
  /** Their shift ends too. */
  removeGuard: (id: string) => Promise<boolean>;
  /** They can't open Nestly any more. `held` is what the society must now pay back to them. */
  moveOut: (id: string) => Promise<{ held: number } | 'away'>;
  /** For their own home. 'taken' when someone at home has already said so. */
  askToMove: (move: Pick<MoveOut, 'whole' | 'lastDay' | 'payTo'>) => Promise<'saved' | 'taken' | 'away'>;
  cancelMove: (id: string) => Promise<boolean>;
  /** Everyone it is about can't open Nestly any more. 'taken' when it was cancelled or confirmed meanwhile. */
  closeMove: (id: string) => Promise<{ held: number } | 'taken' | 'away'>;
  /** Their own is 'saved' at once. Someone else's is 'asked': it waits for a second member's yes. 'taken' when they have joined the committee or left meanwhile. */
  changePhone: (id: string, phone: string) => Promise<'saved' | 'asked' | 'phone' | 'taken' | 'away'>;
  changeGatePhone: (id: string, phone: string) => Promise<'asked' | 'phone' | 'taken' | 'away'>;
  /** The second yes. 'phone' when someone else got the number meanwhile, so only a no is possible. */
  answerList: (id: string, yes: boolean) => Promise<'saved' | 'phone' | 'taken' | 'away'>;
  takeBackList: (id: string) => Promise<boolean>;
  /** After a phone is lost. Without a person: one's own other phones. The number still works for signing in again. */
  signOutPhones: (id: string | null) => Promise<boolean>;
  signOutGate: (id: string) => Promise<boolean>;
  /** Asks for a second member's yes. */
  askToJoin: (id: string) => Promise<boolean>;
  takeBackJoin: (id: string) => Promise<boolean>;
  takeOff: (id: string) => Promise<boolean>;
  answerJoin: (id: string, yes: boolean) => Promise<'saved' | 'taken' | 'away'>;
  payBack: (id: string, on: string) => Promise<'saved' | 'taken' | 'away'>;
  undoPayBack: (id: string) => Promise<'saved' | 'taken' | 'away'>;
  writeOpening: (amount: number) => Promise<'saved' | 'taken' | 'away'>;
  /** Publishes exactly the figures that were looked at. 'changed' when they are different by now, 'taken' when someone else published the month. */
  publishStatement: (looked: StatementDraft) => Promise<'saved' | 'changed' | 'taken' | 'away'>;
  /** `taken`: another flat asked for that time first. `many`: this flat holds as many times as it may. */
  askForHall: (ask: Pick<HallBooking, 'date' | 'part' | 'reason'>) => Promise<'sent' | 'taken' | 'many' | 'away'>;
  /** `own`: someone from another flat must answer. */
  answerHall: (id: string, yes: boolean) => Promise<'saved' | 'taken' | 'own' | 'away'>;
  cancelHall: (id: string) => Promise<'saved' | 'taken' | 'away'>;
  setHall: (to: { on?: boolean; charge?: number }) => Promise<boolean>;
  addSafety: (item: Pick<SafetyItem, 'kind' | 'place' | 'dueOn'>) => Promise<boolean>;
  /** `gone`: someone took it off the list. */
  renewSafety: (id: string, dueOn: string) => Promise<'saved' | 'gone' | 'away'>;
  removeSafety: (id: string) => Promise<boolean>;
  setFireNeeded: (kind: SafetyItem['kind'], needed: boolean) => Promise<boolean>;
  /** `taken`: it is on the list, or runs into another time. */
  addWaterTime: (time: Omit<WaterTime, 'id'>) => Promise<'saved' | 'taken' | 'away'>;
  removeWaterTime: (id: string) => Promise<boolean>;
  /** The last 14 days, today first. How many, never who. */
  visitorCounts: () => Promise<{ date: string; visits: number }[] | 'away'>;
  /** Newest first, never this member's own flat's. */
  checkedPayments: () => Promise<CheckedPayment[] | 'away'>;
  /** Puts a wrong answer right once Undo is gone. A number is what really reached the bank. `paid_back`: the money has been returned, so it can't change. */
  correctCheck: (id: string, to: CheckResult | number, was: CheckResult) => Promise<'saved' | 'taken' | 'paid_back' | 'away'>;
  /** The number of whoever reported it, for the committee. `made-up`: there is nobody to ring. */
  reporterPhone: (id: string) => Promise<string | 'made-up' | 'none' | 'away'>;
};

/** Setting up a new society, up to its first bills. False or `away` when it could not be saved. */
export type SetupWork = {
  confirmFlats: () => Promise<boolean>;
  /** The list of people and guards is right. Any change to it must be checked again. */
  confirmPeople: () => Promise<boolean>;
  /** From now on everyone on the list can sign in. */
  open: () => Promise<boolean>;
  /** The first person has read what comes next. */
  finish: () => void;
  /** Guards have no flat or number of their own, but need a `pin`. */
  add: (person: Omit<ListedPerson, 'id'> & { pin?: string }) => Promise<'saved' | 'phone' | 'away'>;
  setRole: (id: string, role: 'resident' | 'committee') => Promise<boolean>;
  setKind: (id: string, kind: HomeKind) => Promise<boolean>;
  setPin: (id: string, pin: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** Takes the last change to the list back. */
  undo: () => Promise<boolean>;
  writeUpi: (id: string) => Promise<boolean>;
  answerUpi: (right: boolean) => Promise<'saved' | 'taken' | 'away'>;
  checkOldDue: (flat: string, amount: number) => Promise<'saved' | 'taken' | 'away'>;
  /** `before` is the amount they were shown. */
  undoOldDue: (flat: string, before: number) => Promise<'saved' | 'taken' | 'away'>;
};

/** `not_needed`: the flat has paid or reported since. */
export type ReminderSaved = 'saved' | 'not_needed' | 'away';
/** `closed`: it was not found, and the flat has since answered. */
export type SocietyPayment = PaymentToCheck & {
  month: string;
  earlier: number;
  result: CheckResult | 'closed' | null;
  /** What reached the bank, when it was not what the flat said. */
  found?: number;
  checkedBy: string | null;
  receipt: string | null;
};
/** An amount is what reached the bank, when it was not what the flat said. */
export type Checks = Record<string, CheckResult | number>;

export type Reason = 'Guest' | 'Delivery' | 'Repair' | 'Cab';
export type Company = 'Amazon' | 'Flipkart' | 'Meesho' | 'Swiggy' | 'Zomato' | 'Blinkit' | 'Courier or post';
/** `company` is null for one that is not on the list. `plate` is the last 4 digits of a cab's number. */
export type Why = { reason: Reason; company?: Company | null; plate?: string | null };

/** `none`: the guard phoned the flat and nobody picked up. `told`: the flat said it before they came. */
export type FlatAnswer = { result: VisitorAnswer | 'none'; how: 'app' | 'phone' | 'code' | 'told'; at: number };

/** One person at the gate, from being logged to leaving. Times are in milliseconds. */
export type Visit = Why & {
  id: string;
  flat: string;
  name: string;
  phone: string | null; // Guests with a code are not asked for it.
  guardId: string;
  code: string | null;
  askedAt: number;
  answer: FlatAnswer | null;
  /** The guard has seen the answer and acted on it. */
  done: boolean;
  /** For a parcel kept at the gate: when it was collected. */
  leftAt: number | null;
};

/** `locked`: too many wrong tries. `away`: the server can't be reached. */
export type ShiftResult = 'ok' | 'wrong' | 'locked' | 'away';
export type GuestCodeResult = { id: string } | 'wrong' | 'old' | 'used' | 'locked' | 'away';

/** What a guard does. The same for the made-up gate and the real one. */
export type GateWork = {
  /** Everyone logged at this gate, so the next guard sees who is inside. */
  visits: Visit[];
  /** The last try to read the visits failed, so an answer may be missing. */
  stale: boolean;
  answerOf: (visit: Visit, now: number) => FlatAnswer | null;
  startShift: (guardId: string, pin: string) => Promise<ShiftResult>;
  endShift: () => void;
  /** Names one entry, so that asking again after a failure can't make two. */
  newEntry: () => string;
  /** The new visit's id, or null when it was not saved. */
  askFlat: (entry: string, details: Why & { flat: string; name: string; phone: string }) => Promise<string | null>;
  numberToCall: (visitId: string) => Promise<{ name: string; phone: string } | 'none' | 'away'>;
  /** What the flat said by phone. False when it was not saved. */
  recordCall: (visitId: string, result: FlatAnswer['result']) => Promise<boolean>;
  /** The flat called to change its answer. The guard sees the new one as if it had just come. False when it was not saved. */
  changeAnswer: (visitId: string, result: VisitorAnswer) => Promise<boolean>;
  /** The guard has seen the answer. */
  finish: (visitId: string) => void;
  /** The visitor left, or the parcel was collected. */
  setLeft: (visitId: string, left: boolean) => Promise<boolean>;
  takeCode: (code: string) => Promise<GuestCodeResult>;
  /** Everyone who comes most days. Null until it has been read. */
  helpers: GateHelper[] | null;
  readHelpers: () => void;
  /** With what they said about each flat in `ask`. Gives the entry's id, for Undo. `none`: they work for no flat, so they are not let in. `gone`: no flat has them on its list any more. */
  helperCame: (helperId: string, said: HelperSaid) => Promise<{ id: string } | 'none' | 'gone' | 'away'>;
  /** Also takes back what they said then. No visit after `none`. */
  undoCame: (visit: string | null, said: HelperSaid) => Promise<boolean>;
  helperLeft: (visit: string, left: boolean) => Promise<boolean>;
  /** Null until it has been read. */
  water: Water | null;
  /** The entry's id, for Undo. Null when it could not be saved. */
  waterCame: () => Promise<string | null>;
  undoWaterCame: (id: string) => Promise<boolean>;
  waterStopped: (id: string, stopped: boolean) => Promise<boolean>;
};

/** What an alert was about. */
export type AlertKind = 'visitor' | 'bill' | 'notice' | 'help';
/** Alerts on this phone: someone at the gate, a new bill, a new notice. */
export type Alerts = {
  /** `blocked`: only the phone's settings can turn them on. Null: this phone can't get them, or it isn't known yet. */
  state: 'on' | 'off' | 'blocked' | null;
  /** Off, and they have not said "Not now". */
  offer: boolean;
  turnOn: () => Promise<'on' | 'off' | 'blocked' | 'away'>;
  notNow: () => void;
  /** An alert was tapped, and what it is about is not on the screen yet. */
  tapped: AlertKind | null;
  opened: () => void;
};

/** What the guard has filled in so far for a new visitor. */
export type VisitDraft = Partial<Why> & { flat?: string; name?: string };

export type HallPart = 'morning' | 'evening' | 'whole';
export type HallBooking = {
  id: string;
  flat: string;
  name: string;
  date: string;
  part: HallPart;
  reason: (typeof import('./hall').hallReasons)[number];
  /** What one booking cost when it was asked for. */
  charge: number;
  askedAt: string;
  state: 'asked' | 'booked' | 'refused' | 'cancelled';
  answeredBy: string | null;
};

export type SafetyItem = {
  id: string;
  kind: (typeof import('./safety').safetyKinds)[number];
  /** As typed, so never translated. */
  place: string;
  dueOn: string;
  renewed: { by: string; on: string } | null;
};

/** `again`: the flat says it is still broken. */
export type ProblemState = 'new' | 'coming' | 'fixed' | 'again';
export type Problem = {
  id: string;
  flat: string;
  name: string;
  kind: (typeof import('./problems').problemKinds)[number];
  where: 'flat' | 'shared';
  /** As typed, so never translated. Empty when they only sent a photo or nothing. */
  words: string;
  photo: string | null;
  steps: { state: ProblemState; at: string; by: string }[];
  /** Whether the flat has opened it since someone else's last answer. */
  seen: boolean;
};

export type Notice = {
  id: string;
  /** As typed, so never translated. */
  words: string;
  by: string;
  at: string;
  readBy: string[];
  takenDownBy: string | null;
};

export type Expense = {
  id: string;
  kind: (typeof import('./expenses').expenseKinds)[number];
  /** What it was, as typed. Only for "Something else". */
  words: string;
  amount: number;
  paidOn: string;
  /** The photo's address, or a picture in the app for the made-up ones. Null when there is no bill, which everyone sees. */
  bill: string | number | null;
  addedBy: string;
  addedOn: string;
  cancelled: { by: string; on: string; reason: (typeof import('./expenses').cancelReasons)[number] } | null;
};

/** Money a flat paid beyond its bills. Once everyone who lived there has moved out, it is held until the society pays it back. */
export type Credit = {
  id: string;
  flat: string;
  /** Who paid it, and how to reach them. */
  name: string;
  phone: string;
  amount: number;
  paidOn: string;
  heldOn: string | null;
  paidBack: { by: string; on: string } | null;
};

/** What money was spent on: an expense with a bill, or credit given back to someone who left. */
export type SpentKind = Expense['kind'] | 'Credit paid back';

/** Money that is not maintenance, such as bank interest, as one amount for the month. */
export type OtherMoney = { amount: number; words: string };

/** A published month. The figures are kept as they were, not worked out again. */
export type Statement = {
  month: string;
  opening: number;
  received: number;
  other: OtherMoney | null;
  /** Changes made to months that were already published. */
  correction: number;
  spent: number;
  kinds: { kind: SpentKind; amount: number }[];
  closing: number;
  by: string;
  on: string;
};

/** A statement before it is published. */
export type StatementDraft = Omit<Statement, 'by' | 'on'>;

/** The bank balance the society began with, and its statements, oldest first. */
export type Books = { opening: { month: string; amount: number; by: string } | null; statements: Statement[] };

/** Every day, such as `06:00` to `08:00`. */
export type WaterTime = { id: string; from: string; to: string };
/** `stopped` null: still running, or nobody wrote it down. */
export type WaterSupply = { id: string; came: number; stopped: number | null };
/** `supplies`: the last 30 days, newest first. `since`: the first time anything was written down. */
export type Water = { times: WaterTime[]; supplies: WaterSupply[]; since: number | null };

/** Someone is leaving a flat. `closedOn`: when the committee confirmed it. */
export type MoveOut = {
  id: string;
  flat: string;
  /** Who said so. */
  person: string;
  name: string;
  /** Everyone at home leaves, not only them. */
  whole: boolean;
  lastDay: string;
  /** A UPI ID, for money the society owes them. */
  payTo: string | null;
  askedAt: string;
  closedOn: string | null;
};

/** What a society has besides money and the gate. Optional features are off until the committee turns them on. */
export type Extras = {
  hall: { on: boolean; charge: number; bookings: HallBooking[] };
  safety: SafetyItem[];
  /** Parts of fire safety that the committee says this building does not need. */
  fireNotNeeded: SafetyItem['kind'][];
  water: Water;
  /** A resident only has their own home's. */
  moves: MoveOut[];
  problems: Problem[];
  notices: Notice[];
  expenses: Expense[];
  credits: Credit[];
  books: Books;
  /** Owners and the committee always see the accounts. Tenants only if their society chooses to show them. */
  tenantsSeeAccounts: boolean;
};
