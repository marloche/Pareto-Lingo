// Reading: splits a text into words, finds each one in the pack (any form of it), and works out how much of
// the text you already know. Used by the stories and by your own songs and shows.
import type { Forms } from './forms.ts';
import type { CardRecord } from './progress.ts';
import type { Matcher } from '../lang/index.ts';
import { cardKey } from './progress.ts';
import { isKnown } from './srs.ts';

export interface StoryPage {
  text: string;
  en: string;
}

export interface Story {
  /** The story's number in Global Storybooks. Its files are stories/<lang>/<id>/<page>.jpg and .m4a; page 01 is the cover. */
  id: string;
  /** 1 (easiest) to 5. */
  level: number;
  title: string;
  en: string;
  by: string;
  art: string;
  translator: string;
  reader: string;
  license: string;
  url: string;
  pages: StoryPage[];
}

export interface StoriesFile {
  schema: 1;
  lang: string;
  version: string;
  stories: Story[];
}

/** known: you know it. learning: its card isn't there yet. new: in the pack, not studied. rare: not in the pack. */
export type WordState = 'known' | 'learning' | 'new' | 'name' | 'rare';

export interface Piece {
  text: string;
  /** Words only. */
  word?: { ids: readonly string[]; state: WordState };
}

const WORD = /[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu;

/** Whether a word opens a sentence: nothing, a new line or the end of a sentence comes before it. */
function opens(text: string, at: number): boolean {
  let i = at - 1;
  while (i >= 0 && /["'“”‘’«»(\s—–-]/.test(text[i])) if (text[i--] === '\n') return true;
  return i < 0 || /[.!?…:]/.test(text[i]);
}

/** The pack items a spelling can be, likeliest first; tries the bare verb for "ajudá-lo". */
export function lookUp(word: string, forms: Forms, m: Matcher): readonly string[] {
  const key = m.key(word);
  const ids = forms.find(key);
  if (ids.length) return ids;
  const bare = m.bare?.(key);
  return bare ? forms.find(bare) : [];
}

export function wordState(ids: readonly string[], cards: ReadonlyMap<string, CardRecord>): WordState {
  let state: WordState = ids.length ? 'new' : 'rare';
  for (const id of ids) {
    const c = cards.get(cardKey(id, 'read'));
    if (c && isKnown(c.srs)) return 'known';
    if (c) state = 'learning';
  }
  return state;
}

/** Splits a text into words and what is between them, each word looked up. */
export function readText(text: string, forms: Forms, m: Matcher, cards: ReadonlyMap<string, CardRecord>): Piece[] {
  const found = [...text.matchAll(WORD)].map((x) => ({ at: x.index, text: x[0], starts: opens(text, x.index), capital: /^\p{Lu}/u.test(x[0]) }));
  // A capital in the middle of a sentence means a name; the same word is a name at the start of one too.
  const names = new Set(found.filter((w) => w.capital && !w.starts && !lookUp(w.text, forms, m).length).map((w) => m.key(w.text)));
  const out: Piece[] = [];
  let at = 0;
  for (const w of found) {
    if (w.at > at) out.push({ text: text.slice(at, w.at) });
    const ids = lookUp(w.text, forms, m);
    out.push({ text: w.text, word: { ids, state: !ids.length && names.has(m.key(w.text)) ? 'name' : wordState(ids, cards) } });
    at = w.at + w.text.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

export interface TextStats {
  /** Words, repeats counted. */
  words: number;
  /** Share of them you know, 0–1 (names count as known). */
  known: number;
  /** Different words that are in the pack and not studied yet, in the order they appear. */
  fresh: string[];
}

export function textStats(pieces: readonly Piece[]): TextStats {
  let words = 0;
  let known = 0;
  const fresh = new Set<string>();
  for (const { word } of pieces) {
    if (!word) continue;
    words++;
    if (word.state === 'known' || word.state === 'name') known++;
    if (word.state === 'new') fresh.add(word.ids[0]);
  }
  return { words, known: words ? known / words : 0, fresh: [...fresh] };
}
