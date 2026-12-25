// Your own songs and shows: reads their words (pasted text, .lrc, .srt or .vtt), finds the words worth
// learning first (the ones it repeats most), and makes the "Fill the gap" questions from its lines.
import type { Item } from './types.ts';
import type { CardRecord } from './progress.ts';
import type { Forms } from './forms.ts';
import type { Matcher } from '../lang/index.ts';
import { cardKey } from './progress.ts';
import { DRILL_RUN, shuffle, type Question } from './drills.ts';
import { readText, wordState } from './reader.ts';

export type MediaKind = 'song' | 'show';

/** A line of a song, or one subtitle. */
export interface Line {
  text: string;
  /** Seconds into the file. A line without a start can't be played by itself. */
  start?: number;
  /** Only when the file says so; else the line lasts until the next one. */
  end?: number;
  /** From an English subtitle file: the app never translates by itself. */
  en?: string;
  /** Starts a new verse. */
  gap?: true;
}

export interface MediaItem {
  id: string;
  lang: string;
  kind: MediaKind;
  title: string;
  lines: Line[];
  /** When it was added, in ms since 1970. */
  added: number;
  /** Its sound or video. The file itself is stored apart, on the device it was added on only. */
  file?: { name: string; size: number; video?: true };
}

/* ---------- Reading the words ---------- */

