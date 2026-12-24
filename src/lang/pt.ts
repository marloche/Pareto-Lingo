// Portuguese text helpers shared by the app (answer matching, looking words up) and the pack build.

/** Lookup and comparison key: lowercase, accents kept (avó and avô are different words). */
export function ptKey(s: string): string {
  return s.normalize('NFC').toLowerCase();
}

/** The key without accents or cedilla: "não" → "nao". Equal here but not under `ptKey` means an accent is off. */
export function ptPlain(s: string): string {
  return ptKey(s).normalize('NFD').replace(/\p{M}/gu, '');
}

/** Normalizes a typed answer for comparison: punctuation dropped, spaces collapsed, curly quotes ignored. */
export function ptAnswerKey(s: string): string {
  return ptKey(s)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const ptLooseKey = (s: string): string => ptPlain(ptAnswerKey(s));

/** Object pronouns that hang on to a verb with a hyphen: "ajudá-lo", "diga-me". */
const CLITIC = /-(me|te|se|nos|vos|lhe|lhes|lo|la|los|las|no|na|nas|o|a|os|as)$/;

/**
 * Splits a verb from the pronouns hanging on it: "ajudá-lo" → ["ajudar", "lo"], "diga-me" → ["diga", "me"].
 * Before -lo/-la the verb has dropped its last letter and may carry an accent for it, so that is undone:
 * á → ar, ê → er, i → ir, ô → or. Returns undefined when there is no such pronoun.
 */
export function splitClitics(word: string): { verb: string; pronouns: string[] } | undefined {
  let verb = ptKey(word);
  const pronouns: string[] = [];
  for (let m = CLITIC.exec(verb); m && pronouns.length < 2; m = CLITIC.exec(verb)) {
    pronouns.unshift(m[1]);
    verb = verb.slice(0, m.index);
  }
  if (!pronouns.length || verb.length < 2) return undefined;
  if (/^l[oa]s?$/.test(pronouns[0])) {
    verb = verb.replace(/á$/, 'ar').replace(/ê$/, 'er').replace(/í$|i$/, 'ir').replace(/ô$/, 'or');
  }
  return { verb, pronouns };
}
