// Loads the Portuguese dictionary data (English Wiktionary, extracted by Kaikki), the subtitle word counts
// and two hand-tagged treebanks, and credits every corpus spelling to dictionary words ("lemmas"), so
// frequency is counted per word, not per spelling.
import { createReadStream, createWriteStream, existsSync, readFileSync, renameSync } from 'node:fs';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { ptKey, ptPlain } from '../../src/lang/pt.ts';
import type { Evidence } from './pt-evidence.ts';

export type Pos = 'noun' | 'verb' | 'adj' | 'other';

export interface Lemma {
  id: string;
  pos: Pos;
  /** Finer Wiktionary parts of speech: adv, prep, conj, pron, det, article, contraction, num, intj… */
  kinds: Set<string>;
  word: string;
  /** Position in the dictionary file; breaks ties. */
  row: number;
  /** Every short English meaning the dictionary has, best first; `used` is how often translations use it. */
  senses: { t: string; cost: number; used?: number }[];
  /** Meanings written by hand, instead of the dictionary's. */
  gloss?: string[];
  /** Nouns: m, f, or mf (one form for both). */
  gender: '' | 'm' | 'f' | 'mf';
  /** Brazilian pronunciation in IPA, without slashes. */
  ipa?: string;
  /** Lookup key → grammatical slots (pres_3s, pl, fs…) this word fills with that spelling. */
  forms: Map<string, Set<string>>;
  /** Corpus tokens credited to this word. */
  count: number;
  /** Hand table: example sentences must contain one of these lookup keys. */
  examplesWith?: Set<string>;
  /** Display form when it differs from the dictionary form (Deus for deus). */
  show?: string;
  hand?: boolean;
}

interface KkSense { glosses?: string[]; tags?: string[]; form_of?: { word: string }[]; alt_of?: { word: string }[]; topics?: string[] }
interface KkForm { form: string; tags?: string[] }
interface KkSound { ipa?: string; tags?: string[]; audio?: string; mp3_url?: string }
interface KkEntry { word: string; pos: string; senses?: KkSense[]; forms?: KkForm[]; sounds?: KkSound[]; head_templates?: { expansion?: string }[] }

/** A recording on Wikimedia Commons, as Wiktionary lists it. */
export interface Clip { file: string; tags: string[] }

/** Hand-made corrections (see pt-extras.ts). Words are written "v:falar" for verbs and "casa" for everything else. */
export interface Hand {
  /** Dictionary entries, as "pos:word", that would take a common word's count: rare or dated homographs. */
  drop: readonly string[];
  /** Meanings that replace the dictionary's, "; " between them. */
  gloss: Readonly<Record<string, string>>;
  /** Who gets a shared spelling: "v:ser 70, v:ir 30"; "name" is nobody. */
  share: Readonly<Record<string, string>>;
  /** Spellings taken away from a word, spaces between, or a /pattern/. */
  without: Readonly<Record<string, string>>;
  /** Spellings added to a word, "spelling:slot" with spaces between. */
  forms: Readonly<Record<string, string>>;
  gender: Readonly<Record<string, Lemma['gender']>>;
  /** Shown in another form: Deus, Natal, grávida. */
  show: Readonly<Record<string, string>>;
  /** Example sentences must contain one of these spellings. */
  examplesWith: Readonly<Record<string, string>>;
  extra: readonly ExtraWord[];
}
export const NO_HAND: Hand = { drop: [], gloss: {}, share: {}, without: {}, forms: {}, gender: {}, show: {}, examplesWith: {}, extra: [] };
/** How the hand table writes a word. */
export const refOf = (l: Lemma): string => (l.pos === 'verb' ? `v:${l.word}` : l.word);

export interface ExtraWord {
  word: string;
  pos: Pos;
  kind?: string;
  gloss: string;
  gender?: Lemma['gender'];
  forms?: string;
}

const RAW = 'data/raw/pt/';
export const PT_WORD = /^[\p{Script=Latin}]+(?:-[\p{Script=Latin}]+)*$/u;

const OPEN: Record<string, Pos> = { noun: 'noun', verb: 'verb', adj: 'adj' };
/** Function words and adverbs share one entry per spelling: a learner meets "que" or "mais" as one word. */
const CLOSED = new Set(['adv', 'pron', 'det', 'article', 'prep', 'conj', 'contraction', 'num', 'intj', 'particle']);

