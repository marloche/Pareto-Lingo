// Splits Portuguese sentences into words and looks each one up in the dictionary data.
import { ptKey, splitClitics } from '../../src/lang/pt.ts';
import type { Lemma } from './pt-data.ts';
import { WORD } from './pt-evidence.ts';

export interface Tok {
  /** As written in the sentence. */
  text: string;
  /** Index of the first character in the sentence. */
  start: number;
  /** Lookup key; for a verb with a pronoun on it ("ajudá-lo") the verb's own ("ajudar"). */
  key: string;
  /** Characters of `text` that are the word itself, without hanging pronouns: "diga" in "diga-me". */
  length: number;
  /** Object pronouns hanging on the verb with a hyphen. */
  pronouns: string[];
  /** Dictionary words this spelling can belong to; the likeliest reading first. Empty for names. */
  lemmas: Lemma[];
  /** "pos:slot" for every reading, e.g. "noun:pl", "verb:pres_3s", "adj:fs". */
  slots: Set<string>;
  /** Proper name: capitalised in mid-sentence, or one of Tatoeba's stock names. */
  name: boolean;
  /** Stock names (Tom, Maria, Brasil): so common there that they cost a learner nothing. */
  stock: boolean;
  /** All-caps abbreviation. */
  abbr: boolean;
  /** Only spaces separate it from the word before (no comma, dash or quote). False for the first word. */
  joined: boolean;
  /** Starts the sentence (or a quote), where a capital letter says nothing about names. */
  initial: boolean;
}

const STOCK = new Set('tom mary maria joão john ana pedro paulo alice marcos carlos brasil boston lucas júlia'.split(' '));
const EMPTY = new Set<string>();

/** A word starts a sentence if nothing but quotes, dashes or end punctuation come before it. */
function startsSentence(text: string, at: number): boolean {
  for (let i = at - 1; i >= 0; i--) {
    if (/\s/.test(text[i])) continue;
    return /[.!?…"«„“”—–:-]/.test(text[i]);
  }
  return true;
}

/** Returns a tokenizer that remembers each spelling's lookup (sentences repeat words a lot). */
export function makeTokenizer(claim: (key: string) => Lemma[] | undefined): (text: string) => Tok[] {
  interface Hit { key: string; lemmas: Lemma[]; slots: Set<string>; pronouns: string[]; cut: number }
  const cache = new Map<string, Hit>();
  const look = (key: string): Hit => {
    let hit = cache.get(key);
    if (hit) return hit;
    let lemmas = claim(key) ?? [];
    let found = key;
    let pronouns: string[] = [];
    let cut = 0;
    if (!lemmas.length && key.includes('-')) {
      const split = splitClitics(key);
      const verb = split && (claim(split.verb) ?? []).filter((l) => l.pos === 'verb');
      if (split && verb?.length) {
        lemmas = verb;
        found = split.verb;
        pronouns = split.pronouns;
        cut = pronouns.reduce((n, p) => n + p.length + 1, 0);
      }
    }
    const slots = new Set<string>();
    for (const l of lemmas) for (const s of l.forms.get(found) ?? []) slots.add(`${l.pos}:${s}`);
    hit = { key: found, lemmas, slots, pronouns, cut };
    cache.set(key, hit);
    return hit;
  };
  return (text) => {
    const out: Tok[] = [];
    let prevEnd = -1;
    for (const m of text.matchAll(WORD)) {
      const word = m[0];
      const start = m.index;
      const joined = prevEnd >= 0 && text.slice(prevEnd, start).trim() === '';
      prevEnd = start + word.length;
      const key = ptKey(word);
      const capital = /^\p{Lu}/u.test(word);
      const initial = startsSentence(text, start);
      const stock = capital && STOCK.has(key);
      const hit = look(key);
      const proper = hit.lemmas[0]?.show === word; // Deus, Natal, Jesus: words, although they have a capital
      const name = stock || (capital && !initial && !proper);
      const abbr = !name && word.length > 1 && word === word.toUpperCase() && !hit.lemmas.length;
      const base = { text: word, start, joined, initial };
      out.push(name
        ? { ...base, key, length: word.length, pronouns: [], lemmas: [], slots: EMPTY, name, stock, abbr: false }
        : { ...base, key: hit.key, length: word.length - hit.cut, pronouns: hit.pronouns, lemmas: hit.lemmas, slots: hit.slots, name: capital && !hit.lemmas.length && !abbr, stock: false, abbr });
    }
    out.forEach((t, i) => settle(out, t, i));
    return out;
  };
}

const SUBJECT = new Set(['eu', 'você', 'ele', 'ela', 'nós', 'vocês', 'eles', 'elas', 'não', 'que', 'se', 'quem', 'nunca', 'já', 'também', 'sempre', 'ainda', 'só', 'me', 'te', 'gente', 'onde', 'como', 'quando']);
const ARTICLE = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'ao', 'pelo', 'pela', 'meu', 'minha', 'seu', 'sua', 'nosso', 'nossa', 'este', 'esta', 'esse', 'essa', 'aquele', 'aquela', 'num', 'numa', 'de', 'muito', 'muita', 'outro', 'outra', 'nenhum', 'nenhuma', 'algum', 'alguma', 'cada', 'sem', 'com', 'em', 'teu', 'tua', 'dois', 'duas', 'três']);

