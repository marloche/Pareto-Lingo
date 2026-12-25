// Drills: short practice runs on words you've already studied. They train what cards don't: hearing words
// apart, saying sentences, building them, and picking the right form. Nothing in a drill changes the schedule.
import type { Example, Item } from './types.ts';
import type { Forms } from './forms.ts';
import type { Matcher } from '../lang/index.ts';
import { drillSlots, isDerived, sameInEnglish, slotLabel } from '../lang/tables.ts';
import { editDistance } from './answer.ts';

export type DrillKind = 'hear' | 'speak' | 'build' | 'dictate' | 'forms' | 'gender' | 'gap';

export interface Question {
  itemId: string;
  /** The sentence it is about. */
  ex?: Example;
  /** The choices, in the order shown. */
  options?: string[];
  /** The right choice, or the whole sentence. */
  answer: string;
  /** Sentence building: the words to put in order, shuffled, with a couple that don't belong. */
  tiles?: string[];
  /** Forms: what the answer is ("eu · now"), shown once it's answered. */
  note?: string;
  /** Fill the gap: the song or show it is from, and which of its lines. */
  media?: { id: string; line: number };
}

/** Questions in one run. */
export const DRILL_RUN = 10;
/** Studied words needed before a drill opens. */
export const DRILL_MIN = 5;

type Random = () => number;