/** Tags that make a sense useless to a beginner in Brazil. */
const SKIP_TAGS = new Set([
  'obsolete', 'archaic', 'historical', 'rare', 'uncommon', 'misspelling', 'Internet', 'dialectal', 'nonce-word', 'nonstandard',
  'Azores', 'Madeira', 'Angola', 'Mozambique', 'India', 'Guinea-Bissau', 'Cape-Verde', 'Macau', 'East-Timor', 'São-Tomé-and-Príncipe', 'Galicia',
  'Northeast-Brazil', 'South-Brazil', 'North-Brazil', 'Caipira', 'Bahia', 'Minas-Gerais', 'Paraná', 'Trás-os-Montes', 'Alentejo', 'Algarve', 'no-gloss', 'empty-gloss',
]);
/** Senses a learner needs later than the plain one. */
const LATER_TAGS = new Set(['vulgar', 'slang', 'derogatory', 'offensive', 'figuratively', 'dated', 'broadly', 'euphemistic', 'humorous', 'poetic', 'literary', 'idiomatic', 'relational', 'Portugal', 'ellipsis', 'metonymically', 'childish', 'regional']);
/** "alternative spelling of X", "clipping of X": the entry is a way of writing X, not a word of its own. */
const VARIANT = /^(?:[\p{L}-]+[\s,/-]+){0,7}(?:spelling|form|misspelling|clipping|abbreviation|initialism|acronym|contraction|ellipsis|respelling)(?:\s*\([^)]*\))? of ["“]?([\p{L}-]+)(?=$|["”]|\s*[:;,.(])/iu;
const BR_STUB = /^(?:Brazilian Portuguese|Brazil).{0,40}(?:spelling|form) of ["“]?([\p{L}-]+)(?=$|["”]|\s*[:;,.(])/iu;
/** The dictionary marks most variants with a tag; spellings from before the reforms often only say so. */
const isVariant = (s: KkSense, g: string): RegExpExecArray | null => ((s.tags ?? []).includes('alt-of') || /^(?:pre-reform|superseded|obsolete|European)/i.test(g) ? VARIANT.exec(g) : null);
/** Entries for the letters themselves: "name of the Latin script letter O/o". */
const LETTER_NAME = /\bname of the (?:\w+[- ])?(?:script )?letter\b|letter of the (?:Portuguese|Latin|Greek|Hebrew|Arabic) alphabet/i;
const SYNONYM = /^synonym of ["“]?([\p{L}-]+)/iu;
const SKIP_FORM_TAGS = ['alternative', 'obsolete', 'archaic', 'dated', 'misspelling', 'Internet', 'table-tags', 'inflection-template', 'class', 'romanization', 'comparative', 'superlative', 'augmentative', 'negative', 'canonical', 'rare', 'proscribed', 'pronunciation-spelling'];

/** Verb slot from Wiktionary's tags: ["indicative","preterite","singular","third-person"] → "pret_3s". */
function verbSlot(tags: Set<string>): string | undefined {
  if (tags.has('gerund')) return 'ger';
  if (tags.has('participle')) return `part_${tags.has('feminine') ? 'f' : 'm'}${tags.has('plural') ? 'p' : 's'}`;
  const person = tags.has('first-person') ? '1' : tags.has('second-person') ? '2' : tags.has('third-person') ? '3' : '';
  const who = person + (tags.has('plural') ? 'p' : 's');
  if (tags.has('infinitive')) return who === '2p' ? undefined : person ? `pinf_${who}` : 'inf';
  // Brazil doesn't use vós, and its forms would take other words' counts (papai, sede, vede).
  if (!person || who === '2p') return undefined;
  if (tags.has('imperative')) return `imp_${who}`;
  if (tags.has('conditional')) return `cond_${who}`;
  if (tags.has('subjunctive')) return `${tags.has('imperfect') ? 'subjimpf' : tags.has('future') ? 'subjfut' : 'subj'}_${who}`;
  if (tags.has('pluperfect')) return `plup_${who}`;
  if (tags.has('imperfect')) return `impf_${who}`;
  if (tags.has('preterite')) return `pret_${who}`;
  if (tags.has('future')) return `fut_${who}`;
  if (tags.has('present')) return `pres_${who}`;
  return undefined;
}

/** Noun, adjective and function-word slot: ms, fs, mp, fp, pl, dim. */
function nameSlot(tags: Set<string>): string {
  if (tags.has('diminutive')) return 'dim';
  const f = tags.has('feminine');
  const p = tags.has('plural');
  if (f) return p ? 'fp' : 'fs';
  if (tags.has('masculine')) return p ? 'mp' : 'ms';
  return p ? 'pl' : 'other';
}

export function addForm(l: Lemma, spelling: string, slot: string): void {
  const key = ptKey(spelling);
  if (!PT_WORD.test(key)) return;
  (l.forms.get(key) ?? l.forms.set(key, new Set()).get(key)!).add(slot);
}

/** Splits at a separator, but not inside brackets. */
function splitOutside(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === sep && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

/** "first-person plural nominative personal pronoun: we", "female equivalent of garoto: girl" → the part that means something. */
const EXPLAINED = /^[^:]*\b(?:pronoun|determiner|form|forms|equivalent|degree|contraction|spelling|adverb|article|plural|feminine|masculine)\b[^:]*:\s*(\S.*)$/;
/** Talk about grammar rather than a meaning. */
const META = /^(?:used|indicat|introduc|express|denot|form(?:s|ing)\b|precede|particle|mark(?:s|ing)\b|connect|said of|sometimes|one of a number|any of (?:several|various)|intensif|emphas|makes any|see\b|now a\b|inflection|contraction|syncop|prepositional form|equivalent to|indefinite pronoun|a placeholder|term of address|conveys|attributes|turns|refers|added)|\b(?:pronoun|determiner|conjugation|auxiliary|suffix|interjection)\b/i;
const MAX_SENSE = 40;
const MAX_GLOSS = 3;

/** One Wiktionary sense line, cut to card size: "to speak; to talk (to say words out loud)" → ["to speak", "to talk"]. */
export function shortSenses(raw: string, pos: Pos): string[] {
  let s = raw.replace(/\s+/g, ' ').trim();
  s = EXPLAINED.exec(s)?.[1] ?? s;
  // Notes in brackets go, unless they are all there is.
  const bare = s.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, '').replace(/\s*\[[^\]]*\]/g, '').trim();
  if (bare.replace(/[.,;:\s]/g, '')) s = bare;
  const out: string[] = [];
  for (const part of splitOutside(s, ';')) {
    // "sad, unhappy" is two meanings; "a building, usually tall, that…" is one description.
    const bits = splitOutside(part, ',');
    const split = bits.length > 1 && bits.every((b) => b.split(' ').length <= 4 && !/^(?:or|and|usually|especially|often|such|etc|particularly|as|with|in|on|of|by|which|that)\b/.test(b));
    for (const b of split ? bits : [part]) {
      let t = b.trim().replace(/[.:,]+$/, '').replace(/^(?:and|or|as|like)\s+(?=\S)/, '');
      if (pos === 'noun') t = t.replace(/^(?:an?|the)\s+(?=\S)/i, '');
      if (t) out.push(t);
    }
  }
  return out;
}