/** At the start of a sentence these are calls ("Vamos!", "Nossa, que frio!"), not forms of ir and nosso. */
const CALLS = new Set(['vamos', 'nossa']);
/** Words that show an "a" before them is "to, at", not "the": a ele, a pé, a cem metros. */
const AFTER_TO = new Set(['ele', 'ela', 'eles', 'elas', 'você', 'vocês', 'mim', 'ti', 'nós', 'alguém', 'ninguém', 'todos', 'um', 'uma', 'este', 'esta', 'esse', 'essa', 'isso', 'pé', 'meu', 'quem', 'tom', 'mary', 'maria']);

/** Picks the reading that fits its neighbours: "o trabalho" is the noun, "eu trabalho" the verb. */
function settle(all: Tok[], t: Tok, i: number): void {
  if (t.lemmas.length < 2) return;
  const first = (want: (l: Lemma) => boolean) => {
    const fits = t.lemmas.filter(want);
    if (fits.length) t.lemmas = [...fits, ...t.lemmas.filter((l) => !want(l))];
  };
  const next = all[i + 1]?.joined ? all[i + 1] : undefined;
  if (CALLS.has(t.key) && t.initial && (t.key === 'vamos' || !next)) { first((l) => l.word === t.key); return; }
  if (t.key === 'a' && next) {
    const infinitive = next.lemmas[0]?.pos === 'verb' && next.slots.has('verb:inf');
    const wrongGender = next.lemmas[0]?.pos === 'noun' && next.lemmas[0].gender === 'm';
    if (infinitive || wrongGender || AFTER_TO.has(next.key)) first((l) => l.word === 'a');
    return;
  }
  if (!t.joined) return;
  const before = all[i - 1];
  const want = ARTICLE.has(before.key) ? (l: Lemma) => l.pos !== 'verb' : SUBJECT.has(before.key) ? (l: Lemma) => l.pos === 'verb' : undefined;
  if (!want || want(t.lemmas[0])) return;
  first(want);
}