export function shuffle<T>(list: readonly T[], random: Random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A sentence's words as spelled, punctuation dropped. */
export const sentenceWords = (text: string): string[] => text.match(/[\p{L}\p{M}\p{N}]+(?:[-'’][\p{L}\p{M}\p{N}]+)*/gu) ?? [];

/** One example sentence per word, `min` to `max` words long, for the words that have one. */
function sentences(studied: readonly Item[], min: number, max: number, random: Random): { item: Item; ex: Example }[] {
  return shuffle(studied, random).flatMap((item) => {
    const fit = item.examples.filter((e) => {
      const n = sentenceWords(e.text).length;
      return e.focus && n >= min && n <= max;
    });
    return fit.length ? [{ item, ex: fit[Math.floor(random() * fit.length)] }] : [];
  });
}

/** "Which word did you hear?": the word among the ones that look and sound most like it. */
export function hearQuestions(studied: readonly Item[], pack: readonly Item[], canHear: (i: Item) => boolean, m: Matcher, n = DRILL_RUN, random: Random = Math.random): Question[] {
  const flat = (i: Item) => (m.loose ? m.loose(i.reading ?? i.text) : m.key(i.reading ?? i.text));
  const single = (i: Item) => i.kind === 'word' && i.pos !== 'phrase' && !/\s/.test(i.text);
  // Wrong answers come from words you've studied and the most common ones.
  const others = [...new Set([...studied, ...pack.slice(0, 600)])].filter(single);
  return shuffle(studied.filter((i) => single(i) && canHear(i)), random)
    .slice(0, n)
    .flatMap((item) => {
      const mine = flat(item);
      const near = others
        // Words that sound the same (a, à) can't be told apart by ear.
        .filter((o) => m.key(o.text) !== m.key(item.text) && !(o.ipa && o.ipa === item.ipa))
        .map((o) => ({ o, d: editDistance(mine, flat(o)) / Math.max(mine.length, flat(o).length) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 8)
        .map(({ o }) => o.text);
      const wrong = shuffle([...new Set(near)], random).slice(0, 3);
      return wrong.length === 3 ? [{ itemId: item.id, answer: item.text, options: shuffle([item.text, ...wrong], random) }] : [];
    });
}

/** Say it after the voice, and dictation: whole sentences. */
export const sentenceQuestions = (studied: readonly Item[], n = DRILL_RUN, random: Random = Math.random): Question[] =>
  sentences(studied, 2, 8, random)
    .slice(0, n)
    .map(({ item, ex }) => ({ itemId: item.id, ex, answer: ex.text }));

/** Put the words in order. The first word loses its capital unless it is a name, so it gives nothing away. */
export function buildQuestions(studied: readonly Item[], m: Matcher, isWord: (key: string) => boolean, n = DRILL_RUN, random: Random = Math.random): Question[] {
  const list = sentences(studied, 3, 8, random);
  const extra = list.flatMap(({ ex }) => sentenceWords(ex.text).slice(1));
  return list.slice(0, n).map(({ item, ex }) => {
    const words = sentenceWords(ex.text);
    if (isWord(m.key(words[0]))) words[0] = words[0].toLowerCase();
    const have = new Set(words.map((w) => m.key(w)));
    const odd = shuffle([...new Set(extra.filter((w) => !have.has(m.key(w)) && /^\p{Ll}/u.test(w)))], random).slice(0, 2);
    return { itemId: item.id, ex, answer: ex.text, tiles: shuffle([...words, ...odd], random) };
  });
}

/** Whether the words picked make the sentence (capitals and punctuation don't matter). */
export const isBuilt = (m: Matcher, picked: readonly string[], sentence: string): boolean => {
  const want = sentenceWords(sentence).map((w) => m.key(w));
  return picked.length === want.length && picked.every((w, i) => m.key(w) === want[i]);
};

/** The gap in a sentence, and which form of the word fills it. */
export function formQuestions(lang: string, studied: readonly Item[], forms: Forms, m: Matcher, n = DRILL_RUN, random: Random = Math.random): Question[] {
  const slots = drillSlots(lang);
  const out: Question[] = [];
  for (const { item, ex } of sentences(studied, 2, 12, random)) {
    if (out.length >= n) break;
    if (item.pos === 'phrase') continue;
    const key = m.key(ex.text.slice(...ex.focus!));
    if (key === m.key(item.text)) continue; // the dictionary form is shown as the clue
    const mine = forms.slotsOf(item.id, key);
    const label = slots.find((s) => mine.includes(s));
    let wrong: string[];
    if (forms.hasTable(item.id)) {
      if (!label) continue;
      wrong = slots.filter((s) => !mine.some((a) => sameInEnglish(lang, a, s))).flatMap((s) => forms.slot(item.id, s) ?? []);
    } else {
      wrong = [item.text, ...forms.all(item.id)].map((f) => m.key(f)).filter((f) => !isDerived(lang, f));
      if (!wrong.includes(key)) continue;
    }
    const pool = [...new Set(wrong)].filter((f) => f !== key);
    if (!pool.length) continue;
    // The commonest forms make the best wrong answers; a few of them, picked at random.
    const picked = shuffle(pool.slice(0, 8), random).slice(0, 3);
    // A verb that opens its sentence can be an order that looks like another form ("Olha!"): no name for it then.
    const named = label && !(item.pos === 'verb' && ex.focus![0] === 0);
    out.push({ itemId: item.id, ex, answer: key, options: shuffle([key, ...picked], random), ...(named ? { note: slotLabel(lang, label) } : {}) });
  }
  return out;
}

const RU_GENDER: Record<string, string> = { m: 'он', f: 'она', n: 'оно' };
/** The word that shows a noun's gender: o / a in Portuguese, он / она / оно in Russian. */
export function genderOf(lang: string, item: Item): string | undefined {
  if (item.pos !== 'noun' || item.kind !== 'word') return undefined;
  if (lang === 'pt') return item.article === 'o' || item.article === 'a' ? item.article : undefined;
  if (lang === 'ru') return RU_GENDER[(item.info ?? '').split(' · ')[0]];
  return undefined;
}
export const genders = (lang: string): string[] => (lang === 'pt' ? ['o', 'a'] : lang === 'ru' ? ['он', 'она', 'оно'] : []);

export function genderQuestions(lang: string, studied: readonly Item[], n = 2 * DRILL_RUN, random: Random = Math.random): Question[] {
  return shuffle(studied, random)
    .flatMap((item) => {
      const answer = genderOf(lang, item);
      return answer ? [{ itemId: item.id, answer, options: genders(lang) }] : [];
    })
    .slice(0, n);
}

/** What a noun's ending tells about its gender, when the rule is a safe one. */
export function genderHint(lang: string, word: string, answer: string): string | undefined {
  const rules: [RegExp, string, string][] =
    lang === 'pt'
      ? [
          [/(?:ção|são|gião)$/, 'a', 'Words in -ção and -são are a.'],
          [/(?:dade|tude)$/, 'a', 'Words in -dade and -tude are a.'],
          [/gem$/, 'a', 'Words in -gem are a.'],
          [/(?:ema|oma|ama)$/, 'o', 'Words from Greek in -ema, -oma, -ama are o, though they end in -a.'],
          [/or$/, 'o', 'Words in -or are o.'],
          [/o$/, 'o', 'Most words in -o are o.'],
          [/a$/, 'a', 'Most words in -a are a.'],
        ]
      : lang === 'ru'
        ? [
            [/[ая]$/, 'она', 'Words in -а and -я are она.'],
            [/[оеё]$/, 'оно', 'Words in -о and -е are оно.'],
            [/[бвгджзйклмнпрстфхцчшщ]$/, 'он', 'Words that end in a consonant are он.'],
          ]
        : [];
  const rule = rules.find(([re]) => re.test(word));
  if (!rule) return undefined;
  return rule[1] === answer ? rule[2] : 'This one breaks the usual pattern: learn it with its article.';
}

export interface DictationWord {
  text: string;
  /** right; accent: only the marks are off; missing: wrong or left out. */
  state: 'right' | 'accent' | 'missing';
}

/** A dictation next to the sentence: each of its words marked, and how it went as a whole. */
export function checkDictation(m: Matcher, typed: string, sentence: string): { words: DictationWord[]; verdict: 'right' | 'close' | 'wrong' } {
  const want = sentenceWords(sentence);
  const got = sentenceWords(typed);
  const loose = (s: string) => (m.loose ? m.loose(s) : m.key(s));
  const same = (a: string, b: string) => (m.key(a) === m.key(b) ? 2 : loose(a) === loose(b) ? 1 : 0);
  // Longest run of matching words in order (a dynamic-programming table), so one missed word doesn't shift the rest.
  const best = Array.from({ length: want.length + 1 }, () => new Array<number>(got.length + 1).fill(0));
  for (let i = want.length - 1; i >= 0; i--) {
    for (let j = got.length - 1; j >= 0; j--) {
      const s = same(want[i], got[j]);
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], s ? best[i + 1][j + 1] + s : 0);
    }
  }
  const words: DictationWord[] = [];
  for (let i = 0, j = 0; i < want.length; i++) {
    let state: DictationWord['state'] = 'missing';
    for (let k = j; k < got.length; k++) {
      const s = same(want[i], got[k]);
      if (s && best[i][j] === best[i + 1][k + 1] + s && best[i][j] === best[i][k]) {
        state = s === 2 ? 'right' : 'accent';
        j = k + 1;
        break;
      }
    }
    words.push({ text: want[i], state });
  }
  const off = words.filter((w) => w.state === 'missing').length;
  const extra = got.length > want.length ? got.length - want.length : 0;
  if (!off && !extra) return { words, verdict: words.every((w) => w.state === 'right') ? 'right' : 'close' };
  return { words, verdict: got.length && off + extra === 1 && want.length >= 4 ? 'close' : 'wrong' };
}