/** All short meanings of an entry: plain senses first, slang and special uses after, grammar talk last. */
function listSenses(raw: KkSense[], pos: Pos): Lemma['senses'] {
  const out: Lemma['senses'] = [];
  raw.forEach((s, i) => {
    const tags = s.tags ?? [];
    const br = tags.some((t) => t === 'Brazil' || t === 'Brazilian');
    let cost = i;
    if (tags.some((t) => SKIP_TAGS.has(t)) && !br) cost += 1000;
    if (tags.some((t) => LATER_TAGS.has(t)) && !(br && tags.includes('Portugal'))) cost += 100;
    if (s.topics?.length) cost += 40;
    if (!s.glosses?.[0]) return;
    for (const t of shortSenses(s.glosses[0], pos)) out.push({ t, cost: cost + (META.test(t) || t.length > MAX_SENSE ? 2000 : 0) });
  });
  return out.sort((a, b) => a.cost - b.cost);
}

const bare = (t: string) => t.replace(/^to (?:be )?/, '').toLowerCase();
/** The meanings to show on a card: by hand, else up to three from the dictionary. */
export function glossOf(l: Lemma): string[] {
  if (l.gloss) return l.gloss;
  const out: string[] = [];
  for (const { t, cost, used } of l.senses) {
    if (out.length === MAX_GLOSS || (out.length && cost >= 1000 && !used)) break;
    if (out.some((x) => bare(x) === bare(t)) || (cost >= 2000 && l.senses[0].cost < 2000)) continue;
    out.push(t.length > 70 ? `${t.slice(0, 67).replace(/\s+\S*$/, '')}…` : t);
  }
  // Verbs: "to speak · talk", with "to" once.
  return l.pos === 'verb' ? out.map((t, i) => (i ? t.replace(/^to /, '') : /^to /.test(t) || /^(?:must|can|may|let|should)\b/.test(t) ? t : `to ${t}`)) : out;
}

export interface Dictionary {
  lemmas: Lemma[];
  /** Spelling → the word it is only another way of writing ("idéia" → "ideia", "vc" → "você"). */
  variants: Map<string, string>;
  /** Lookup key → recordings of exactly that spelling. */
  clips: Map<string, Clip[]>;
  /** Wiktionary's phrasebook and set phrases: text → meanings. */
  phrases: { text: string; gloss: string[]; ipa?: string }[];
}

/**
 * The dictionary's entries, cut to the fields used here. The full file takes a few seconds to unpack and parse,
 * so the cut version is kept next to it for the next run (delete it after changing what is kept).
 */
async function* entries(): AsyncGenerator<KkEntry> {
  const slim = `${RAW}dictionary.jsonl`;
  if (existsSync(slim)) {
    for await (const line of createInterface({ input: createReadStream(slim, 'utf8'), crlfDelay: Infinity })) yield JSON.parse(line) as KkEntry;
    return;
  }
  const out = createWriteStream(`${slim}.part`);
  for await (const line of createInterface({ input: createReadStream(`${RAW}kaikki-portuguese.jsonl.gz`).pipe(createGunzip()), crlfDelay: Infinity })) {
    const full = JSON.parse(line) as KkEntry;
    const e: KkEntry = {
      word: full.word,
      pos: full.pos,
      senses: full.senses?.map((s) => ({ glosses: s.glosses?.slice(0, 1), tags: s.tags, form_of: s.form_of?.slice(0, 1), alt_of: s.alt_of?.slice(0, 1), topics: s.topics?.slice(0, 1) })),
      forms: full.forms?.filter((x) => !/\s/.test(x.form) && !(x.tags ?? []).some((t) => SKIP_FORM_TAGS.includes(t))).map((x) => ({ form: x.form, tags: x.tags })),
      sounds: full.sounds?.filter((x) => x.audio || x.tags?.includes('Brazil')).map((x) => ({ ipa: x.ipa, tags: x.tags, audio: x.audio, mp3_url: x.mp3_url })),
      head_templates: full.head_templates?.slice(0, 1).map((h) => ({ expansion: h.expansion })),
    };
    if (!out.write(`${JSON.stringify(e)}\n`)) await once(out, 'drain');
    yield e;
  }
  out.end();
  await once(out, 'finish');
  renameSync(`${slim}.part`, slim);
}

