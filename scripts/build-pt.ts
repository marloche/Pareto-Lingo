// Builds the Portuguese pack from the raw sources in data/raw/pt (run `npm run packs:fetch:pt` first):
//   public/packs/pt/pack.json   what is taught, in order
//   public/packs/pt/forms.json  every form of every word, for search, the reader and the verb drills
//   reports/pt-pack.md          for a human check: coverage curve, top words, grammar notes and examples
//
// Pipeline:
//   FrequencyWords spelling counts ─┐
//   Wiktionary words + all forms ───┤
//   hand-tagged text (UD) ──────────┼─► credit spellings to words ─► rank ─► pick up to 5,000 words
//   Tatoeba translations ───────────┤                                          │
//   hand table (pt-extras.ts) ──────┘                                          │
//   Tatoeba por + eng + links ─► per word: sentences with the fewest not-yet-learned words (i+1)
//   grammar, phrases ─► matching sentences ─► placed right after the words they need
//   sounds (pt-sounds.ts) ─► one after every few of the first words
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { FormsFile } from '../src/core/forms.ts';
import type { Example, Item, Pack } from '../src/core/types.ts';
import { ptKey } from '../src/lang/pt.ts';
import { englishBases, senseWords } from './lib/en-match.ts';
import { packForms, sharedSpellings } from './lib/forms-file.ts';
import { creditCounts, glossOf, loadCorpus, loadDictionary, loadTagged, refOf, slotForm, type Lemma } from './lib/pt-data.ts';
import { gather, loadPairs, type Pair } from './lib/pt-evidence.ts';
import { HAND, MADE_OF } from './lib/pt-extras.ts';
import { GRAMMAR_SPACING, PATTERNS } from './lib/pt-grammar.ts';
import { PHRASES, PHRASE_SPACING } from './lib/pt-phrases.ts';
import { SOUNDS } from './lib/pt-sounds.ts';
import { isPlainSentence, makeTokenizer, regionCost, similarity, type Tok } from './lib/pt-tokens.ts';

const RAW = 'data/raw/pt/';
const OUT = 'public/packs/pt/';
const MAX_WORDS = 5000;
const EXAMPLES_PER_WORD = 3;
const EXAMPLES_PER_PATTERN = 3;
const CANDIDATES = 14;
const UNKNOWN = 1_000_000;
/** The first words are learned within days of each other, so among them no word counts as "not learned yet". */
const FIRST_BLOCK = 120;
/** One sound card after every this many words. */
const SOUND_SPACING = 3;