const STAMP = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?`;
const CUE = new RegExp(String.raw`^\s*${STAMP}\s*-->\s*${STAMP}`);
const LRC = /^\s*((?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+)(.*)$/;
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '’', '&nbsp;': ' ', '&lrm;': '', '&rlm;': '' };

const seconds = (h: string | undefined, m: string, s: string, f = '0') => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(`0.${f}`);

/** A subtitle's text without its styling, sound descriptions ("[música]", "(risos)") and note signs. */
const cleanCue = (s: string) =>
  s
    .replace(/<[^>]*>|\{\\[^}]*\}|\[[^\]]*\]|[♪♫]/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|nbsp|lrm|rlm|#39);/g, (e) => ENTITIES[e])
    .replace(/^\s*[-–—]?\s*\([^)]*\)\s*$/, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** .srt and .vtt: a time line, then the text up to the next empty line. */
function fromCues(rows: readonly string[]): Line[] {
  const cues: { start: number; end: number; rows: string[] }[] = [];
  let open = false;
  for (const row of rows) {
    const t = CUE.exec(row);
    if (t) {
      // Some files have no empty line between subtitles: the next one's number isn't text.
      const last = cues.at(-1);
      if (open && last && /^\s*\d+\s*$/.test(last.rows.at(-1) ?? '')) last.rows.pop();
      cues.push({ start: seconds(t[1], t[2], t[3], t[4]), end: seconds(t[5], t[6], t[7], t[8]), rows: [] });
      open = true;
    } else if (!row.trim()) open = false;
    else if (open) cues.at(-1)!.rows.push(row);
  }
  const out: Line[] = [];
  for (const c of cues.sort((a, b) => a.start - b.start)) {
    const text = cleanCue(c.rows.map(cleanCue).join(' '));
    if (!text) continue;
    const last = out.at(-1);
    // The same text shown again right away is one line.
    if (last && last.text === text && c.start - last.end! < 0.2) last.end = Math.max(last.end!, c.end);
    else out.push({ text, start: c.start, end: Math.max(c.end, c.start) });
  }
  return out;
}

function fromLrc(rows: readonly string[]): { lines: Line[]; title?: string } {
  const tags: Record<string, string> = {};
  const all: { at: number; text: string }[] = [];
  for (const row of rows) {
    const m = LRC.exec(row);
    if (m) {
      const text = m[2].replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
      // A chorus can be written once with all its times: "[00:12.00][01:15.30]…".
      for (const t of m[1].matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)) all.push({ at: seconds(undefined, t[1], t[2], t[3]), text });
    } else {
      const tag = /^\s*\[([a-z]+):(.*)\]\s*$/i.exec(row);
      if (tag) tags[tag[1].toLowerCase()] = tag[2].trim();
    }
  }
  const shift = (Number(tags.offset) || 0) / 1000; // a positive offset shows the words sooner
  const lines: Line[] = [];
  let gap = false;
  for (const { at, text } of all.sort((a, b) => a.at - b.at)) {
    const start = Math.max(0, at - shift);
    const last = lines.at(-1);
    if (text) {
      lines.push({ text, start, ...(gap && last ? { gap: true as const } : {}) });
      gap = false;
    } else {
      // A time without words is where the line before it ends.
      if (last && last.end === undefined) last.end = start;
      gap = true;
    }
  }
  return { lines, ...(tags.ti ? { title: tags.ti } : {}) };
}

/** Pasted words: a line each; an empty line or a heading like "[Refrão]" starts a new verse. */
function fromPlain(rows: readonly string[]): Line[] {
  const out: Line[] = [];
  let gap = false;
  for (const row of rows) {
    const text = row.replace(/\s+/g, ' ').trim();
    if (!text || /^\[[^\]]*\]$/.test(text)) gap = true;
    else {
      out.push({ text, ...(gap && out.length ? { gap: true as const } : {}) });
      gap = false;
    }
  }
  return out;
}

/** Reads words in any of the formats; the text itself shows which one it is. */
export function parseWords(raw: string): { lines: Line[]; title?: string } {
  const rows = raw.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  if (rows.some((r) => CUE.test(r))) return { lines: fromCues(rows) };
  if (rows.some((r) => LRC.test(r))) return fromLrc(rows);
  return { lines: fromPlain(rows) };
}

/** Alphabets a subtitle file may be written in when it isn't Unicode, as many older ones aren't. */
const OLD_CHARSET: Record<string, string> = { ru: 'windows-1251', ja: 'shift_jis', zh: 'gb18030' };

/** The text of a file, in Unicode or in the language's older character set. */
export function decodeWords(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>, lang: string): string {
  const b = new Uint8Array(bytes);
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) return new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder(OLD_CHARSET[lang] ?? 'windows-1252').decode(b);
  }
}

/** The words as one text again, for changing them. */
export const plainWords = (lines: readonly Line[]): string => lines.map((l) => (l.gap ? `\n${l.text}` : l.text)).join('\n');

/* ---------- Times ---------- */

export const isTimed = (lines: readonly Line[]): boolean => lines.some((l) => l.start !== undefined);

/** The line being sung or said `t` seconds in: the last one that has started, or -1 before the first. */
export function lineAt(lines: readonly Line[], t: number): number {
  let at = -1;
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i].start;
    if (start === undefined) continue;
    if (start > t + 0.02) break;
    at = i;
  }
  return at;
}

/** Where a line ends: its own end, else the start of the next one, else the end of the file. */
export function endOf(lines: readonly Line[], i: number, length = Infinity): number {
  return lines[i]?.end ?? lines.slice(i + 1).find((l) => l.start !== undefined)?.start ?? length;
}

/** The words were changed: lines that are still there keep their time and their English. */
export function keepTimes(was: readonly Line[], next: readonly Line[]): Line[] {
  const carry = (from: Line, to: Line): Line => ({
    ...to,
    ...(from.start === undefined ? {} : { start: from.start }),
    ...(from.end === undefined ? {} : { end: from.end }),
    ...(from.en === undefined ? {} : { en: from.en }),
  });
  if (was.length === next.length) return next.map((l, i) => carry(was[i], l));
  let from = 0;
  return next.map((l) => {
    const at = was.findIndex((w, i) => i >= from && w.text === l.text);
    if (at < 0) return l;
    from = at + 1;
    return carry(was[at], l);
  });
}

/** Puts each English subtitle under the line it is on screen with longest. */
export function addEnglish(lines: readonly Line[], english: readonly Line[]): Line[] {
  const en: string[][] = lines.map(() => []);
  for (const e of english) {
    if (e.start === undefined) continue;
    const till = e.end ?? e.start + 2;
    let best = -1;
    let most = 0.1; // less than this together is only a touch
    for (let i = 0; i < lines.length; i++) {
      const start = lines[i].start;
      if (start === undefined) continue;
      if (start >= till) break;
      const both = Math.min(till, endOf(lines, i, start + 5)) - Math.max(e.start, start);
      if (both > most) [best, most] = [i, both];
    }
    if (best >= 0) en[best].push(e.text);
  }
  return lines.map(({ en: _, ...l }, i) => (en[i].length ? { ...l, en: en[i].join(' ') } : l));
}

/* ---------- Which words to learn first ---------- */

/** How often each word comes up, whatever form it takes. Doesn't depend on what you know, so it is worked out once. */
export interface Tally {
  words: number;
  /** Names count as known. */
  names: number;
  rare: number;
  groups: { ids: readonly string[]; n: number }[];
}

export function tally(lines: readonly Line[], forms: Forms, m: Matcher): Tally {
  const out: Tally = { words: 0, names: 0, rare: 0, groups: [] };
  const at = new Map<string, Tally['groups'][number]>();
  for (const { word } of readText(lines.map((l) => l.text).join('\n'), forms, m, new Map())) {
    if (!word) continue;
    out.words++;
    if (word.state === 'name') out.names++;
    else if (!word.ids.length) out.rare++;
    else {
      const key = word.ids.join(' ');
      const group = at.get(key);
      if (group) group.n++;
      else {
        const g = { ids: word.ids, n: 1 };
        at.set(key, g);
        out.groups.push(g);
      }
    }
  }
  return out;
}

export interface KeyWord {
  id: string;
  /** Times it comes up. */
  n: number;
  /** It has a card already. */
  learning: boolean;
}

export interface Needs {
  words: number;
  /** Words you know, repeats counted. */
  known: number;
  /** The pack's words in it that you don't know yet: the most repeated first, then the most common in the language. */
  keys: KeyWord[];
}

export function needs(t: Tally, cards: ReadonlyMap<string, CardRecord>, rank: (id: string) => number): Needs {
  let known = t.names;
  const keys = new Map<string, KeyWord>();
  for (const { ids, n } of t.groups) {
    const state = wordState(ids, cards);
    if (state === 'known') {
      known += n;
      continue;
    }
    const learning = state === 'learning';
    const id = (learning && ids.find((i) => cards.has(cardKey(i, 'read')))) || ids[0];
    const k = keys.get(id);
    if (k) k.n += n;
    else keys.set(id, { id, n, learning });
  }
  return { words: t.words, known, keys: [...keys.values()].sort((a, b) => b.n - a.n || rank(a.id) - rank(b.id)) };
}

/** Share of the words you'd know after learning the first `k` key words, 0–1. */
export const knownAfter = (x: Needs, k = 0): number => (x.words ? x.keys.slice(0, k).reduce((sum, w) => sum + w.n, x.known) / x.words : 0);

/** From this share on, the rest can be guessed from what is around it. */
export const READY = 0.9;

/** Key words left until it is ready. When the pack doesn't have enough of its words, all of them. */
export function toReady(x: Needs): number {
  for (let k = 0; k <= x.keys.length; k++) if (knownAfter(x, k) >= READY) return k;
  return x.keys.length;
}

/** Share of a text's words the pack has: low when it is in another language. */
export const packShare = (t: Tally): number => (t.words - t.names ? (t.words - t.names - t.rare) / (t.words - t.names) : 0);

/* ---------- Fill the gap ---------- */

/** Wrong answers next to the right one. */
const WRONG = 2;

interface Spelling {
  text: string;
  ids: readonly string[];
}

/** Lines with one word missing. Only words you've started are left out, the ones you're still learning first. */
export function gapQuestions(
  media: readonly Pick<MediaItem, 'id' | 'lines'>[],
  forms: Forms,
  m: Matcher,
  cards: ReadonlyMap<string, CardRecord>,
  byId: ReadonlyMap<string, Item>,
  n = DRILL_RUN,
  random: () => number = Math.random,
): Question[] {
  const found: { q: Question; learning: boolean; from: string }[] = [];
  const spellings = new Map<string, Spelling[]>();
  for (const { id: from, lines } of media) {
    const seen = new Set<string>();
    const here = new Map<string, Spelling>();
    lines.forEach((l, line) => {
      const pieces = readText(l.text, forms, m, cards);
      const words = pieces.filter((p) => p.word);
      for (const w of words) if (w.word!.ids.length) here.set(m.key(w.text), { text: w.text.toLowerCase(), ids: w.word!.ids });
      const key = m.key(l.text);
      if (seen.has(key) || words.length < 3 || words.length > 16) return;
      seen.add(key);
      let at = 0;
      for (const p of pieces) {
        const start = at;
        at += p.text.length;
        const id = p.word?.ids.find((i) => cards.has(cardKey(i, 'read')));
        if (!id || p.text.length < 2) continue;
        // Said twice in the line, the other one would give it away.
        if (words.filter((w) => m.key(w.text) === m.key(p.text)).length > 1) continue;
        const ex = { text: l.text, en: l.en ?? '', src: 'media', focus: [start, at] as [number, number] };
        found.push({ q: { itemId: id, ex, answer: p.text.toLowerCase(), media: { id: from, line } }, learning: p.word!.state === 'learning', from });
      }
    });
    spellings.set(from, [...here.values()]);
  }
  const everywhere = [...spellings.values()].flat();
  const usedWords = new Set<string>();
  const usedLines = new Set<string>();
  const out: Question[] = [];
  const rarest = (q: Question) => byId.get(q.itemId)?.rank ?? 0;
  // Learning words first, then the less common ones: "o" and "que" make poor questions.
  const order = shuffle(found, random).sort((a, b) => Number(b.learning) - Number(a.learning) || Number(rarest(b.q) > 100) - Number(rarest(a.q) > 100));
  for (const { q, from } of order) {
    if (out.length >= n) break;
    const line = `${from}:${q.media!.line}`;
    if (usedWords.has(q.itemId) || usedLines.has(line)) continue;
    const mine = forms.find(m.key(q.answer));
    const pos = byId.get(q.itemId)?.pos;
    const other = (list: readonly Spelling[]) => list.filter((s) => !s.ids.some((i) => mine.includes(i)) && m.key(s.text) !== m.key(q.answer));
    const near = shuffle(other(spellings.get(from)!), random).sort((a, b) => Number(byId.get(b.ids[0])?.pos === pos) - Number(byId.get(a.ids[0])?.pos === pos));
    // Each wrong answer is another word, not another form of one that is there already.
    const wrong: string[] = [];
    const taken = new Set<string>();
    for (const s of [...near, ...shuffle(other(everywhere), random)]) {
      if (wrong.length >= WRONG) break;
      if (s.ids.some((i) => taken.has(i))) continue;
      for (const i of s.ids) taken.add(i);
      wrong.push(s.text);
    }
    if (wrong.length < WRONG) continue;
    usedWords.add(q.itemId);
    usedLines.add(line);
    out.push({ ...q, options: shuffle([q.answer, ...wrong], random) });
  }
  return shuffle(out, random);
}
