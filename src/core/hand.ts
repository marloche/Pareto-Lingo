// Handwriting practice: trace a letter, write it from memory, then compare it with the letter laid
// over your writing and grade yourself. A practice run, so nothing is saved. Print letters only.
import type { Item } from './types.ts';
import type { PracticeSet } from './practice.ts';

/** Letters in one handwriting run (about 30 seconds each). */
export const HAND_RUN = 10;

/** A letter with its capital, "Б б" (Portuguese "letters" are spellings like "lh", which need no writing practice). */
const isPair = (text: string) => {
  const [big, small, more] = letterForms(text);
  return !!small && !more && [...small].length === 1 && big.toLowerCase() === small;
};

/** The letters you've studied, to practice writing; undefined before you've studied any. */
export function handwriting(items: readonly Item[], hasCard: (key: string) => boolean): PracticeSet | undefined {
  const keys = items.filter((i) => i.kind === 'letter' && isPair(i.text)).map((i) => `${i.id}|read`).filter(hasCard);
  return keys.length ? { id: 'hand:letters', title: 'Handwriting', keys } : undefined;
}

/** A letter's print forms, capital first: "Б б" → ["Б", "б"]. */
export const letterForms = (text: string): string[] => text.split(/\s+/).filter(Boolean);

const MARK = /\p{M}/u;

/**
 * A word with every copy of the letter left out, as pieces: text, or null for a gap. "бабушка" with
 * ["Б", "б"] → [null, "а", null, "ушка"]. A stress mark on a left-out vowel goes with it.
 */
export function blankLetter(word: string, forms: readonly string[]): (string | null)[] {
  const chars = [...word.normalize('NFC')];
  const out: (string | null)[] = [];
  for (let i = 0; i < chars.length; i++) {
    if (forms.includes(chars[i])) {
      out.push(null);
      while (i + 1 < chars.length && MARK.test(chars[i + 1])) i++;
      continue;
    }
    const last = out.length - 1;
    if (last >= 0 && out[last] !== null) out[last] += chars[i];
    else out.push(chars[i]);
  }
  return out;
}
