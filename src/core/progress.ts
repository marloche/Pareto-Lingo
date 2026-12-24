// What the app stores about you, kept apart from the read-only pack. Cards join pack items by id only.
import type { Grade, SrsCard } from './srs.ts';

/**
 * read: see the word, recall the meaning. listen: hear the word, recall the meaning.
 * write: see the meaning and the sentence, type the word.
 */
export type Mode = 'read' | 'listen' | 'write';
export const MODES: readonly Mode[] = ['read', 'listen', 'write'];

export interface CardRecord {
  /** `${itemId}|${mode}` */
  key: string;
  itemId: string;
  mode: Mode;
  /** Study day it was created (YYYY-MM-DD), for the daily limit on new items. */
  added: string;
  srs: SrsCard;
  /** Reading cards: skipped with "I already know this", so it doesn't use up the daily limit. */
  known?: true;
  /** Reading cards: your own note on the word. */
  note?: string;
}

export interface ReviewEntry {
  /** When, in ms since 1970. */
  at: number;
  key: string;
  grade: Grade;
}

export interface Settings {
  /** Language pack in use, e.g. "pt". */
  lang: string;
  /** The main language this device was last switched to by an update (see `toMainLanguage`). */
  main?: string;
  /** New items (letters, words, grammar) per study day. */
  newPerDay: number;
  /** Target chance of remembering a card when it comes due (FSRS desired retention). */
  retention: number;
  /** A study day starts at this hour, so late nights count for the day before. */
  dayStartHour: number;
  /** Read words and sentences aloud. */
  speak: boolean;
  /** Words you know well by eye also get a card you only hear. */
  listenCards: boolean;
  /** Words you know very well also get a card you type. */
  typeCards: boolean;
  /** Items to learn before the pack's own order, in this order (added from the reader or a word's page). */
  next?: string[];
  /** Stories read to the end, as "pt:0008". */
  read?: string[];
  /** When progress was last exported (or imported) on this device, in ms since 1970. */
  lastBackup?: number;
}

/** The language a new device starts with, listed first everywhere. */
export const MAIN_LANG = 'pt';

export const DEFAULT_SETTINGS: Settings = { lang: MAIN_LANG, newPerDay: 10, retention: 0.9, dayStartHour: 4, speak: true, listenCards: true, typeCards: true };

/**
 * Devices from before the main language changed are switched to it once; after that the choice made in the
 * app stands. Returns the settings to save, or undefined when there is nothing to change.
 */
export const toMainLanguage = (s: Settings): Settings | undefined => (s.main === MAIN_LANG ? undefined : { ...s, lang: MAIN_LANG, main: MAIN_LANG });

export const cardKey = (itemId: string, mode: Mode) => `${itemId}|${mode}`;

/** Takes a card key apart: "pt:w:noun:casa|listen" → the item id and the mode. */
export function splitKey(key: string): { itemId: string; mode: Mode } {
  const at = key.lastIndexOf('|');
  return { itemId: key.slice(0, at), mode: MODES.find((m) => m === key.slice(at + 1)) ?? 'read' };
}

/** A date as local YYYY-MM-DD. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The study day a moment belongs to, as local YYYY-MM-DD; each day starts at `startHour`. */
export function dayKey(t: Date | number, startHour: number): string {
  const d = new Date(t);
  if (d.getHours() < startHour) d.setDate(d.getDate() - 1);
  return ymd(d);
}

/** The study day `delta` days from `key` (calendar arithmetic, safe across daylight-saving changes). */
export function shiftDay(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + delta, 12));
}

/** When the current study day ends: the next `startHour` o'clock. */
export function dayEnd(now: Date, startHour: number): Date {
  const end = new Date(now);
  end.setHours(startHour, 0, 0, 0);
  if (end <= now) end.setDate(end.getDate() + 1);
  return end;
}