const t0 = Date.now();
const log = (msg: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${msg}`);

if (!existsSync(`${RAW}fetched.json`)) {
  console.error('Raw sources missing. Run: npm run packs:fetch:pt');
  process.exit(1);
}
const fetched = JSON.parse(readFileSync(`${RAW}fetched.json`, 'utf8')) as Record<'fetchedAt' | 'kaikkiDate' | 'kaikkiSha256' | 'freqSha' | 'gsdSha' | 'porttinariSha', string>;

// 1. Words and their frequency ───────────────────────────────────────────────────────────────
const corpus = loadCorpus();
const tagged = loadTagged();
const [dict, pairs] = await Promise.all([loadDictionary(corpus, tagged, HAND), loadPairs()]);
const { unmatched, claim, splits, respelled } = creditCounts(dict.lemmas, corpus, tagged, dict.variants, gather(dict.lemmas, pairs), HAND.share);
const ranked = dict.lemmas.filter((l) => l.count > 0).sort((a, b) => b.count - a.count || a.row - b.row);
const rankOf = new Map<Lemma, number>(ranked.map((l, i) => [l, i + 1]));
log(`${dict.lemmas.length} dictionary words, ${ranked.length} seen in ${corpus.total.toLocaleString('en')} corpus tokens`);

// 2. Example sentences ─────────────────────────────────────────────────────────────────────────
/** A candidate example: `by` tells candidates apart, `from`/`to` are the tokens to highlight. */
interface Cand { score: number; pair: Pair; toks: Tok[]; by: string; from: Tok; to: Tok }
const keep = (list: Cand[], c: Cand, max = CANDIDATES) => {
  if (list.length === max && c.score >= list[list.length - 1].score) return;
  let i = list.length;
  while (i > 0 && list[i - 1].score > c.score) i--;
  list.splice(i, 0, c);
  if (list.length > max) list.pop();
};
/** What a word costs a learner when it appears in an example: its frequency rank, or a penalty. */
const STOCK_NAME_COST = 50; // Tom, Maria: Tatoeba's regulars, recognisable at once
const NAME_COST = 3000; // other names read fine but crowd out real words
const tokenCost = (t: Tok) => (t.stock ? STOCK_NAME_COST : t.name ? NAME_COST : t.abbr || !t.lemmas.length ? UNKNOWN : (rankOf.get(t.lemmas[0]) ?? UNKNOWN));

const tokenize = makeTokenizer(claim);
const maybeInPack = new Set(ranked.slice(0, MAX_WORDS + 2000));
const glosses = new Map<Lemma, string[]>();
const glossesOf = (l: Lemma) => glosses.get(l) ?? glosses.set(l, glossOf(l)).get(l)!;
/** Each meaning as the English words that show it is meant; small words (of, to) say nothing, so those words have none. */
const telling = new Map<Lemma, string[][]>();
const LITTLE = new Set('the a an of to in on at by for from with and or but if is are was be it its this that there he she they we you i me my your his her their our not no so as than do does did have has can will would'.split(' '));
const tellingOf = (l: Lemma) => telling.get(l) ?? telling.set(l, glossesOf(l).map(senseWords).filter((w) => w.some((x) => !LITTLE.has(x)))).get(l)!;
const rude = (l: Lemma) => /\((?:vulgar|slur|often offensive|offensive)\)/.test(glossesOf(l).join(' '));
const GRIM = /\b(?:rap(?:e|ed|ist)|suicide|(?:kill|hang)\w* (?:my|him|her|your|one|them)sel\w+|porn|nazis?|whores?|sluts?|hitler|fuck\w*)\b/i;

/** "Sou o que sou" is all words you know and still says nothing: a sentence should have something to picture. */
const LIGHT = new Set(['v:ser', 'v:estar', 'v:ter', 'v:ir', 'v:haver', 'v:poder', 'v:dever', 'v:fazer', 'v:saber', 'v:achar', 'v:dizer', 'v:querer', 'coisa', 'vez', 'parte', 'v:parecer', 'v:precisar']);
const dullness = (toks: Tok[]) => {
  const solid = toks.filter((t) => t.lemmas[0] && t.lemmas[0].pos !== 'other' && !LIGHT.has(refOf(t.lemmas[0]))).length;
  const names = toks.filter((t) => t.name).length;
  return (solid ? (solid > 1 ? 0 : 60) : 400) + 60 * names;
};

/**
 * The small words that head the list have twins: "o" and "nos" are also "him" and "us". An example should show
 * the use the card teaches, so there the next word has to be a noun,
 * and the English has to say it too ("a vida" can be plain "life").
 */
const BEFORE_NOUN: Record<string, { keys: readonly string[]; en: RegExp }> = {
  o: { keys: ['o', 'a', 'os', 'as'], en: /\bthe\b/i },
  um: { keys: ['um', 'uma', 'uns', 'umas'], en: /\ban?\b/i },
  no: { keys: ['nos'], en: /\b(?:in|on|at) the\b/i },
};
const isHead = (l: Lemma) => !!BEFORE_NOUN[l.word] && rankOf.get(l)! <= 20;
const otherUse = (l: Lemma, tok: Tok, next: Tok | undefined, en: string): boolean => {
  const use = BEFORE_NOUN[l.word];
  if (!isHead(l) || !use.keys.includes(tok.key)) return false;
  if (!use.en.test(en)) return true;
  const after = next?.joined ? next.lemmas[0] : undefined;
  return after?.pos !== 'noun';
};

const wordCands = new Map<Lemma, Cand[]>();
/** Grammar: the easiest sentence per case (Hit.by), so the examples can show the pattern three ways. */
const grammarBest = new Map<string, Map<string, Cand>>(PATTERNS.map((p) => [p.id, new Map()]));
const refRank = new Map(ranked.map((l, i) => [refOf(l), i + 1]));
/** About where in the word list each pattern is taught: words before that point are free to use in its examples. */
const grammarAt = new Map(PATTERNS.map((p, k) => [p.id, Math.max(FIRST_BLOCK, GRAMMAR_SPACING * k, ...p.needs.map((ref) => refRank.get(ref) ?? 0))]));
interface Phrase { text: string; gloss: string[]; keys: string[]; uses: number; cands: Cand[]; means: (en: string, bases: Set<string>) => boolean }
const phrases: Phrase[] = PHRASES.map(([text, gloss]) => {
  const senses = gloss.toLowerCase().replace(/\([^)]*\)/g, '').split(';').map((g) => g.replace(/[?!]/g, '').trim());
  const solid = senses.map((g) => senseWords(g).filter((w) => w.length > 1 && !LITTLE.has(w))).filter((w) => w.length);
  // "as for", "why not": nothing but small words, so the translation must have them side by side.
  const literal = new RegExp(`\\b(?:${senses.join('|')})\\b`, 'i');
  return { text, gloss: gloss.split('; '), keys: text.split(' '), uses: 0, cands: [], means: (en, bases) => literal.test(en) || solid.some((w) => w.every((x) => bases.has(x))) };
});
/** Things people say on their own; followed by more words they are usually something else ("me sinto muito melhor"). */
const ALONE = new Set(['sinto muito', 'de nada', 'tudo bem', 'meu deus', 'muito prazer', 'pois é', 'o que foi', 'e aí', 'tanto faz', 'acho que sim', 'com licença', 'bom dia', 'boa noite', 'boa tarde', 'vamos lá']);
/** Phrases whose words also meet by chance: "tão cansado que nem consigo" (that I can't even) isn't que nem. */
const MUST: Record<string, RegExp> = { 'que nem': /que nem um / };
const phraseByFirst = new Map<string, Phrase[]>();
for (const p of phrases) (phraseByFirst.get(p.keys[0]) ?? phraseByFirst.set(p.keys[0], []).get(p.keys[0])!).push(p);

/** Sentences not worth learning from (Tatoeba ids). */
const SKIP = new Set([13399729, 6917239]);
let scanned = 0;
for (const pair of pairs) {
  const { text } = pair;
  if (SKIP.has(pair.sid) || !isPlainSentence(text)) continue;
  const toks = tokenize(text);
  const n = toks.length;
  if (n < 2 || n > 11) continue;
  let region = regionCost(text, toks);
  if (region === Infinity) continue;
  // An accent left out ("juizo") is a typo to learn from.
  if (toks.some((t) => respelled.has(t.key))) region += 200_000;
  scanned++;
  const ranks = toks.map(tokenCost);
  const maxAll = Math.max(...ranks);
  const dull = dullness(toks);
  const lengthCost = 15 * Math.abs(n - 5) + dull;
  const bases = englishBases(pair.en.slice(0, 3).map((e) => e.text).join(' . '));
  const grim = pair.en.some((e) => GRIM.test(e.text)) || toks.some((t) => t.lemmas[0] && rude(t.lemmas[0]));

  // For each word in the sentence: how many *other* words would still be new when it is taught?
  const seen = new Set<Lemma>();
  toks.forEach((tok, at) => {
    const target = tok.lemmas[0];
    if (!target || seen.has(target) || !maybeInPack.has(target)) return;
    seen.add(target);
    const r = Math.max(FIRST_BLOCK, rankOf.get(target)!);
    let newer = 0;
    let maxOther = FIRST_BLOCK;
    toks.forEach((x, j) => {
      if (x.lemmas[0] === target) return;
      if (ranks[j] > r) newer++;
      if (ranks[j] > maxOther) maxOther = ranks[j];
    });
    // The translation should use one of the meanings on the card; if not, it is an idiom or another sense.
    const wanted = isHead(target) ? [] : tellingOf(target);
    const off = wanted.length && !wanted.some((w) => w.every((x) => bases.has(x))) ? 130_000 : 0;
    // These few are the first cards anyone sees, so their sentences are kept short as well.
    const ambiguous = (tok.lemmas.length > 1 ? 300 : 0) + (otherUse(target, tok, toks[at + 1], pair.en[0].text) ? 400_000 : 0) + (isHead(target) && n > 4 ? 60_000 : 0);
    const score = newer * 100_000 + Math.min(maxOther, 99_999) + lengthCost + ambiguous + region + off + (grim && !rude(target) ? 300_000 : 0);
    keep(wordCands.get(target) ?? wordCands.set(target, []).get(target)!, { score, pair, toks, by: tok.key, from: tok, to: tok });
  });
  const rest = lengthCost + region + (grim ? 300_000 : 0);
  for (const p of PATTERNS) {
    const hit = p.find(toks, text);
    if (!hit) continue;
    const best = grammarBest.get(p.id)!;
    const score = Math.min(Math.max(maxAll, grammarAt.get(p.id)!), 99_999) + rest;
    if (!best.has(hit.by) || score < best.get(hit.by)!.score) best.set(hit.by, { score, pair, toks, ...hit });
  }
  toks.forEach((tok, i) => {
    for (const p of phraseByFirst.get(ptKey(tok.text)) ?? []) {
      if (!p.keys.every((k, d) => toks[i + d] && ptKey(toks[i + d].text) === k && (d === 0 || toks[i + d].joined))) continue;
      if (MUST[p.text] && !MUST[p.text].test(text)) continue;
      p.uses++;
      const off = p.means(pair.en.map((e) => e.text).join(' . '), bases) ? 0 : 130_000;
      const more = ALONE.has(p.text) && toks[i + p.keys.length]?.joined ? 100_000 : 0;
      keep(p.cands, { score: Math.min(Math.max(maxAll, 300), 99_999) + rest + off + more, pair, toks, by: String(pair.sid), from: tok, to: toks[i + p.keys.length - 1] });
    }
  });
}
log(`${scanned} usable sentences scanned`);

/** The example with its focus in bold, for the report. */
const bold = (e: Example) => (e.focus ? `${e.text.slice(0, e.focus[0])}**${e.text.slice(...e.focus)}**${e.text.slice(e.focus[1])}` : e.text);
/** Tatoeba sentences sometimes lack their final full stop or start lowercase; that is all that is tidied. */
const tidy = (s: string) => s.replace(/\s+([.,!?…])/g, '$1');

/**
 * Takes the best candidates in order, skipping near-duplicates. `distinct` examples must differ in `by`;
 * otherwise a new form of the word is preferred when it costs no extra new word.
 */
function pickExamples(cands: Cand[] | undefined, max: number, distinct: boolean, meanings: string[][] = []): Example[] {
  const out: Example[] = [];
  const chosen: Cand[] = [];
  const left = [...(cands ?? [])];
  while (left.length && out.length < max) {
    const best = left[0];
    const fresh = chosen.length ? left.find((c) => !chosen.some((x) => x.by === c.by) && c.score < best.score + 60_000) : undefined;
    const c = fresh ?? best;
    left.splice(left.indexOf(c), 1);
    if (distinct && chosen.some((x) => x.by === c.by)) continue;
    if (chosen.some((x) => similarity(x.toks, c.toks) >= 0.5)) continue;
    const fits = c.pair.en.find((e) => { const b = englishBases(e.text); return meanings.some((w) => w.every((x) => b.has(x))); });
    const en = fits ?? c.pair.en[0];
    if (out.some((x) => x.en === en.text)) continue;
    const text = tidy(c.pair.text);
    const from = text === c.pair.text ? c.from.start : text.indexOf(c.from.text);
    const end = text === c.pair.text ? c.to.start + c.to.length : from + c.from.length;
    chosen.push(c);
    out.push({ text, en: en.text, src: `tatoeba:${c.pair.sid}/${en.id}`, focus: [from, end] });
  }
  return out;
}

// 3. Items in teaching order ────────────────────────────────────────────────────────────────────
const words: { lemma: Lemma; examples: Example[] }[] = [];
const noExample: Lemma[] = [];
for (const lemma of ranked) {
  if (words.length === MAX_WORDS) break;
  const examples = pickExamples(wordCands.get(lemma), EXAMPLES_PER_WORD, false, isHead(lemma) ? [] : tellingOf(lemma));
  if (!examples.length) { noExample.push(lemma); continue; }
  words.push({ lemma, examples });
}
log(`${words.length} words with examples; ${noExample.length} skipped`);

/** The regular plural of a noun or adjective, to show only plurals that aren't. */
const regularPlural = (w: string) => (/[aeiouáéíóúâêôã]$/.test(w) ? `${w}s` : /[rz]$/.test(w) ? `${w}es` : /m$/.test(w) ? `${w.slice(0, -1)}ns` : /[aou]l$/.test(w) ? `${w.slice(0, -1)}is` : '');
const ARTICLE: Record<Lemma['gender'], string> = { '': '', m: 'o', f: 'a', mf: 'o / a' };
/** What a card's small print says: the irregular forms to learn with the word, or what a contraction is made of. */
function infoOf(l: Lemma): string {
  if (MADE_OF[l.word]) return MADE_OF[l.word];
  if (l.pos === 'verb') {
    // Things happen, exist and seem; "I happen" is no use to anyone.
    if (['haver', 'acontecer', 'ocorrer', 'chover', 'doer'].includes(l.word)) return '';
    const stem = l.word.slice(0, -2);
    const usual = l.word.endsWith('ar') ? ['o', 'a', 'ei', 'ou'] : l.word.endsWith('er') ? ['o', 'e', 'i', 'eu'] : ['o', 'e', 'i', 'iu'];
    const odd = ['pres_1s', 'pres_3s', 'pret_1s', 'pret_3s'].map((s, i) => {
      const f = slotForm(l, s);
      return f && f !== stem + usual[i] ? `${i % 2 ? 'ele' : 'eu'} ${f}` : '';
    });
    const now = odd.slice(0, 2).filter(Boolean).join(', ');
    const past = odd.slice(2).filter(Boolean).join(', ');
    return [now, past && `past: ${past}`].filter(Boolean).join(' · ');
  }
  if (l.show) return '';
  if (l.pos === 'noun') {
    const plural = slotForm(l, 'pl') ?? slotForm(l, 'mp');
    return plural && plural !== regularPlural(l.word) && plural !== `${l.word}s` && plural !== l.word ? `plural: ${plural}` : '';
  }
  if (l.pos === 'adj') {
    const f = slotForm(l, 'fs');
    return f && f !== l.word && f !== l.word.replace(/o$/, 'a') ? `feminine: ${f}` : '';
  }
  return '';
}
/** Part of speech as the card names it; a merged word goes by its commonest use. */
const POS: Record<string, string> = { noun: 'noun', verb: 'verb', adj: 'adj', adv: 'adv', pron: 'pron', det: 'pron', article: 'article', prep: 'prep', conj: 'conj', contraction: 'contraction', num: 'num', intj: 'intj', particle: 'adv' };
const NAMED: Record<string, string> = { a: 'prep', se: 'conj', quanto: 'pron', muito: 'adv', pouco: 'adv', feito: 'adj' };
const posOf = (l: Lemma) => NAMED[l.word] ?? (l.pos !== 'other' ? l.pos : MADE_OF[l.word] ? 'contraction' : (POS[[...l.kinds][0]] ?? 'other'));

/** Nouns listed in the plural, which go with os / as. */
const PLURAL_ONLY = new Set(['óculos', 'férias', 'parabéns', 'pais', 'costas', 'calças', 'miolos', 'céus']);
/** Words with a recording (see fetch-pt-audio.ts), if they have been fetched. */
const AUDIO = 'scripts/lib/pt-word-audio.json';
const recordings = new Map(existsSync(AUDIO) ? (JSON.parse(readFileSync(AUDIO, 'utf8')) as { word: string; path: string }[]).map((r) => [r.word, r.path]) : []);

const wordItem = ({ lemma: l, examples }: { lemma: Lemma; examples: Example[] }): Item => {
  const info = infoOf(l);
  const one = l.pos === 'noun' && l.word !== 'deus' && l.word !== 'jesus' ? ARTICLE[l.gender] : '';
  const article = PLURAL_ONLY.has(l.word) || !slotForm(l, 'sg') ? one.replace(/[oa]/g, '$&s') : one;
  const audio = recordings.get(l.word);
  return {
    id: l.id,
    kind: 'word',
    order: 0,
    text: l.show ?? l.word,
    ...(article ? { article } : {}),
    ...(l.ipa ? { ipa: l.ipa } : {}),
    pos: posOf(l),
    ...(info ? { info } : {}),
    gloss: glossesOf(l),
    rank: rankOf.get(l)!,
    share: Number((l.count / corpus.total).toPrecision(4)),
    examples,
    ...(audio ? { audio } : {}),
  };
};

const place = new Map(words.map((w, i) => [refOf(w.lemma), i]));
const placeOf = (ref: string): number => {
  const i = place.get(ref);
  if (i === undefined) throw new Error(`a grammar pattern needs "${ref}", which isn't in the pack`);
  return i;
};
const after = new Map<number, Item[]>();
const put = (at: number, item: Item) => (after.get(at) ?? after.set(at, []).get(at)!).push(item);