export async function loadDictionary(corpus: Corpus, tagged: Tagged, hand: Hand = NO_HAND): Promise<Dictionary> {
  /** "pos:word" → lemma */
  const byKey = new Map<string, Lemma>();
  const senses = new Map<Lemma, KkSense[]>();
  const variants = new Map<string, string>();
  const clips = new Map<string, Clip[]>();
  const phrases: Dictionary['phrases'] = [];
  /** Brazilian spelling → the entry that holds the meanings (oxigênio → oxigénio). */
  const stubs: { word: string; pos: string; of: string }[] = [];
  /** "Alternative form of X" entries: X's meanings, but maybe the spelling Brazil uses (câmera, not câmara). */
  const alternatives: { entry: KkEntry; pos: Pos; row: number; of: string }[] = [];
  let row = 0;
  for await (const e of entries()) {
    row++;
    const word = e.word;
    for (const s of e.sounds ?? []) {
      if (!s.audio) continue;
      const list = clips.get(ptKey(word)) ?? clips.set(ptKey(word), []).get(ptKey(word))!;
      if (!list.some((c) => c.file === s.audio)) list.push({ file: s.audio, tags: s.tags ?? [] });
    }
    if (/\s/.test(word)) {
      if (['phrase', 'intj', 'adv', 'prep_phrase', 'noun', 'conj', 'prep'].includes(e.pos)) {
        const real = (e.senses ?? []).filter((s) => !s.alt_of && !s.form_of && !(s.tags ?? []).some((t) => SKIP_TAGS.has(t)));
        const list = listSenses(real, 'other').filter((s) => s.cost < 1000).map((s) => s.t);
        if (list.length) phrases.push({ text: word, gloss: list.slice(0, 2), ipa: brazilianIpa(e.sounds) });
      }
      continue;
    }
    if (!PT_WORD.test(word) || word !== word.toLowerCase()) continue;
    const pos: Pos | undefined = OPEN[e.pos] ?? (CLOSED.has(e.pos) ? 'other' : undefined);
    if (!pos) continue;
    const real: KkSense[] = [];
    for (const s of e.senses ?? []) {
      const g = s.glosses?.[0] ?? '';
      if (s.form_of || (s.tags ?? []).includes('form-of')) continue;
      const br = BR_STUB.exec(g);
      if (br) { stubs.push({ word, pos: e.pos, of: br[1] }); continue; }
      if (LETTER_NAME.test(g)) continue;
      const v = isVariant(s, g);
      if (v && !/^contraction/i.test(g)) {
        if (!variants.has(word)) variants.set(word, ptKey(v[1]));
        if (/^(?:alternative|Brazil)/i.test(g) && !alternatives.some((a) => a.entry === e)) alternatives.push({ entry: e, pos, row, of: ptKey(v[1]) });
        continue;
      }
      // "Ellipsis of câmara municipal", "initialism of…": says nothing a learner can use.
      if (s.alt_of && e.pos !== 'contraction' && !/^contraction/i.test(g)) continue;
      real.push(s);
    }
    const stub = stubs.at(-1);
    if (!real.length && !(stub && stub.word === word && stub.pos === e.pos)) continue;
    enter(e, pos, row, real);
  }
  /** Adds an entry (or more senses of one already there) to the dictionary. */
  function enter(e: KkEntry, pos: Pos, at: number, real: KkSense[]): Lemma {
    const word = e.word;
    const key = `${pos}:${word}`;
    let l = byKey.get(key);
    if (!l) {
      l = { id: `pt:w:${pos}:${word}`, pos, kinds: new Set(), word, row: at, senses: [], gender: '', forms: new Map(), count: 0 };
      addForm(l, word, pos === 'verb' ? 'inf' : pos === 'noun' ? 'sg' : 'ms');
      byKey.set(key, l);
      senses.set(l, []);
    }
    l.kinds.add(e.pos);
    senses.get(l)!.push(...real);
    l.ipa ??= brazilianIpa(e.sounds);
    if (pos === 'noun') {
      const t = new Set((e.senses ?? []).flatMap((s) => s.tags ?? []));
      const head = / (m|f|m or f|mf)(?: |$)/.exec(e.head_templates?.[0]?.expansion?.slice(word.length) ?? '')?.[1];
      const g = t.has('by-personal-gender') || head === 'm or f' || head === 'mf' ? 'mf' : head === 'm' || head === 'f' ? head : t.has('masculine') ? 'm' : t.has('feminine') ? 'f' : '';
      // The first entry is the common meaning: a cara (face) before o cara (guy).
      if (!l.gender) l.gender = g as Lemma['gender'];
    }
    for (const f of e.forms ?? []) {
      const tags = f.tags ?? [];
      if (tags.some((t) => SKIP_FORM_TAGS.includes(t)) || /\s/.test(f.form)) continue;
      // The extract sometimes takes a label for a form: "jogo m (plural jogos, metaphonic)".
      if (f.form === 'metaphonic') continue;
      // "isso" is listed as the neuter of "esse", but it is a word of its own.
      if (tags.includes('neuter')) continue;
      // A feminine noun lists its masculine (filha: masculine filho); that is another word.
      if (pos === 'noun' && tags.includes('masculine')) continue;
      // So is a feminine that starts with another letter (rapaz: moça, elefante: aliá, masculino: feminino).
      if ((pos === 'noun' || pos === 'adj') && ptPlain(f.form)[0] !== ptPlain(e.word)[0]) continue;
      const slot = pos === 'verb' ? verbSlot(new Set(tags)) : nameSlot(new Set(tags));
      if (slot && !(slot === 'other' && pos !== 'other')) addForm(l, f.form, slot);
    }
    return l;
  }
  const uses = (w: string) => corpus.counts.get(ptKey(w)) ?? 0;
  for (const a of alternatives) {
    const base = byKey.get(`${a.pos}:${a.of}`);
    if (!base || byKey.has(`${a.pos}:${a.entry.word}`) || uses(a.entry.word) <= uses(a.of)) continue;
    enter(a.entry, a.pos, a.row, senses.get(base) ?? []);
    variants.delete(a.entry.word);
  }

  // Brazilian spellings whose entry only points at the European one take their meanings from it.
  for (const s of stubs) {
    const pos = OPEN[s.pos] ?? 'other';
    const l = byKey.get(`${pos}:${s.word}`);
    const from = byKey.get(`${pos}:${s.of}`);
    if (l && from && from !== l) {
      if (!senses.get(l)!.length) senses.get(l)!.push(...senses.get(from)!);
      if (!l.gender) l.gender = from.gender;
      variants.set(s.of, s.word);
      byKey.delete(`${pos}:${s.of}`);
    }
  }
  for (const [l, list] of senses) {
    l.senses = listSenses(list, l.pos);
    if (l.senses.length !== 1) continue;
    const syn = SYNONYM.exec(l.senses[0].t.replace(/^to /, ''));
    const target = syn && byKey.get(`${l.pos}:${ptKey(syn[1])}`);
    if (target && target !== l) l.senses = listSenses(senses.get(target) ?? [], l.pos);
  }

  /** Folds one entry into another: its forms, parts of speech, and meanings where there is room. */
  const join = (into: Lemma, from: Lemma) => {
    for (const [k, slots] of from.forms) for (const s of slots) addForm(into, k, s);
    for (const k of from.kinds) into.kinds.add(k);
    into.gender ||= from.gender;
    into.ipa ??= from.ipa;
    into.senses.push(...from.senses.filter((x) => !into.senses.some((y) => y.t === x.t)).map((x) => ({ ...x, cost: x.cost + 1 })));
  };

  const nothing = hand.drop.filter((ref) => !byKey.delete(ref));
  if (nothing.length) throw new Error(`hand table: no such entries to drop: ${nothing.join(' ')}`);

  // One spelling, one card: a noun, an adjective and an adverb or function word with the same dictionary form
  // are one word to a learner (certo: right; surely. quarto: bedroom; fourth. frio: cold). The reading that
  // tagged text uses most gives the card its id. Verbs stay apart: their dictionary form is the infinitive.
  let all = [...byKey.values()].filter((l) => l.senses.length);
  const merged = new Set<Lemma>();
  const bySpelling = new Map<string, Lemma[]>();
  for (const l of all) if (l.pos !== 'verb') (bySpelling.get(l.word) ?? bySpelling.set(l.word, []).get(l.word)!).push(l);
  for (const [word, group] of bySpelling) {
    if (group.length < 2) continue;
    const uses = (l: Lemma) => {
      let n = tagged.get(word)?.get('contraction:') && l.kinds.has('contraction') ? 50 : 0;
      for (const k of l.forms.keys()) n += tagged.get(k)?.get(`${l.pos}:${word}`) ?? 0;
      return n;
    };
    const [main, ...rest] = group.map((l) => ({ l, n: uses(l) })).sort((a, b) => b.n - a.n || Number(b.l.pos === 'other') - Number(a.l.pos === 'other') || a.l.row - b.l.row);
    for (const { l } of rest) { join(main.l, l); merged.add(l); }
  }
  all = all.filter((l) => !merged.has(l));

  // Inflected contractions listed on their own (da, dos, nas…) belong to their base (do, no…).
  const inflected = new Set(all.flatMap((l) => (l.pos === 'other' ? [...l.forms.keys()].filter((k) => k !== l.word) : [])));
  all = all.filter((l) => !(l.kinds.size === 1 && l.kinds.has('contraction') && inflected.has(l.word)));

  // A feminine that has its own meaning (filha "daughter", rainha "queen") is its own word.
  const nouns = new Map(all.filter((l) => l.kinds.has('noun')).map((l) => [l.word, l]));
  for (const l of nouns.values()) {
    if (l.pos !== 'noun') continue;
    const fem = nouns.get(slotForm(l, 'fs') ?? '');
    if (!fem || fem === l) continue;
    for (const [k, slots] of [...l.forms]) if ((slots.has('fs') || slots.has('fp')) && fem.forms.has(k)) l.forms.delete(k);
  }
  // Plurals listed on their own: óculos (glasses) and férias (holidays) are the word, their singular is rare;
  // notícias is just the plural of notícia. A plural with its own line in the hand table stays (pais, "parents").
  const gone = new Set<Lemma>();
  for (const l of nouns.values()) {
    for (const [k, slots] of [...l.forms]) {
      const plural = slots.has('pl') || slots.has('mp') ? nouns.get(k) : undefined;
      if (!plural || plural === l || gone.has(plural)) continue;
      if (hand.gloss[k] || uses(l.word) < 0.15 * uses(k)) l.forms.delete(k);
      else gone.add(plural);
    }
  }
  all = all.filter((l) => !gone.has(l));

  all = applyHand(all, hand);
  checkShares(all, hand.share);
  return { lemmas: all, variants, clips, phrases };
}

