// One answer matcher per pack, chosen by the pack's `matcher` field. A matcher turns text into a key;
// two answers are the same when their keys are equal.
import type { Pack } from '../core/types.ts';
import { ptAnswerKey, ptLooseKey, splitClitics } from './pt.ts';
import { ruAnswerKey } from './ru.ts';
import { jaKey } from './ja.ts';
import { zhKey, zhLooseKey } from './zh.ts';

export interface Matcher {
  key(s: string): string;
  /** A looser key: answers equal here but not under `key` are close (pinyin without tones, Portuguese without accents). */
  loose?(s: string): string;
  /** What a wrong `loose` match is missing, for "Check the …". */
  marks?: string;
  /** Another spelling to look up when a word of a text isn't in the pack: "ajudá-lo" → "ajudar". */
  bare?(word: string): string | undefined;
  /** Words are separated by spaces, so sentences can be split into words (the reader and several drills need it). */
  spaced: boolean;
}

const MATCHERS: Record<Pack['matcher'], Matcher> = {
  pt: { key: ptAnswerKey, loose: ptLooseKey, marks: 'accents', bare: (w) => splitClitics(w)?.verb, spaced: true },
  ru: { key: ruAnswerKey, spaced: true },
  ja: { key: jaKey, spaced: false },
  zh: { key: zhKey, loose: zhLooseKey, marks: 'tones', spaced: false },
};

export const matcherFor = (kind: Pack['matcher']): Matcher => MATCHERS[kind];