// Sounds: one after every few words. The example words are the most frequent pack words that show the sound,
// a concrete noun or a verb where there is one.
SOUNDS.forEach((s, k) => {
  const used = new Set<Lemma>();
  const examples: Example[] = [];
  const show = (text: string, en: string, spot: RegExp) => {
    const m = new RegExp(spot.source, `${spot.flags}d`).exec(text) as (RegExpExecArray & { indices: [number, number][] }) | null;
    if (!m) throw new Error(`"${text}" doesn't show the sound "${s.id}"`);
    examples.push({ text, en, src: 'pack', focus: m.indices[1] ?? m.indices[0] });
  };
  const take = (spot: RegExp) => {
    const fits = words.filter((w) => !used.has(w.lemma) && !rude(w.lemma) && spot.test(w.lemma.show ?? w.lemma.word));
    const pick = fits.slice(0, 400).find((w) => w.lemma.pos === 'noun') ?? fits.find((w) => w.lemma.pos === 'verb') ?? fits[0];
    if (!pick) return;
    used.add(pick.lemma);
    show(pick.lemma.show ?? pick.lemma.word, glossesOf(pick.lemma)[0] ?? '', spot);
  };
  for (const [word, en] of s.examples ?? []) {
    if (!claim(word)?.length) throw new Error(`sound "${s.id}": "${word}" isn't a known word`);
    show(word, en, s.spot);
  }
  if (!s.examples) for (const spot of s.spots ?? [s.spot, s.spot, s.spot]) take(spot);
  if (!examples.length) throw new Error(`no pack word shows the sound "${s.id}"`);
  put(k * SOUND_SPACING, { id: `pt:l:${s.id}`, kind: 'letter', order: 0, text: s.text, title: s.text, note: s.hint, gloss: [], examples });
});

