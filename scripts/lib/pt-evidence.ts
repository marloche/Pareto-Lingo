// What translated sentence pairs (Tatoeba) say about Portuguese words: which meaning a word usually has,
// which of two words a shared spelling usually is ("mora" = lives, not mulberry), and what is really a name.
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ptKey, splitClitics } from '../../src/lang/pt.ts';
import { englishBases, senseWords } from './en-match.ts';
import type { Lemma } from './pt-data.ts';

export interface Pair {
  sid: number;
  text: string;
  /** English translations, shortest first. */
  en: { id: number; text: string }[];
}

const RAW = 'data/raw/pt/';
async function* lines(file: string): AsyncGenerator<string> {
  for await (const line of createInterface({ input: createReadStream(RAW + file, 'utf8'), crlfDelay: Infinity })) yield line;
}

/** Portuguese sentences with their English translations; kept in one small file after the first run. */
export async function loadPairs(): Promise<Pair[]> {
  const saved = `${RAW}pairs.json`;
  if (existsSync(saved)) return JSON.parse(readFileSync(saved, 'utf8')) as Pair[];
  const links = new Map<number, number[]>();
  const wanted = new Set<number>();
  for await (const line of lines('por-eng_links.tsv')) {
    const [a, b] = line.split('\t').map(Number);
    if (a && b) { (links.get(a) ?? links.set(a, []).get(a)!).push(b); wanted.add(b); }
  }
  const eng = new Map<number, string>();
  for await (const line of lines('eng_sentences.tsv')) {
    const tab = line.indexOf('\t');
    const id = Number(line.slice(0, tab));
    if (wanted.has(id)) eng.set(id, line.slice(line.indexOf('\t', tab + 1) + 1).trim());
  }
  const out: Pair[] = [];
  for await (const line of lines('por_sentences.tsv')) {
    const tab = line.indexOf('\t');
    const sid = Number(line.slice(0, tab));
    const en = (links.get(sid) ?? []).filter((e) => eng.has(e)).map((id) => ({ id, text: eng.get(id)! })).sort((a, b) => a.text.length - b.text.length || a.id - b.id);
    if (en.length) out.push({ sid, text: line.slice(line.indexOf('\t', tab + 1) + 1).trim(), en });
  }
  writeFileSync(saved, JSON.stringify(out));
  return out;
}

export const WORD = /[\p{Script=Latin}]+(?:-[\p{Script=Latin}]+)*/gu;

/** Lookup keys in a sentence; a verb with a pronoun on it ("ajudá-lo") counts as the verb. */
function keysOf(text: string, known: (key: string) => boolean): string[] {
  return (text.match(WORD) ?? []).map((w) => {
    const key = ptKey(w);
    return known(key) ? key : (splitClitics(key)?.verb ?? key);
  });
}

export interface Evidence {
  /** Lookup key → for each word it can be, how many sentences it was that word in, judging by the translation. */
  votes: Map<string, Map<Lemma, number>>;
  /** Lookup key → share of its uses inside a sentence that have a capital letter: a name (Tom) rather than a word. */
  nameShare: (key: string) => number;
}

/** Sentences looked at per spelling: plenty for a share, and it keeps the common words from taking minutes. */
const ENOUGH = 400;

export function gather(lemmas: Lemma[], pairs: Pair[]): Evidence {
  const index = new Map<string, Lemma[]>();
  for (const l of lemmas) for (const key of l.forms.keys()) (index.get(key) ?? index.set(key, []).get(key)!).push(l);
  const known = (k: string) => index.has(k);

  const bases = pairs.map((p) => englishBases(p.en.slice(0, 3).map((e) => e.text).join(' . ')));
  const df = new Map<string, number>();
  for (const b of bases) for (const w of b) df.set(w, (df.get(w) ?? 0) + 1);
  const N = pairs.length;
  /** How telling a word in the translation is: "is" says nothing, "mulberry" says it all. */
  const idf = (words: string[]) => Math.max(...words.map((w) => Math.log(N / (df.get(w) ?? 0.5))));

  const senses = new Map<Lemma, { t: string; words: string[]; idf: number; rate: number; hits: number }[]>();
  // Hand-written meanings come after the dictionary's: they vote too, but only the dictionary's are put in order.
  const sensesOf = (l: Lemma) => senses.get(l) ?? senses.set(l, [...l.senses.map((s) => s.t), ...(l.gloss ?? [])].map((t) => {
    const words = senseWords(t);
    return { t, words, idf: words.length ? idf(words) : 0, rate: words.length ? Math.min(...words.map((w) => (df.get(w) ?? 0) / N)) : 1, hits: 0 };
  })).get(l)!;

  const seen = new Map<string, number>();
  const votes = new Map<string, Map<Lemma, number>>();
  const upper = new Map<string, number>();
  const inner = new Map<string, number>();
  const sentences = new Map<Lemma, number>();
  pairs.forEach((p, i) => {
    for (const m of p.text.matchAll(WORD)) {
      if (!m.index || !/[\p{Ll},;]\s*$/u.test(p.text.slice(0, m.index))) continue;
      const k = ptKey(m[0]);
      inner.set(k, (inner.get(k) ?? 0) + 1);
      if (/^\p{Lu}/u.test(m[0])) upper.set(k, (upper.get(k) ?? 0) + 1);
    }
    for (const key of new Set(keysOf(p.text, known))) {
      const cands = index.get(key);
      if (!cands) continue;
      const n = seen.get(key) ?? 0;
      if (n >= ENOUGH) continue;
      seen.set(key, n + 1);
      const best = cands.map((l) => {
        let top = 0;
        for (const s of sensesOf(l)) if (s.words.length && s.idf > top && s.words.every((w) => bases[i].has(w))) top = s.idf;
        return top;
      });
      const max = Math.max(...best);
      const winners = cands.filter((_, j) => best[j] === max);
      if (max > 1 && winners.length === 1) {
        const v = votes.get(key) ?? votes.set(key, new Map()).get(key)!;
        v.set(winners[0], (v.get(winners[0]) ?? 0) + 1);
      }
      // Meanings are counted only where it is clear which word this is.
      const l = cands.length === 1 ? cands[0] : winners.length === 1 && max > 1 ? winners[0] : undefined;
      if (!l) continue;
      sentences.set(l, (sentences.get(l) ?? 0) + 1);
      for (const s of sensesOf(l)) if (s.words.length && s.words.every((w) => bases[i].has(w))) s.hits++;
    }
  });

  // Order each word's meanings by how often translations use them, beyond what chance would give.
  for (const l of lemmas) {
    const n = sentences.get(l) ?? 0;
    if (n < 4) continue;
    const scored = sensesOf(l).slice(0, l.senses.length).map((s, i) => ({ i, x: s.hits - n * s.rate }));
    const top = Math.max(0, ...scored.map((s) => s.x));
    if (top < 2) continue;
    const used = scored.filter((s) => s.x >= Math.max(1.5, 0.1 * top)).sort((a, b) => b.x - a.x || a.i - b.i);
    l.senses = used.map((s) => ({ ...l.senses[s.i], used: s.x / n }));
  }
  return { votes, nameShare: (k) => ((inner.get(k) ?? 0) >= 4 ? (upper.get(k) ?? 0) / inner.get(k)! : 0) };
}
