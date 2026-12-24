// Grading one card: updates its memory state, logs the review, and unlocks a word's other cards as its
// reading card gets stronger (recognize it first, then hear it, then produce it).
import type { Item } from './types.ts';
import { AGAIN, EASY, REVIEW, type Grade, type Srs } from './srs.ts';
import { cardKey, dayKey, type CardRecord, type Mode, type ReviewEntry } from './progress.ts';
import type { Allow } from './queue.ts';

/** A word's listening card unlocks once its reading card's review interval reaches this many days. */
export const LISTEN_UNLOCK_DAYS = 7;
/** A word's typing card unlocks once its reading card's review interval reaches this many days. */
export const WRITE_UNLOCK_DAYS = 21;
/** A card due again within this many minutes comes back in the same session. */
export const SAME_SESSION_MINUTES = 20;
/** A card forgotten this many times (after it was once known) is marked tricky. */
export const TRICKY_LAPSES = 4;

export const isTricky = (c: CardRecord | undefined) => !!c && c.srs.lapses >= TRICKY_LAPSES;

export interface Graded {
  /** Cards to save: the graded one, and any this review unlocked. */
  save: CardRecord[];
  entry: ReviewEntry;
  /** Show this card again later in the same session. */
  again: boolean;
  /** The listening or typing cards this review unlocked. */
  unlocked: CardRecord[];
}

/** Only words get a typing card, and only when an example marks the word (the gap to fill). */
export const canWrite = (item: Item) => item.kind === 'word' && item.examples.some((e) => e.focus);
export const canListen = (item: Item) => item.kind === 'word';

/** @param allow which cards may be unlocked here; the ones that may not wait for a later review */
export function gradeCard(
  srs: Srs,
  cards: ReadonlyMap<string, CardRecord>,
  item: Item,
  mode: Mode,
  grade: Grade,
  now: Date,
  dayStartHour: number,
  allow: Allow = () => true,
): Graded {
  const key = cardKey(item.id, mode);
  const today = dayKey(now, dayStartHour);
  const before = cards.get(key) ?? { key, itemId: item.id, mode, added: today, srs: srs.newCard(now) };
  const after: CardRecord = { ...before, srs: srs.review(before.srs, grade, now) };

  const unlocked: CardRecord[] = [];
  const unlock = (next: Mode, days: number, can: boolean) => {
    const k = cardKey(item.id, next);
    if (can && after.srs.state === REVIEW && after.srs.scheduledDays >= days && !cards.has(k) && allow(item, next)) {
      unlocked.push({ key: k, itemId: item.id, mode: next, added: today, srs: srs.newCard(now) });
    }
  };
  if (mode === 'read') {
    unlock('listen', LISTEN_UNLOCK_DAYS, canListen(item));
    unlock('write', WRITE_UNLOCK_DAYS, canWrite(item));
  }

  const soon = after.srs.dueAt.getTime() - now.getTime() <= SAME_SESSION_MINUTES * 60_000;
  return { save: [after, ...unlocked], entry: { at: now.getTime(), key, grade }, again: grade === AGAIN || soon, unlocked };
}

/**
 * "I already know this" on a new item: its card starts as an Easy one, so it comes back after a while to
 * make sure, and it doesn't count toward today's new items.
 */
export function skipKnown(srs: Srs, cards: ReadonlyMap<string, CardRecord>, item: Item, now: Date, dayStartHour: number): Graded {
  const g = gradeCard(srs, cards, item, 'read', EASY, now, dayStartHour, () => false);
  return { ...g, save: g.save.map((c) => ({ ...c, known: true as const })), again: false };
}