const grammarReport: string[] = [];
PATTERNS.forEach((p, k) => {
  const at = Math.min(words.length - 1, Math.max(GRAMMAR_SPACING * k, ...p.needs.map(placeOf)));
  const cands = [...grammarBest.get(p.id)!.values()].sort((a, b) => a.score - b.score).slice(0, 60);
  const examples = pickExamples(cands, EXAMPLES_PER_PATTERN, true);
  if (!examples.length) throw new Error(`grammar pattern "${p.id}" matched no usable sentence`);
  put(at, { id: `pt:g:${p.id}`, kind: 'grammar', order: 0, text: p.title, title: p.title, note: p.note, gloss: [], examples });
  grammarReport.push(`### ${p.title}\nAfter word #${at + 1} (${words[at].lemma.word}). Found in ${grammarBest.get(p.id)!.size} different cases.\n\n${p.note}\n\n${examples.map((e) => `- ${bold(e)} — *${e.en}*`).join('\n')}\n`);
});

const inDictionary = new Set(dict.phrases.map((p) => ptKey(p.text)));
const phraseReport: string[] = [];
const phraseProblems: string[] = [];
phrases.sort((a, b) => b.uses - a.uses).forEach((p, k) => {
  if (!inDictionary.has(p.text)) phraseProblems.push(`${p.text}: not in the dictionary data`);
  const examples = pickExamples(p.cands, 2, false, p.gloss.map(senseWords));
  if (!examples.length) { phraseProblems.push(`${p.text}: no usable sentence`); return; }
  const parts = p.keys.map((key) => claim(key)?.[0]).flatMap((l) => (l && place.has(refOf(l)) ? [place.get(refOf(l))!] : []));
  const at = Math.min(words.length - 1, Math.max(PHRASE_SPACING * k, ...parts));
  put(at, { id: `pt:p:${p.text.replace(/\s+/g, '-')}`, kind: 'word', order: 0, text: p.text, pos: 'phrase', gloss: p.gloss, examples });
  phraseReport.push(`| ${p.text} | ${p.gloss.join('; ')} | ${p.uses} | #${at + 1} | ${bold(examples[0])} |`);
});