function brazilianIpa(sounds: KkSound[] | undefined): string | undefined {
  const br = (sounds ?? []).filter((s) => s.ipa && s.tags?.includes('Brazil'));
  const pick = br.find((s) => /^\/.*\/$/.test(s.ipa!) && s.tags!.length === 1) ?? br.find((s) => /^\/.*\/$/.test(s.ipa!)) ?? br[0];
  return pick?.ipa?.replace(/^[/[]|[/\]]$/g, '');
}

/** The spelling that fills a slot, if any. */
export const slotForm = (l: Lemma, slot: string): string | undefined => [...l.forms].find(([, s]) => s.has(slot))?.[0];

/** Finds mistakes in the hand-set shares at once, not one by one after the slow steps. */
function checkShares(all: Lemma[], share: Hand['share']): void {
  const can = new Map<string, string[]>();
  for (const l of all) for (const k of l.forms.keys()) if (share[k]) (can.get(k) ?? can.set(k, []).get(k)!).push(refOf(l));
  const wrong = Object.entries(share).flatMap(([k, list]) => list.split(', ').map((p) => p.split(' ')[0]).filter((ref) => ref !== 'name' && !can.get(k)?.includes(ref)).map((ref) => `${k}: no ${ref} (have ${can.get(k)?.join(', ') ?? 'nothing'})`));
  if (wrong.length) throw new Error(`hand shares: ${wrong.join(' | ')}`);
}

