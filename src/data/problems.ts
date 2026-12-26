import { isOwn } from './own';
import type { Extras, Person, Problem, ProblemState } from './types';

// Broken things: reported by a flat, answered by the committee. The database must enforce the same rules once there is one.

export const problemKinds = ['Water', 'Lights', 'The lift', 'Cleaning', 'Something else'] as const;
export const problemTitles = {
  Water: 'Trouble with water',
  Lights: 'Trouble with the lights',
  'The lift': 'Trouble with the lift',
  Cleaning: 'Trouble with cleaning',
  'Something else': 'Something is broken',
} as const satisfies Record<Problem['kind'], string>;

export const stateOf = ({ steps }: Problem): ProblemState => steps[steps.length - 1].state;
export const isOwnProblem = (person: Person, p: Problem) => isOwn(person, p.flat, p.steps[0].at);
const waits = (p: Problem) => stateOf(p) === 'new' || stateOf(p) === 'again';

/** This flat's own reports, newest first. */
export const ownProblems = ({ problems }: Extras, person: Person) => problems.filter((p) => isOwnProblem(person, p)).reverse();

/** Every report, for the committee: those nobody has answered, then those being fixed, then the fixed ones. */
export function allProblems({ problems }: Extras, person: Person) {
  if (!person.committee) return [];
  const rank = (p: Problem) => (waits(p) ? 0 : stateOf(p) === 'coming' ? 1 : 2);
  return [...problems].reverse().sort((a, b) => rank(a) - rank(b));
}

export const unansweredProblems = (extras: Extras, person: Person) => allProblems(extras, person).filter(waits);

/** One report, for the flat that made it and for the committee. */
export const findProblem = ({ problems }: Extras, person: Person, id: string) =>
  problems.find((p) => p.id === id && (isOwnProblem(person, p) || person.committee)) ?? null;

type Report = Pick<Problem, 'kind' | 'where' | 'words' | 'photo'>;

/** A shared part of the building needs words, or nobody can find it. */
export const needsWords = ({ where, words }: Pick<Report, 'where' | 'words'>) => where === 'shared' && !words.trim();

export function reportProblem(extras: Extras, person: Person, report: Report, at: string): Extras {
  if (needsWords(report)) return extras;
  const { problems } = extras;
  const problem: Problem = { ...report, words: report.words.trim(), id: `b${problems.length + 1}`, flat: person.flat, name: person.name, steps: [{ state: 'new', at, by: person.id }], seen: true };
  return { ...extras, problems: [...problems, problem] };
}

/** What this person may say about a report next. */
export function nextStates(problem: Problem, person: Person): ProblemState[] {
  const own = isOwnProblem(person, problem);
  if (!own && !person.committee) return [];
  if (stateOf(problem) === 'fixed') return own ? ['again'] : [];
  return person.committee && waits(problem) ? ['coming', 'fixed'] : ['fixed'];
}

const change = (extras: Extras, id: string, to: (p: Problem) => Problem): Extras => ({ ...extras, problems: extras.problems.map((p) => (p.id === id ? to(p) : p)) });

export function answerProblem(extras: Extras, person: Person, id: string, state: ProblemState, at: string): Extras {
  const problem = findProblem(extras, person, id);
  if (!problem || !nextStates(problem, person).includes(state)) return extras;
  return change(extras, id, (p) => ({ ...p, steps: [...p.steps, { state, at, by: person.id }], seen: isOwnProblem(person, p) }));
}

/** Takes back this person's own last answer. The report itself stays. */
export function undoAnswer(extras: Extras, person: Person, id: string): Extras {
  const problem = findProblem(extras, person, id);
  if (!problem || problem.steps.length < 2 || problem.steps[problem.steps.length - 1].by !== person.id) return extras;
  return change(extras, id, (p) => ({ ...p, steps: p.steps.slice(0, -1), seen: true }));
}

/** The flat has read the latest answer. */
export const markSeen = (extras: Extras, person: Person, id: string): Extras =>
  extras.problems.some((p) => p.id === id && isOwnProblem(person, p) && !p.seen) ? change(extras, id, (p) => ({ ...p, seen: true })) : extras;