const items: Item[] = [];
words.forEach((w, i) => {
  items.push(wordItem(w), ...(after.get(i) ?? []));
});
items.forEach((it, i) => { it.order = i + 1; });
const ids = new Set(items.map((i) => i.id));
if (ids.size !== items.length) throw new Error('two items share an id');

// 4. Every form of every pack word ─────────────────────────────────────────────────────────────
const PERSONS = ['1s', '2s', '3s', '1p', '3p'];
const SLOTS = ['inf', 'ger', 'part_ms', 'part_fs', 'part_mp', 'part_fp', ...['pres', 'pret', 'impf', 'fut', 'cond', 'subj', 'subjimpf', 'subjfut', 'plup', 'pinf', 'imp'].flatMap((t) => PERSONS.map((p) => `${t}_${p}`))];
const tables: FormsFile['tables'] = {};
const others: FormsFile['words'] = {};
for (const { lemma: l } of words) {
  const forms = [...l.forms].filter(([, s]) => !s.has('counted'));
  if (l.pos === 'verb') {
    const list = SLOTS.map((s) => forms.find(([, set]) => set.has(s))?.[0] ?? '');
    tables[l.id] = packForms(list).replace(/\|+$/, '');
    const missed = forms.filter(([k]) => !list.includes(k)).map(([k]) => k);
    if (missed.length) others[l.id] = packForms(missed);
  } else if (forms.length > 1 || forms[0][0] !== l.word) others[l.id] = packForms(forms.map(([k]) => k));
}
const byForm = new Map<string, Lemma[]>();
for (const { lemma: l } of words) for (const [k, s] of l.forms) if (!s.has('counted')) (byForm.get(k) ?? byForm.set(k, []).get(k)!).push(l);
const shared = sharedSpellings(byForm, (key, l) => splits.get(key)?.get(l) ?? 0, (l) => rankOf.get(l)!);
const forms: FormsFile = { schema: 1, lang: 'pt', tableOf: 'verb', slots: SLOTS, tables, words: others, shared };