function applyHand(all: Lemma[], hand: Hand): Lemma[] {
  const byRef = new Map(all.map((l) => [refOf(l), l]));
  const refs = [hand.gloss, hand.without, hand.gender, hand.show, hand.forms, hand.examplesWith].flatMap((t) => Object.keys(t));
  const missing = refs.filter((ref) => !byRef.has(ref) && !hand.extra.some((x) => (x.pos === 'verb' ? `v:${x.word}` : x.word) === ref));
  if (missing.length) throw new Error(`hand table: not in the word list: ${missing.join(', ')}`);
  const find = (ref: string): Lemma => {
    const l = byRef.get(ref)!;
    l.hand = true;
    return l;
  };
  const add = (l: Lemma, list: string | undefined) => {
    for (const f of list?.split(' ') ?? []) {
      const [w, slot = 'hand'] = f.split(':');
      addForm(l, w, slot);
    }
  };
  hand.extra.forEach((x, i) => {
    const l: Lemma = { id: `pt:w:${x.pos}:${x.word}`, pos: x.pos, kinds: new Set([x.kind ?? x.pos]), word: ptKey(x.word), row: i - hand.extra.length, senses: [], gloss: x.gloss.split('; '), gender: x.gender ?? '', forms: new Map(), count: 0, hand: true };
    if (byRef.has(refOf(l))) throw new Error(`hand table: "${refOf(l)}" is in the dictionary already; patch it instead`);
    addForm(l, x.word, x.pos === 'verb' ? 'inf' : x.pos === 'noun' ? 'sg' : 'ms');
    add(l, x.forms);
    byRef.set(refOf(l), l);
    all.push(l);
  });
  for (const [ref, g] of Object.entries(hand.gloss)) find(ref).gloss = g.split('; ');
  for (const [ref, g] of Object.entries(hand.gender)) find(ref).gender = g;
  for (const [ref, w] of Object.entries(hand.show)) find(ref).show = w;
  for (const [ref, list] of Object.entries(hand.forms)) add(find(ref), list);
  for (const [ref, list] of Object.entries(hand.without)) {
    const l = find(ref);
    const pattern = /^\/(.*)\/$/.exec(list)?.[1];
    const out = pattern ? [...l.forms.keys()].filter((k) => new RegExp(pattern, 'u').test(k)) : list.split(' ').map(ptKey);
    for (const k of out) if (!l.forms.delete(k)) throw new Error(`hand table: "${ref}" has no form "${k}"`);
  }
  for (const [ref, list] of Object.entries(hand.examplesWith)) find(ref).examplesWith = new Set(list.split(' ').map(ptKey));
  return all;
}

export interface Corpus {
  /** Lookup key → count. */
  counts: Map<string, number>;
  /** All word tokens: the coverage denominator. */
  total: number;
}

export function loadCorpus(): Corpus {
  const counts = new Map<string, number>();
  let total = 0;
  for (const line of readFileSync(`${RAW}pt_br_full.txt`, 'utf8').split('\n')) {
    const sp = line.lastIndexOf(' ');
    if (sp < 0) continue;
    const word = line.slice(0, sp);
    const n = Number(line.slice(sp + 1));
    if (!Number.isFinite(n) || !PT_WORD.test(word)) continue;
    total += n;
    const key = ptKey(word);
    counts.set(key, (counts.get(key) ?? 0) + n);
  }
  return { counts, total };
}

/** Spelling → how often each reading ("verb:ser", "other:como") occurs in hand-tagged Brazilian text. */
export type Tagged = Map<string, Map<string, number>>;

const UPOS: Record<string, Pos> = { NOUN: 'noun', PROPN: 'noun', VERB: 'verb', AUX: 'verb', ADJ: 'adj' };

/** Reads the treebanks (UD GSD and Porttinari, both Brazilian): what each spelling means in real sentences. */
export function loadTagged(): Tagged {
  const out: Tagged = new Map();
  const add = (form: string, reading: string) => {
    const m = out.get(form) ?? out.set(form, new Map()).get(form)!;
    m.set(reading, (m.get(reading) ?? 0) + 1);
  };
  for (const bank of ['gsd', 'porttinari']) {
    for (const part of ['train', 'dev', 'test']) {
      let skipTo = 0;
      for (const line of readFileSync(`${RAW}${bank}-${part}.conllu`, 'utf8').split('\n')) {
        if (!line || line[0] === '#') { skipTo = 0; continue; }
        const c = line.split('\t');
        const range = /^(\d+)-(\d+)$/.exec(c[0]);
        if (range) {
          // "do" = de + o: the spelling counts once, as a contraction. "ajudá-lo" and the like are not contractions.
          if (!c[1].includes('-')) { add(ptKey(c[1]), 'contraction:'); skipTo = Number(range[2]); }
          continue;
        }
        const id = Number(c[0]);
        if (!Number.isInteger(id) || id <= skipTo) continue;
        if (c[3] === 'PROPN' || c[3] === 'X' || c[3] === 'PUNCT') continue;
        add(ptKey(c[1]), `${UPOS[c[3]] ?? 'other'}:${ptKey(c[2])}`);
      }
    }
  }
  return out;
}

