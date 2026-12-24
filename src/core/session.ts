// One study session, worked through step by step. Pure: the UI shows the current step and reports
// back; ordering and the end-of-session numbers live here so they can be unit-tested.
import { insertLater, type Step } from './queue.ts';
import { AGAIN, type Grade } from './srs.ts';
import { cardKey, type Mode, type ReviewEntry } from './progress.ts';
import type { Graded } from './study.ts';

export interface Session {
  steps: Step[];
  /** Index of the current step; equal to steps.length when the session is over. */
  at: number;
  startedAt: number;
  /** Coverage (0–1) when the session started, for the summary. */
  coverageBefore: number;
  /** Cards that were due when the session started (reviews, as opposed to new items). */
  reviewKeys: Set<string>;
  /** Items introduced (new) in this session. */
  newIds: Set<string>;
  /** The first grade each card got in this session. */
  first: Map<string, Grade>;
  /** New items whose intro has been seen. */
  introduced: number;
  /** New items skipped with "I already know this". */
  known: number;
  /** One entry per step taken, newest last, so Back can take steps back. */
  history: Undo[];
  /** The kind of card left out for the rest of this session ("Can't listen now"). */
  dropped?: Mode;
  /** A practice run (its title, e.g. "Alphabet"): graded like a lesson, but nothing is saved. */
  practice?: string;
  /** Handwriting practice: each letter is traced, then written from memory (see core/hand.ts). */
  hand?: boolean;
}

/** The session as it was before a step, plus the card whose first grade that step recorded (if any). */
export interface Undo {
  steps: Step[];
  at: number;
  introduced: number;
  known: number;
  newIds: Set<string>;
  /** The step saved a grade, which has to be taken back too. */
  graded: boolean;
  firstKey?: string;
}

const remember = (s: Session, graded: boolean, firstKey?: string) =>
  s.history.push({ steps: [...s.steps], at: s.at, introduced: s.introduced, known: s.known, newIds: new Set(s.newIds), graded, ...(firstKey ? { firstKey } : {}) });

export function startSession(steps: Step[], startedAt: number, coverageBefore: number, practice?: string): Session {
  const newIds = new Set(steps.filter((s) => s.kind === 'intro').map((s) => s.itemId));
  const reviewKeys = new Set(
    steps.flatMap((s) => (s.kind === 'test' && !newIds.has(s.itemId) ? [cardKey(s.itemId, s.mode)] : [])),
  );
  return { steps, at: 0, startedAt, coverageBefore, reviewKeys, newIds, first: new Map(), introduced: 0, known: 0, history: [], ...(practice ? { practice } : {}) };
}

export const currentStep = (s: Session): Step | undefined => s.steps[s.at];
export const isOver = (s: Session) => s.at >= s.steps.length;

/** The current step is an intro and it has been seen. */
export function introSeen(s: Session): void {
  if (currentStep(s)?.kind !== 'intro') throw new Error('The current step is not an intro.');
  remember(s, false);
  s.introduced++;
  s.at++;
}

/**
 * "I already know this" on the current intro: the item's test is dropped too, and `instead` (the next new
 * item, if there is one) is added at the end so the session still teaches as many new ones.
 */
export function introKnown(s: Session, instead?: string): void {
  const step = currentStep(s);
  if (step?.kind !== 'intro') throw new Error('The current step is not an intro.');
  remember(s, true);
  s.known++;
  s.newIds.delete(step.itemId);
  s.steps = s.steps.filter((x, i) => i <= s.at || x.itemId !== step.itemId);
  if (instead) {
    s.newIds.add(instead);
    s.steps.push({ kind: 'intro', itemId: instead }, { kind: 'test', itemId: instead, mode: 'read' });
  }
  s.at++;
}

/** Leaves out one kind of card for the rest of this session ("Can't listen now"); the cards stay due. */
export function dropMode(s: Session, mode: Mode, from = s.at): void {
  s.dropped = mode;
  s.steps = s.steps.filter((x, i) => i < from || x.kind !== 'test' || x.mode !== mode);
}