// The build date in local time (UTC would stamp tomorrow's date on an evening build in the Americas).
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const pack: Pack = {
  schema: 1,
  lang: 'pt',
  name: 'Portuguese',
  nativeName: 'Português',
  version: today,
  tts: 'pt-BR',
  matcher: 'pt',
  letters: 'Sounds',
  license: 'CC BY-SA 4.0',
  corpus: { name: 'OpenSubtitles 2018, Brazilian Portuguese (via FrequencyWords)', tokens: corpus.total },
  sources: [
    { name: 'FrequencyWords (OpenSubtitles 2018)', url: 'https://github.com/hermitdave/FrequencyWords', license: 'CC BY-SA 4.0', usedFor: 'word frequencies', version: fetched.freqSha.slice(0, 7) },
    { name: 'Wiktionary (English edition), extracted by Kaikki.org', url: 'https://kaikki.org/dictionary/Portuguese/', license: 'CC BY-SA 4.0', usedFor: 'words, forms, gender, pronunciation, English meanings (shortened)', version: fetched.kaikkiDate },
    { name: 'Tatoeba', url: 'https://tatoeba.org', license: 'CC BY 2.0 FR', usedFor: 'example sentences and translations; which meanings people use', version: fetched.fetchedAt },
    { name: 'Universal Dependencies: Portuguese-GSD', url: 'https://github.com/UniversalDependencies/UD_Portuguese-GSD', license: 'CC BY-SA 4.0', usedFor: 'which word a shared spelling usually is (counts only)', version: fetched.gsdSha.slice(0, 7) },
    { name: 'Universal Dependencies: Portuguese-Porttinari', url: 'https://github.com/UniversalDependencies/UD_Portuguese-Porttinari', license: 'CC BY 4.0', usedFor: 'which word a shared spelling usually is (counts only)', version: fetched.porttinariSha.slice(0, 7) },
    { name: 'Wikimedia Commons, word recordings by Brazilian speakers', url: 'https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation-por', license: 'CC0, CC BY or CC BY-SA 4.0, listed per file in audio/pt/credits.txt', usedFor: `the sound of ${items.filter((i) => i.audio).length} of the most common words (trimmed, loudness evened out)` },
    { name: 'Storybooks Brasil (Global Storybooks, African Storybook)', url: 'https://global-asp.github.io/storybooks-brasil/', license: 'CC BY 3.0 or 4.0, shown on each story', usedFor: 'the 29 stories: text, translation, pictures and narration' },
    { name: 'Pareto-Lingo hand tables', url: 'https://github.com/marloche/Pareto-Lingo/tree/main/scripts/lib', license: 'CC BY-SA 4.0', usedFor: 'AI-written: short meanings of the commonest words and phrases, sound hints, grammar notes; data fixes (scripts/lib in the app’s source code)' },
  ],
  items,
};