export interface Credit {
  /** Corpus tokens whose spelling matched no dictionary word. */
  unmatched: Map<string, number>;
  /** Lookup key → words it can belong to, the one that took most of this spelling's count first. */
  claim: (key: string) => Lemma[] | undefined;
  /** Spellings shared by several words, and how the count was divided. */
  splits: Map<string, Map<Lemma, number>>;
  /** Misspelt or old spellings and the current spelling they were counted under (idéia → ideia). */
  respelled: Map<string, string>;
}

/** How much each source may say about a shared spelling: the words' own forms, tagged text, translations. */
const PRIOR = 30;
const TAGGED_CAP = 60;
const VOTE_CAP = 120;
/** With this many tagged examples of a spelling, a reading that never occurs is taken not to exist. */
const PLENTY = 40;
/** A shared spelling can't be a verb more often than this many times what the verb's other forms suggest. */
const MAX_VERB = 10;
/** A spelling with a capital inside this share of sentences is a name (Tom, Paul), and that share isn't counted. */
const NAME = 0.5;

/**
 * How often each verb is used, from the forms only it can have, and how a verb's use is spread over its forms
 * ("fala" is about 9% of a typical -ar verb). Together they say how much of an ambiguous spelling is the verb:
 * "esposa" is nearly all "wife", because nobody uses esposar in any other form either.
 */
function verbRates(lemmas: Lemma[], counts: Map<string, number>, index: Map<string, Lemma[]>): (l: Lemma, key: string) => number {
  const verbs = lemmas.filter((l) => l.pos === 'verb');
  const sigOf = (l: Lemma, key: string) => `${l.word.slice(-2)} ${[...l.forms.get(key)!].sort().join(',')}`;
  const own = verbs.map((l) => ({ l, forms: [...l.forms.keys()].filter((k) => index.get(k)!.length === 1).map((k) => [sigOf(l, k), counts.get(k) ?? 0] as const) }));
  const rate = new Map<Lemma, number>();
  let share = new Map<string, number>();
  for (const { forms } of own) for (const [sig] of forms) share.set(sig, 1);
  for (let round = 0; round < 12; round++) {
    for (const { l, forms } of own) {
      const p = forms.reduce((a, [sig]) => a + share.get(sig)!, 0);
      rate.set(l, p > 0 ? forms.reduce((a, [, c]) => a + c, 0) / p : 0);
    }
    const num = new Map<string, number>();
    const den = new Map<string, number>();
    for (const { l, forms } of own) {
      // A square root keeps a few huge verbs (ser, ir) from deciding what is typical.
      const w = Math.sqrt(rate.get(l)!) || 0;
      if (!w) continue;
      for (const [sig, c] of forms) {
        num.set(sig, (num.get(sig) ?? 0) + c / w);
        den.set(sig, (den.get(sig) ?? 0) + rate.get(l)! / w);
      }
    }
    const total: Record<string, number> = {};
    for (const [sig, d] of den) if (d > 0) total[sig.slice(0, 2)] = (total[sig.slice(0, 2)] ?? 0) + num.get(sig)! / d;
    share = new Map([...share.keys()].map((sig) => [sig, den.get(sig) ? num.get(sig)! / den.get(sig)! / total[sig.slice(0, 2)] : 0]));
  }
  return (l, key) => (rate.get(l) ?? 0) * (share.get(sigOf(l, key)) ?? 0);
}

/**
 * Credits each corpus spelling to the words it can be a form of. With several candidates the count is
 * divided by (a) hand-set shares, else by a blend of (b) which word the English translations of real sentences
 * point to, (c) how the spelling is used in hand-tagged text, and (d) how often each verb is used in its other
 * forms (see verbRates). The tagged text is news and web pages, not speech, so it never decides alone.
 * The result is an estimate; coverage is shown with "≈" for that reason.
 */