/** Records the grade of the current test and moves on; a card to see again comes back a few steps later. */
export function testGraded(s: Session, g: Graded): void {
  const step = currentStep(s);
  if (step?.kind !== 'test') throw new Error('The current step is not a test.');
  remember(s, !s.practice, s.first.has(g.entry.key) ? undefined : g.entry.key);
  if (!s.first.has(g.entry.key)) s.first.set(g.entry.key, g.entry.grade);
  if (g.again) insertLater(s.steps, s.at, { kind: 'test', itemId: step.itemId, mode: step.mode });
  s.at++;
}

export const canGoBack = (s: Session) => s.history.length > 0;

/**
 * Takes the last step back: the step it returns is current again, a card it sent round again is
 * taken out, and its first grade is forgotten. Undoing the saved grade itself (when `graded` is set on
 * what this returns) is the caller's job.
 */
export function stepBack(s: Session): Undo | undefined {
  const u = s.history.pop();
  if (!u) return undefined;
  s.steps = u.steps;
  s.at = u.at;
  s.introduced = u.introduced;
  s.known = u.known;
  s.newIds = u.newIds;
  if (u.firstKey) s.first.delete(u.firstKey);
  if (s.dropped) dropMode(s, s.dropped, s.at + 1);
  return u;
}

export interface Progress {
  /** Reviews graded so far / reviews in the session. */
  reviewsDone: number;
  reviews: number;
  /** New items introduced so far / new items in the session. */
  newDone: number;
  fresh: number;
}

export function sessionProgress(s: Session): Progress {
  const planned = new Set(s.steps.flatMap((x) => (x.kind === 'test' ? [cardKey(x.itemId, x.mode)] : [])));
  let reviewsDone = 0;
  let reviews = 0;
  for (const k of s.reviewKeys) {
    if (s.first.has(k)) reviewsDone++;
    if (s.first.has(k) || planned.has(k)) reviews++;
  }
  return { reviewsDone, reviews, newDone: s.introduced, fresh: s.newIds.size };
}

export interface Summary {
  /** Review cards graded. */
  reviews: number;
  /** Share of those remembered on the first try (graded Hard or better), 0–1; null if there were none. */
  remembered: number | null;
  /**
   * New items tested at least once. One that was only shown isn't saved (its card starts at the first
   * test), so it comes back as new next time and doesn't count here.
   */
  fresh: number;
  /** New items skipped with "I already know this". */
  known: number;
  /** Whole minutes from start to now, at least 1. */
  minutes: number;
}

/** New items in this session that have been tested at least once. */
export const testedNew = (s: Session): string[] => [...s.newIds].filter((id) => s.first.has(cardKey(id, 'read')));

export function summarize(s: Session, now: number): Summary {
  let reviews = 0;
  let ok = 0;
  for (const [key, grade] of s.first) {
    if (!s.reviewKeys.has(key)) continue;
    reviews++;
    if (grade !== AGAIN) ok++;
  }
  return { reviews, remembered: reviews ? ok / reviews : null, fresh: testedNew(s).length, known: s.known, minutes: Math.max(1, Math.round((now - s.startedAt) / 60_000)) };
}

/** Reviews and new items in a planned session (each new item is an intro plus a test). */
export function planCounts(steps: readonly Step[]): { reviews: number; fresh: number } {
  const fresh = steps.filter((s) => s.kind === 'intro').length;
  return { reviews: steps.length - 2 * fresh, fresh };
}

/**
 * Typical seconds per card from the review log: the median gap between reviews made less than two
 * minutes apart, over the most recent 300. Falls back to `fallback` until there are 20 such gaps.
 */
export function secondsPerCard(log: readonly ReviewEntry[], fallback = 12): number {
  const gaps: number[] = [];
  for (let i = Math.max(1, log.length - 300); i < log.length; i++) {
    const d = (log[i].at - log[i - 1].at) / 1000;
    if (d > 0 && d < 120) gaps.push(d);
  }
  if (gaps.length < 20) return fallback;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/** Minutes a planned session should take at your own pace, at least 1. */
export const estimateMinutes = (steps: readonly Step[], log: readonly ReviewEntry[]) =>
  Math.max(1, Math.round((steps.length * secondsPerCard(log)) / 60));
