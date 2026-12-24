// Brazilian Portuguese spelling and sound: what an English speaker would read wrong. Portuguese uses the Latin
// alphabet, so instead of 26 letters there is one short card per letter group that surprises. The hints are
// AI-written, standard textbook comparisons with English and need a human review; the example words are picked
// by the build: the most frequent pack words that show the sound.
export interface Sound {
  id: string;
  /** What the card shows, as the learner will see it in words. */
  text: string;
  hint: string;
  /** Finds the letters in a word; the match is highlighted. The first group, if any, is the part to highlight. */
  spot: RegExp;
  /** One pattern per example, when the examples should show different cases (x has four sounds). */
  spots?: RegExp[];
  /** Example words set by hand, with their meaning, when dictionary forms don't show the sound (plurals in -ões). */
  examples?: [word: string, en: string][];
}

const V = 'aeiouáéíóúâêôãõàü';

export const SOUNDS: Sound[] = [
  {
    id: 'e-final', text: '-e',
    hint: 'At the end of a word, a plain e sounds like a short “ee”: nome is NOH-mee, você (with an accent) keeps its “ay”.',
    spot: /[^aeiouãõgqtd](e)$/,
  },
  {
    id: 'o-final', text: '-o',
    hint: 'At the end of a word, a plain o sounds like a short “oo”: como is KOH-moo.',
    spot: /[^aeiouãõ](o)$/,
  },
  {
    id: 'ao', text: 'ão',
    hint: '“ow” as in now, said through your nose: não is almost “now” with a blocked nose. The ending -am sounds the same but weaker: falam.',
    spot: /(ão)/,
  },
  {
    id: 'em', text: '-em',
    hint: '“ay” through your nose, and your lips never close for the m: bem, também, tem.',
    spot: /([eé]m)$/,
  },
  {
    id: 'te-ti', text: 'ti, -te',
    hint: 'In most of Brazil, ti and a final te sound like “chee”: noite is NOY-chee, tipo is CHEE-poo.',
    spot: /(ti|tí|te$)/,
  },
  {
    id: 'de-di', text: 'di, -de',
    hint: 'In most of Brazil, di and a final de sound like “jee”: dia is JEE-ah, cidade is see-DAH-jee.',
    spot: /(di|dí|de$)/,
  },
  {
    id: 'stress', text: 'á  é  ê  ó',
    hint: 'An accent mark shows the syllable to say loudest: caFÉ, voCÊ, hisTÓria. With no mark, it is the second-to-last (CAsa, faLAmos), or the last if the word ends in i, u, l, r, z, im or um (aQUI, coMER, braSIL).',
    spot: /([áéíóúâêô])/,
  },
  {
    id: 'nh', text: 'nh',
    hint: 'Like “ny” in canyon, with the tongue barely touching: minha, senhor, amanhã.',
    spot: /(nh)/,
  },
  {
    id: 'lh', text: 'lh',
    hint: 'Like “lli” in million: filho, olhar, melhor.',
    spot: /(lh)/,
  },
  {
    id: 's-z', text: 's = z',
    hint: 'A single s between two vowels sounds like “z”: casa is KAH-zah. A double ss always stays “s”: isso.',
    spot: new RegExp(`[${V}](s)[${V}]`),
  },
  {
    id: 'r-strong', text: 'r-, rr',
    hint: 'At the start of a word, and doubled, r sounds like a strong English “h”: rua is HOO-ah, carro is KAH-hoo.',
    spot: /(^r|rr)/,
  },
  {
    id: 'r-tap', text: '-r-',
    hint: 'Between vowels, r is one quick tap of the tongue, like the tt in American “water”: agora, para. So caro (dear) and carro (car) are different words.',
    spot: new RegExp(`[${V}](r)[${V}]`),
  },
  {
    id: 'l-w', text: '-l',
    hint: 'At the end of a syllable, l sounds like “w” or “oo”: Brasil is brah-ZEE-oo, mal is MAH-oo.',
    spot: new RegExp(`[${V}](l)(?:$|[^${V}hl])`),
  },
  {
    id: 'an', text: 'ã, an, am',
    hint: '“uh” through your nose, a little like sung without the ng: irmã, manhã. An and am before a consonant do the same: antes, tanto.',
    spot: /(ã(?!o|e)|an(?=[tdcgqszjfvlrç])|am(?=[pb]))/,
  },
  {
    id: 'j-zh', text: 'j, ge, gi',
    hint: 'Like the s in pleasure (“zh”): hoje is OH-zhee, gente is ZHEN-chee. Before a, o and u, g is hard as in go.',
    spot: /(j|g(?=[eiéêí]))/,
  },
  {
    id: 'ch', text: 'ch',
    hint: 'Always “sh”, never the ch of church: acho is AH-shoo, chave is SHAH-vee.',
    spot: /(ch)/,
  },
  {
    id: 'cedilha', text: 'ç, ce, ci',
    hint: 'All three sound like “s”: cabeça, cedo, cidade. Before a, o and u a plain c is “k”: casa, coisa.',
    spot: /(ç|c(?=[eiéêí]))/,
  },
  {
    id: 'que-gue', text: 'que, qui, gue, gui',
    hint: 'The u is silent before e and i: que is “kee”, quem is “kayng”, seguir is seh-GEER. Before a it is said: quando is KWAHN-doo.',
    spot: /([qg]u(?=[eiéêí]))/,
  },
  {
    id: 'oe', text: 'õe',
    hint: '“oy” through your nose. Most words in -ão get it in the plural: coração, corações.',
    spot: /(õe)/,
    examples: [['corações', 'hearts'], ['milhões', 'millions'], ['põe', 'puts']],
  },
  {
    id: 'in-un', text: 'im, um, om',
    hint: 'A vowel before m or n goes through your nose, and the m itself is hardly said: sim is “see”, um is “oo”, bom is “boh”, all nasal.',
    spot: /([iuo]m$|[iuo]n(?=[tdcgqszjfvç])|[iuo]m(?=[pb]))/,
  },
  {
    id: 'x', text: 'x',
    hint: 'Four sounds. Usually “sh” (deixar, baixo). “z” in ex- before a vowel (exemplo, exato). “s” before a consonant and in próximo (texto). “ks” in táxi, sexo, fixo.',
    spot: /(x)/,
    spots: [/(?:ei|ai|^)(x)/, /^e(x)[aeiou]/, /(?:e(x)[tcp]|ó(x)i)/],
  },
  {
    id: 'open-closed', text: 'é / ê,  ó / ô',
    hint: 'é is open as in bed, ê is closed like the start of “ay”. ó is open as in saw, ô is closed as in go. It can change the word: avó is grandmother, avô is grandfather.',
    spot: /([éêóô])/,
    spots: [/(é)/, /(ê)/, /(ó)/, /(ô)/],
  },
  {
    id: 'r-final', text: '-r',
    hint: 'At the end of a word it is a soft “h”, and in everyday speech the r of a verb is often dropped: falar sounds like fah-LAH, comer like koh-MEH.',
    spot: /[aeiouôó](r)$/,
  },
  {
    id: 'h', text: 'h-',
    hint: 'Silent at the start of a word: hora is OH-rah, homem is OH-mayng.',
    spot: /^(h)/,
  },
];
