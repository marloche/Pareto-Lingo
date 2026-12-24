// Builds a study session: due reviews first, the ones you're likeliest to forget leading; then new items
// in pack order, each shown once (intro, not graded) and tested a few cards later.
import type { Item } from './types.ts';
import { NEW, type Srs } from './srs.ts';
import { cardKey, dayEnd, dayKey, type CardRecord, type Mode, type Settings } from './progress.ts';

export type Step = { kind: 'intro'; itemId: string } | { kind: 'test'; itemId: string; mode: Mode };

/** Whether a kind of card can be studied on this device now (a listening card needs a voice or a recording). */
export type Allow = (item: Item, mode: Mode) => boolean;

/** Cards between a new item's intro and its first test, and before a missed card comes back. */
export const GAP = 3;

/** New items started today (reading cards created this study day), not counting the ones you already knew. */
export function newToday(cards: Iterable<CardRecord>, now: Date, dayStartHour: number): number {
  const today = dayKey(now, dayStartHour);
  let n = 0;
  for (const c of cards) if (c.mode === 'read' && c.added === today && !c.known) n++;
  return n;
}

/**
 * Cards due before the study day ends. Reviewed cards come first, lowest chance of recall first;
 * listening and typing cards not yet tried (state New) come after them.
 */
export function dueCards(cards: Iterable<CardRecord>, now: Date, dayStartHour: number, srs: Srs): CardRecord[] {
  const end = dayEnd(now, dayStartHour).getTime();
  return [...cards]
    .filter((c) => c.srs.dueAt.getTime() <= end)
    .map((c) => ({ c, fresh: c.srs.state === NEW ? 1 : 0, r: srs.recall(c.srs, now) }))
    .sort((a, b) => a.fresh - b.fresh || a.r - b.r || a.c.srs.dueAt.getTime() - b.c.srs.dueAt.getTime())
    .map(({ c }) => c);
}

/** Puts `step` `gap` places after position `from` (or at the end if the list is shorter). */
export function insertLater(steps: Step[], from: number, step: Step, gap = GAP): void {
  steps.splice(Math.min(from + gap + 1, steps.length), 0, step);
}

/** Items without a card yet, the ones you asked for (`first`) before the pack's own order. */
export function newItems(items: readonly Item[], cards: ReadonlyMap<string, CardRecord>, first: readonly string[] = []): Item[] {
  const fresh = items.filter((i) => !cards.has(cardKey(i.id, 'read')));
  if (!first.length) return fresh;
  const asked = first.flatMap((id) => fresh.find((i) => i.id === id) ?? []);
  return [...asked, ...fresh.filter((i) => !asked.includes(i))];
}

export interface PlanOptions {
  allow?: Allow;
  /** A short session: at most this many steps (a new item takes two). */
  limit?: number;
}

/** @param items the pack's items, in teaching order */
export function buildSession(
  items: readonly Item[],
  cards: ReadonlyMap<string, CardRecord>,
  now: Date,
  settings: Settings,
  srs: Srs,
  { allow, limit = Infinity }: PlanOptions = {},
): Step[] {
  const inPack = new Map(items.map((i) => [i.id, i]));
  const mine = [...cards.values()].filter((c) => inPack.has(c.itemId));
  const usable = allow ? mine.filter((c) => allow(inPack.get(c.itemId)!, c.mode)) : mine;
  const steps: Step[] = dueCards(usable, now, settings.dayStartHour, srs)
    .slice(0, limit)
    .map((c) => ({ kind: 'test', itemId: c.itemId, mode: c.mode }));

  // The daily limit is per language: new Japanese words today leave Portuguese's new words alone.
  const today = Math.max(0, settings.newPerDay - newToday(mine, now, settings.dayStartHour));
  const fresh = newItems(items, cards, settings.next).slice(0, Math.min(today, Math.floor((limit - steps.length) / 2)));
  for (const i of fresh) steps.push({ kind: 'intro', itemId: i.id });
  for (const i of fresh) {
    const at = steps.findIndex((s) => s.kind === 'intro' && s.itemId === i.id);
    insertLater(steps, at, { kind: 'test', itemId: i.id, mode: 'read' });
  }
  return steps;
}