/** True if the sentence is plain enough to teach from: words and ordinary punctuation only. */
export function isPlainSentence(text: string): boolean {
  return !/[0-9@#%&*_=+<>[\]{}|\\/~^«»()]/.test(text) && text.length <= 90;
}

/** Words and spellings only Portugal uses (or uses in a sense Brazil doesn't), and spellings from before the reforms. */
const EUROPEAN = new Set(`
autocarro autocarros comboio comboios facto factos connosco telemóvel telemóveis rapariga raparigas equipa equipas camião camiões frigorífico elétrico chávena chávenas ecrã ecrãs talho peúgas sandes sítio sítios
miúdo miúdos miúda miúdas giro gira fixe bué constipado constipada boleia autoclismo guarda-redes hospedeira pequeno-almoço matraquilhos rebuçado rebuçados relva alcatifa agrafador carrinha biberão esferográfica camisola camisolas
passadeira portagem travão travões desporto desportos desportivo desportiva planear planeado controlo controlos registo registos registar registado registada contacto contactos contactar húmido húmida quotidiano quotidiana sida
dezasseis dezassete dezanove génio génios prémio prémios género géneros económico económica académico académica cómodo cómoda cómico cómica bebé bebés guiché puré comité ténis pónei fémur sémen vómito
antónio antónia mónica verónica atómico atómica eletrónico eletrónica eletrónicos telefónico telefónica crónico crónica irónico irónica anónimo anónima sinónimo sinónimos antónimo fenómeno fenómenos amazónia oxigénio hidrogénio milénio
higiénico higiénica polémica polémico fémea fémeas património matrimónio demónio demónios
óptimo óptima óptimos acto actos actual actuais actor actores actriz activo activa acção acções direcção direcções projecto projectos objecto objectos director directora correcto correcta exacto exacta exactamente selecção colecção
baptismo baptizar adoptar adopção egipto excepto excepção tecto tectos dialecto insecto insectos respectivo respectiva
pára pêlo pêlos vêem lêem crêem dêem vôo vôos enjôo idéia idéias assembléia européia platéia geléia estréia jóia jóias heróico paranóia freqüente freqüência cinqüenta tranqüilo tranqüila seqüestro conseqüência agüentar agüento
`.trim().split(/\s+/));
/** Portugal says "estou a comer" where Brazil says "estou comendo". */
const PROGRESSIVE = /\b(?:est(?:ou|ás|á|amos|ão|ava|avas|ávamos|avam|eve|ive|iveram|eja|ejam|iver|ar)|and(?:o|a|as|am|ava|avam)|continu(?:o|a|as|am|ava|ou)|fic(?:ou|ava|a|o|am|aram|ámos)) (?:ainda |sempre |só |todos |lá |aqui )?a (?:\p{L}+[aeio]r|pôr|\p{L}+[aei]r-\p{L}+)(?!\p{L})/iu;
/** "Falámos", "gostámos": Portugal marks the past tense with an accent. */
const PAST_AMOS = /\p{L}ámos(?!\p{L})/iu;
const VOS = /^(?:vós|vosso|vossa|vossos|vossas|convosco)$/;
const TU = /^(?:tu|teu|tua|teus|tuas|ti|contigo)$/;

/** What a sentence costs for not sounding like Brazil today; Infinity throws it out. */
export function regionCost(text: string, toks: Tok[]): number {
  if (PROGRESSIVE.test(text) || PAST_AMOS.test(text)) return Infinity;
  let cost = 0;
  for (const t of toks) {
    const key = ptKey(t.text);
    if (EUROPEAN.has(key) || VOS.test(key)) return Infinity;
    if (TU.test(key)) cost += 150_000;
    // Forms only tu takes: "sabes", "foste". (A plain name or an unknown word has no slots.)
    else if (t.slots.size && [...t.slots].every((s) => s.endsWith('_2s'))) cost += 150_000;
    // Brazil says "me diga"; "diga-me" is formal. "Ajudá-lo" is normal in writing.
    if (t.pronouns.length) cost += /^l[oa]s?$/.test(t.pronouns[0]) ? 8_000 : 45_000;
    // "Dir-lhe-ei", "a-propos": broken or bookish.
    if (t.pronouns.length > 1) cost += 100_000;
  }
  return cost;
}

/** Jaccard similarity of two sentences' word sets, to avoid near-duplicate examples. */
export function similarity(a: Tok[], b: Tok[]): number {
  const A = new Set(a.map((t) => t.key));
  const B = new Set(b.map((t) => t.key));
  let both = 0;
  for (const k of A) if (B.has(k)) both++;
  return both / (A.size + B.size - both || 1);
}
