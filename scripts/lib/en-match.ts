// Tells whether an English sentence uses a dictionary meaning ("to take place"), whatever form the words are in.
// Used with translated sentence pairs to see which meanings of a word people really use.

const IRREGULAR = `be am is are was were been being|have has had having|do does did done|go goes went gone|say said|get got gotten|make made|know knew known|think thought|take took taken|see saw seen
come came|find found|give gave given|tell told|feel felt|become became|leave left|put put|mean meant|keep kept|let let|begin began begun|show shown|hear heard|run ran|hold held|bring brought|write wrote written
sit sat|stand stood|lose lost|pay paid|meet met|speak spoke spoken|lie lay lain lying|lead led|read read|grow grew grown|win won|buy bought|send sent|build built|fall fell fallen|catch caught|draw drew drawn
choose chose chosen|sleep slept|eat ate eaten|drink drank drunk|drive drove driven|break broke broken|wear wore worn|teach taught|fight fought|throw threw thrown|sing sang sung|swim swam swum|fly flew flown|forget forgot forgotten
forgive forgave forgiven|hide hid hidden|steal stole stolen|sell sold|shoot shot|wake woke woken|ride rode ridden|ring rang rung|rise rose risen|shake shook shaken|tear tore torn|bite bit bitten|blow blew blown|freeze froze frozen
spend spent|lend lent|bend bent|deal dealt|dream dreamt|burn burnt|learn learnt|smell smelt|spell spelt|spoil spoilt|stick stuck|strike struck|swear swore sworn|sweep swept|swing swung|bleed bled|feed fed|dig dug|hang hung
hurt hurt|cut cut|hit hit|set set|shut shut|cost cost|bet bet|quit quit|spread spread|light lit|seek sought|kneel knelt|weep wept|bear bore borne born|arise arose arisen|undergo underwent undergone|understand understood|overcome overcame|withdraw withdrew
man men|woman women|child children|person people persons|foot feet|tooth teeth|mouse mice|goose geese|wife wives|life lives|knife knives|leaf leaves|half halves|thief thieves|wolf wolves|shelf shelves|die dying|tie tying|good better best|bad worse worst|far further farther
can could|will would|may might|shall should|i me my mine|you your yours|he him his|she her hers|we us our ours|they them their theirs`;

const IRREGULAR_BASE = new Map<string, string[]>();
for (const group of IRREGULAR.split(/[|\n]/)) {
  const [base, ...rest] = group.split(' ');
  for (const f of rest) (IRREGULAR_BASE.get(f) ?? IRREGULAR_BASE.set(f, []).get(f)!).push(base);
}

/** Every dictionary form an English word may come from: "stopped" → stopped, stopp, stoppe, stop. */
function bases(w: string): string[] {
  const out = [w, ...(IRREGULAR_BASE.get(w) ?? [])];
  const add = (s: string) => { if (s.length > 1) out.push(s); };
  if (w.endsWith('ies') || w.endsWith('ied')) add(`${w.slice(0, -3)}y`);
  if (w.endsWith('es')) add(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
  for (const [end, cut] of [['ed', 2], ['ing', 3], ['er', 2], ['est', 3]] as const) {
    if (!w.endsWith(end) || w.length < cut + 2) continue;
    const stem = w.slice(0, -cut);
    add(stem);
    add(`${stem}e`);
    if (stem.at(-1) === stem.at(-2)) add(stem.slice(0, -1));
  }
  return out;
}

/** The dictionary forms of all words in an English sentence, contractions undone. */
export function englishBases(text: string): Set<string> {
  const out = new Set<string>();
  const s = text.toLowerCase().replace(/[’‘]/g, "'").replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/'m\b|'re\b/g, ' are').replace(/'s\b/g, ' is').replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have').replace(/'d\b/g, ' would');
  for (const w of s.split(/[^a-z]+/)) if (w) for (const b of bases(w)) out.add(b);
  return out;
}

const SMALL = new Set(['to', 'the', 'a', 'an', 'of', 'something', 'someone', 'somebody', 'one', 'ones', 's', 'oneself', 'or', 'and', 'with', 'in', 'on', 'at', 'for', 'by', 'from', 'about', 'be', 'as']);
/** The words a sentence must contain to count as using this meaning: "to be able to" → [able], "of the" → [of, the]. */
export function senseWords(sense: string): string[] {
  const words = sense.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z]+/).filter(Boolean);
  const main = words.filter((w) => !SMALL.has(w));
  return main.length ? main : words;
}