export function creditCounts(lemmas: Lemma[], corpus: Corpus, tagged: Tagged, variants: Map<string, string>, evidence: Evidence, shares: Hand['share'] = {}): Credit {
  const index = new Map<string, Lemma[]>();
  for (const l of lemmas) for (const key of l.forms.keys()) (index.get(key) ?? index.set(key, []).get(key)!).push(l);

  // Old spellings (idéia, vôo, tranqüilo) and typing without accents (nao, voce): an unknown spelling
  // that equals a known one apart from accents is counted under the known one, the commonest if several.
  const plain = new Map<string, string>();
  for (const key of index.keys()) {
    const p = ptPlain(key);
    const best = plain.get(p);
    if (!best || (corpus.counts.get(key) ?? 0) > (corpus.counts.get(best) ?? 0)) plain.set(p, key);
  }
  const respelled = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const [key, c] of corpus.counts) {
    let to = key;
    if (!index.has(key)) {
      // "nao" is an old way to write nau, but whoever writes it means não: the commoner of the two wins.
      const both = [variants.get(key), plain.get(ptPlain(key))].filter((k): k is string => !!k && index.has(k));
      to = both.sort((a, b) => (corpus.counts.get(b) ?? 0) - (corpus.counts.get(a) ?? 0))[0] ?? key;
      if (to !== key) respelled.set(key, to);
    }
    counts.set(to, (counts.get(to) ?? 0) + c);
  }

  const asVerb = verbRates(lemmas, counts, index);
  // "ultima" is a form of ultimar, but it is nearly always última typed without the accent: a spelling that only
  // a rare verb claims goes to its commoner twin.
  for (const [key, c] of [...counts]) {
    const cands = index.get(key);
    const twin = plain.get(ptPlain(key));
    if (!cands || !twin || twin === key || shares[key] || cands.some((l) => l.pos !== 'verb') || (counts.get(twin) ?? 0) < 5 * c) continue;
    if (cands.reduce((sum, l) => sum + asVerb(l, key), 0) > 0.2 * c) continue;
    counts.delete(key);
    counts.set(twin, counts.get(twin)! + c);
    respelled.set(key, twin);
  }

  const unmatched = new Map<string, number>();
  const splits = new Map<string, Map<Lemma, number>>();
  for (const [key, all] of counts) {
    const cands = index.get(key);
    if (!cands) { unmatched.set(key, all); continue; }
    const named = cands.some((l) => l.show) ? 0 : evidence.nameShare(key);
    const c = named >= NAME ? all * (1 - named) : all;
    if (c < all) unmatched.set(key, all - c);
    if (cands.length === 1 && !shares[key]) { cands[0].count += c; continue; }
    const weights = new Map<Lemma, number>();
    let nobody = 0;
    const hand = shares[key];
    if (hand) {
      for (const part of hand.split(', ')) {
        const [ref, w] = part.split(' ');
        if (ref === 'name') { nobody = Number(w); continue; }
        const l = cands.find((x) => refOf(x) === ref);
        if (!l) throw new Error(`hand share for "${key}": no candidate ${ref} (have ${cands.map(refOf).join(', ')})`);
        weights.set(l, Number(w));
      }
    } else {
      const seen = new Map<Lemma, number>(cands.map((l) => [l, 0]));
      let n = 0;
      for (const [reading, times] of tagged.get(key) ?? []) {
        const colon = reading.indexOf(':');
        const [pos, word] = [reading.slice(0, colon), reading.slice(colon + 1)];
        const fits = pos === 'contraction'
          ? cands.filter((l) => l.kinds.has('contraction'))
          : cands.filter((l) => l.pos === pos || (l.kinds.has('adj') && pos === 'adj') || (l.kinds.has('noun') && pos === 'noun') || (pos === 'other' && l.kinds.has('adv')));
        const l = fits.find((x) => x.word === word) ?? (fits.length === 1 ? fits[0] : undefined);
        if (l) { seen.set(l, seen.get(l)! + times); n += times; }
      }
      // What the verbs among the candidates would take by themselves; the rest goes to the other words.
      const est = new Map<Lemma, number>();
      const verbs = cands.filter((l) => l.pos === 'verb');
      const rest = cands.filter((l) => l.pos !== 'verb');
      let left = c;
      const asked = verbs.reduce((a, l) => a + asVerb(l, key), 0);
      for (const l of verbs) {
        const take = !rest.length ? (asked ? (c * asVerb(l, key)) / asked : c / verbs.length) : asked > c ? (c * asVerb(l, key)) / asked : asVerb(l, key);
        est.set(l, take);
        left -= take;
      }
      // Function words are far commoner than nouns that share their spelling; the tagged text decides the rest.
      // A spelling that is a word's own dictionary form (física, "physics") beats an inflected form of another (físico).
      const lean = (l: Lemma) => (seen.get(l)! + 1) * (l.pos === 'other' ? 6 : 1) * (l.word === key ? 3 : 1);
      const leans = rest.reduce((a, l) => a + lean(l), 0);
      for (const l of rest) est.set(l, (Math.max(0, left) * lean(l)) / leans);
      if (n >= PLENTY) for (const l of cands) if (!seen.get(l)) est.set(l, 0);
      const sum = [...est.values()].reduce((a, b) => a + b, 0);
      const cap = Math.min(n, TAGGED_CAP);
      const votes = evidence.votes.get(key);
      const voted = [...(votes?.values() ?? [])].reduce((a, b) => a + b, 0);
      const voteCap = Math.min(2 * voted, VOTE_CAP);
      cands.forEach((l, i) => weights.set(l, (n ? (cap * seen.get(l)!) / n : 0) + (voted ? (voteCap * (votes!.get(l) ?? 0)) / voted : 0) + (sum > 0 ? (PRIOR * est.get(l)!) / sum : !n && !voted && i === 0 ? PRIOR : 0)));
    }
    // A verb nobody uses in its other forms (florestar, esposar) can't be what floresta or esposa usually is,
    // even if a translation happens to fit.
    if (!hand && cands.some((l) => l.pos !== 'verb')) {
      const sum = [...weights.values()].reduce((a, b) => a + b, 0);
      for (const l of cands) if (l.pos === 'verb') weights.set(l, Math.min(weights.get(l)!, (sum * MAX_VERB * asVerb(l, key)) / c));
    }
    const total = [...weights.values()].reduce((a, b) => a + b, nobody) || 1;
    const m = new Map<Lemma, number>();
    for (const l of cands) {
      const n = (c * (weights.get(l) ?? 0)) / total;
      l.count += n;
      m.set(l, n);
    }
    splits.set(key, m);
  }
  const claim = (key: string): Lemma[] | undefined => {
    const k = respelled.get(key) ?? key;
    // "vindo" is counted for bem-vindo, which the corpus splits in two, but on its own it is a form of vir.
    const cands = index.get(k)?.filter((l) => !l.forms.get(k)!.has('counted'));
    if (!cands || cands.length < 2) return cands;
    const m = splits.get(k);
    return [...cands].sort((a, b) => (m?.get(b) ?? 0) - (m?.get(a) ?? 0) || b.count - a.count);
  };
  return { unmatched, claim, splits, respelled };
}