mkdirSync(OUT, { recursive: true });
const json = JSON.stringify(pack);
const formsJson = JSON.stringify(forms);
writeFileSync(`${OUT}pack.json`, json);
writeFileSync(`${OUT}forms.json`, formsJson);
log(`wrote ${OUT}pack.json: ${items.length} items (${SOUNDS.length} sounds, ${words.length} words, ${phraseReport.length} phrases, ${PATTERNS.length} grammar), ${(json.length / 1e6).toFixed(2)} MB`);
log(`wrote ${OUT}forms.json: ${Object.keys(tables).length} verb tables, ${byForm.size} spellings, ${Object.keys(shared).length} shared; ${(formsJson.length / 1e6).toFixed(2)} MB`);

// 5. Report for a human check ───────────────────────────────────────────────────────────────────
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const curve: string[] = [];
let cum = 0;
const marks = new Set([100, 250, 500, 1000, 2000, 3000, 4000, 5000]);
words.forEach((w, i) => {
  cum += w.lemma.count;
  if (marks.has(i + 1)) curve.push(`| ${i + 1} | ${pct(cum / corpus.total)} |`);
});
const unmatchedTotal = [...unmatched.values()].reduce((a, b) => a + b, 0);
const topUnmatched = [...unmatched].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, c]) => `${k} (${Math.round(c).toLocaleString('en')})`).join(', ');
const noExampleTop = noExample.filter((l) => rankOf.get(l)! <= 3000);
const top = words.slice(0, 150).map((w) => {
  const it = wordItem(w);
  return `| ${it.rank} | ${it.article ? `${it.article} ` : ''}${it.text} | ${it.gloss.join('; ')} | ${it.info ?? ''} | ${(100 * it.share!).toFixed(2)}% | ${bold(w.examples[0])} — *${w.examples[0].en}* |`;
});
const report = `# Portuguese pack report

Built ${today} in ${((Date.now() - t0) / 1000).toFixed(0)} s. Sources: FrequencyWords \`${fetched.freqSha.slice(0, 7)}\`, Wiktionary extract of ${fetched.kaikkiDate}, Tatoeba export of ${fetched.fetchedAt}, UD GSD \`${fetched.gsdSha.slice(0, 7)}\`, UD Porttinari \`${fetched.porttinariSha.slice(0, 7)}\`.

- **Items:** ${items.length}: ${SOUNDS.length} sounds, ${words.length} words, ${phraseReport.length} phrases, ${PATTERNS.length} grammar patterns
- **Corpus:** ${corpus.total.toLocaleString('en')} word tokens from Brazilian film and TV subtitles
- **Spellings matched to a dictionary word:** ${pct(1 - unmatchedTotal / corpus.total)} (the rest are mostly names)
- **Words skipped for having no usable example sentence:** ${noExample.length} (${noExampleTop.length} of them in the top 3,000: ${noExampleTop.map((l) => l.word).join(', ') || 'none'})
- **Pack size:** ${(json.length / 1e6).toFixed(2)} MB, forms ${(formsJson.length / 1e6).toFixed(2)} MB
- **Meanings written by hand (AI-written, please review):** ${words.filter((w) => w.lemma.gloss).length} words, all ${phraseReport.length} phrases

## Coverage curve
Share of all word tokens in the corpus that the first N pack words account for (all their forms merged).

| Words learned | Coverage |
|---|---|
${curve.join('\n')}

## Top 150 words
| Rank | Word | Meaning | Info | Share | Example |
|---|---|---|---|---|---|
${top.join('\n')}

## Sounds (AI-written hints: please review)
${SOUNDS.map((s) => { const it = items.find((i) => i.id === `pt:l:${s.id}`)!; return `- **${s.text}** ${s.hint} (${it.examples.map((e) => `${bold(e)} “${e.en}”`).join(', ')})`; }).join('\n')}

## Grammar patterns (AI-written notes: please review)
${grammarReport.join('\n')}
## Phrases (AI-written meanings: please review)
${phraseProblems.length ? `Problems: ${phraseProblems.join('; ')}\n\n` : ''}| Phrase | Meaning | Sentences | After word | Example |
|---|---|---|---|---|
${phraseReport.join('\n')}

## Most common unmatched spellings
${topUnmatched}
`;
mkdirSync('reports', { recursive: true });
writeFileSync('reports/pt-pack.md', report);
log('wrote reports/pt-pack.md');
if (phraseProblems.length) console.warn(`phrases to fix: ${phraseProblems.join('; ')}`);
