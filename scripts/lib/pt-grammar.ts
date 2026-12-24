// Core Brazilian Portuguese grammar patterns; ORDER at the end sets the teaching order. The titles and notes are
// AI-written (no openly licensed, frequency-ranked grammar list exists) and need a human review; see
// reports/pt-pack.md. Example sentences are not written here: the build picks them from Tatoeba with `find`.
import { refOf, type Lemma } from './pt-data.ts';
import type { Tok } from './pt-tokens.ts';

export interface Hit {
  /** The words to highlight, first and last (the same one, usually). */
  from: Tok;
  to: Tok;
  /** What sets this example apart; the examples shown must differ in it, so three examples show three cases. */
  by: string;
}

export interface Pattern {
  id: string;
  title: string;
  note: string;
  /** Words that must be introduced first ("v:ser" for verbs); the pattern is taught right after the last of them. */
  needs: string[];
  /** Finds the pattern in a Tatoeba sentence. */
  find: (t: Tok[], text: string) => Hit | undefined;
}

type Try = Hit | undefined | false | '' | null;

const main = (t: Tok | undefined): Lemma | undefined => t?.lemmas[0];
const is = (t: Tok | undefined, ...refs: string[]) => !!main(t) && refs.includes(refOf(main(t)!));
const key = (t: Tok | undefined, set: Set<string>) => !!t && set.has(t.key);
const words = (s: string) => new Set(s.split(' '));
const verb = (t: Tok | undefined) => main(t)?.pos === 'verb';
const noun = (t: Tok | undefined) => main(t)?.pos === 'noun';
const adj = (t: Tok | undefined) => main(t)?.pos === 'adj';
/** Slots of the likeliest reading. */
const slots = (t: Tok | undefined): string[] => (t && main(t) ? [...(main(t)!.forms.get(t.key) ?? [])] : []);
/** A verb form that can be in this tense… */
const can = (t: Tok | undefined, re: RegExp) => verb(t) && slots(t).some((s) => re.test(s));
/** …and one that can't be anything else. */
const only = (t: Tok | undefined, re: RegExp) => verb(t) && slots(t).length > 0 && slots(t).every((s) => re.test(s));
const FINITE = /^(?:pres|pret|impf|fut|cond)_/;
const inf = (t: Tok | undefined) => can(t, /^inf$/) && !t!.pronouns.length;
/** Tries every word; the first hit wins. */
const scan = (t: Tok[], f: (x: Tok, i: number) => Try): Hit | undefined => {
  for (let i = 0; i < t.length; i++) {
    const r = f(t[i], i);
    if (r) return r;
  }
  return undefined;
};
const hit = (from: Tok | undefined, by?: string, to?: Tok): Hit | undefined => (from ? { from, to: to ?? from, by: by ?? main(from)?.id ?? from.key } : undefined);
const short = (t: Tok[], max: number) => t.length <= max && !t.some((x) => x.abbr);
/** The word d places after t[i], if only spaces lie between. */
const nx = (t: Tok[], i: number, d = 1): Tok | undefined => {
  for (let k = 1; k <= d; k++) if (!t[i + k]?.joined) return undefined;
  return t[i + d];
};
const pv = (t: Tok[], i: number): Tok | undefined => (t[i]?.joined ? t[i - 1] : undefined);

const SUBJ = words('eu você ele ela vocês eles elas nós');
const THIRD = words('você ele ela vocês eles elas');
const QUESTION = words('onde quem quando como quanto quantos quanta quantas qual quais quê que');
const NEGATIVE = words('nada ninguém nunca nenhum nenhuma');
const CONTRACTED = words('do da dos das no na nos nas ao à aos às pelo pela num numa dele dela neste nesta nesse nessa daqui');
const UNIT = words('ano anos mês meses semana semanas dia dias hora horas minuto minutos tempo');
const AMOUNT = words('um uma dois duas três quatro cinco seis sete oito nove dez quinze vinte trinta muito muitos muitas pouco poucos poucas alguns algumas quanto meia');
const REFLEXIVE = ['v:chamar', 'v:sentir', 'v:lembrar', 'v:esquecer', 'v:levantar', 'v:sentar', 'v:preocupar', 'v:casar', 'v:machucar', 'v:divertir', 'v:arrepender', 'v:perder', 'v:vestir', 'v:mudar', 'v:encontrar', 'v:apaixonar', 'v:acalmar', 'v:atrasar'];
const IRREGULAR_PAST = ['v:ser', 'v:ir', 'v:ter', 'v:estar', 'v:fazer', 'v:dizer', 'v:ver', 'v:vir', 'v:poder', 'v:querer', 'v:saber', 'v:dar', 'v:trazer', 'v:pôr'];
/** The stem of a verb whose present is regular (como, come: com-), else undefined. */
const regular = (t: Tok | undefined, ending: RegExp): string | undefined => {
  const l = main(t);
  if (!l || l.pos !== 'verb' || !ending.test(l.word)) return undefined;
  const stem = l.word.slice(0, -2);
  const theme = l.word.endsWith('ar') ? 'a' : 'e';
  return l.forms.get(`${stem}o`)?.has('pres_1s') && l.forms.get(stem + theme)?.has('pres_3s') && l.forms.get(stem + (theme === 'a' ? 'ei' : 'i'))?.has('pret_1s') ? stem : undefined;
};
const agrees = (n: Tok, a: Tok): boolean => {
  const g = main(n)?.gender;
  const plural = slots(n).includes('pl');
  const s = slots(a);
  const fits = plural ? ['mp', 'fp', 'pl'] : ['ms', 'fs', 'sg'];
  return s.some((x) => fits.includes(x) && (g === 'm' ? !x.startsWith('f') : g === 'f' ? !x.startsWith('m') || !s.some((y) => y.startsWith('f')) : true));
};

const DETERMINER = words('um uma o a os as meu minha seu sua nosso nossa do da muito muita');
/** The word at i is followed by a noun or adjective, maybe with a small word in between: "é meu amigo". */
const thingAhead = (t: Tok[], i: number) => {
  const n = nx(t, i);
  return noun(n) || adj(n) || (key(n, DETERMINER) && (noun(nx(t, i, 2)) || adj(nx(t, i, 2))));
};

const ALL: Pattern[] = [
  {
    id: 'gender',
    title: 'Every noun is o or a',
    note: 'Nouns are masculine (o livro, um livro) or feminine (a casa, uma casa). Most nouns in -o are masculine. Most in -a, -ção and -dade are feminine. Learn each noun together with its o or a.',
    needs: ['o', 'um', 'casa'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      if (!/^(?:o|a|um|uma)$/.test(x.key) || !noun(n) || !slots(n).includes('sg')) return undefined;
      const by = /(?:ção|são)$/.test(n!.key) ? 'ção' : /dade$/.test(n!.key) ? 'dade' : /[oa]$/.exec(n!.key)?.[0];
      const g = main(n)!.gender;
      return by && ((by === 'o' && g === 'm' && /^(?:o|um)$/.test(x.key)) || (by !== 'o' && g === 'f' && /^(?:a|uma)$/.test(x.key))) ? hit(x, by, n) : undefined;
    }) : undefined),
  },
  {
    id: 'ser',
    title: 'To be, for good: ser',
    note: 'Eu sou, você / ele é, nós somos, eles são. Ser says what something is: who, what kind, where from, what time. Ela é médica. Sou do Brasil. São duas horas.',
    needs: ['v:ser', 'você', 'ele'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => is(x, 'v:ser') && /^(?:sou|é|somos|são)$/.test(x.key) && !!pv(t, i) && thingAhead(t, i) && hit(x, x.key)) : undefined),
  },
  {
    id: 'estar',
    title: 'To be, right now: estar',
    note: 'Eu estou, você / ele está, nós estamos, eles estão. Estar is for how or where something is at the moment: Estou cansado. Ela está em casa. Compare: ela é bonita (she’s pretty), ela está bonita (she looks pretty today). In speech estou is often tô, and está is tá.',
    needs: ['v:estar', 'v:ser', 'bem'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      return is(x, 'v:estar') && /^(?:estou|está|estamos|estão)$/.test(x.key) && (adj(n) || /^(?:em|no|na|aqui|lá|bem)$/.test(n?.key ?? '') || (n?.key === 'muito' && adj(nx(t, i, 2)))) && hit(x, x.key);
    }) : undefined),
  },
  {
    id: 'nao',
    title: 'Not: não',
    note: 'Put não right before the verb: Não sei (I don’t know). There is no helper verb like “don’t”. To answer no, Brazilians often say it twice: Não, não quero.',
    needs: ['não', 'v:saber'],
    find: (t) => (short(t, 5) ? scan(t, (x, i) => x.key === 'não' && can(nx(t, i), FINITE) && hit(x, main(nx(t, i))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'voce',
    title: '“You” takes the he/she form',
    note: 'Você (one person) and vocês (several) use the same verb forms as ele and eles: você fala, ele fala; vocês falam, eles falam. When it’s clear who you mean, the pronoun can go: Quer café?',
    needs: ['você', 'ele', 'v:querer'],
    find: (t) => (short(t, 6) && key(t[0], THIRD) && can(t[1], /^pres_3/) && t[1].joined ? hit(t[0], t[0].key, t[1]) : undefined),
  },
  {
    id: 'questions',
    title: 'Asking questions',
    note: 'A yes/no question is the plain sentence with a rising voice: Você fala inglês? With onde, quem, quando, como, quanto or por que, the word order stays the same, and people often add é que: Onde é que você mora? To say yes, repeat the verb: Falo.',
    needs: ['onde', 'quem', 'como', 'você'],
    find: (t, s) => (short(t, 6) && /\?$/.test(s.trim()) && key(t[0], QUESTION) ? hit(t[0], t[0].key) : undefined),
  },
  {
    id: 'contractions',
    title: 'Small words melt together',
    note: 'de + o = do, em + a = na, a + os = aos, por + a = pela, de + ele = dele, em + esse = nesse. It isn’t optional: “de o carro” is wrong, do carro is right. A with a grave accent, à, is a + a.',
    needs: ['do', 'no', 'ao', 'casa'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => key(x, CONTRACTED) && main(x)!.kinds.has('contraction') && noun(nx(t, i)) && hit(x, x.key)) : undefined),
  },
  {
    id: 'pres-ar',
    title: 'Present tense: -ar verbs',
    note: 'Most verbs end in -ar. Falar: eu falo, você / ele / a gente fala, nós falamos, eles falam. It covers both “I speak” and “I’m speaking” for habits: Trabalho aqui.',
    needs: ['v:falar', 'eu', 'eles'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const stem = regular(x, /ar$/);
      const end = stem && x.key.startsWith(stem) ? x.key.slice(stem.length) : '';
      return /^(?:o|a|am)$/.test(end) && can(x, /^pres_/) && key(pv(t, i), SUBJ) && hit(x, end);
    }) : undefined),
  },
  {
    id: 'ter',
    title: 'To have, and “there is”: ter',
    note: 'Eu tenho, você / ele tem, nós temos, eles têm. Tem on its own also means “there is, there are”: Tem café? Ages use ter as well: Tenho vinte anos (I’m twenty).',
    needs: ['v:ter', 'eu', 'tempo'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      return is(x, 'v:ter') && /^(?:tenho|tem|temos|têm)$/.test(x.key) && (noun(n) || (/^(?:um|uma|dois|duas|três|muito|muita|muitos)$/.test(n?.key ?? '') && noun(nx(t, i, 2)))) && hit(x, x.key);
    }) : undefined),
  },
  {
    id: 'gerund',
    title: 'Doing it now: estar + -ndo',
    note: 'For what is happening right now, take estar and swap the verb’s last -r for -ndo: falar, falando; comer, comendo; abrir, abrindo. Estou comendo = I’m eating.',
    needs: ['v:estar', 'v:fazer', 'v:falar'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => is(x, 'v:estar') && can(x, /^pres_/) && only(nx(t, i), /^ger$/) && hit(x, main(nx(t, i))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'ir-inf',
    title: 'Going to: vou + verb',
    note: 'The everyday future is ir + the plain verb: vou comer (I’m going to eat), ele vai sair, vamos ver. The one-word future (comerei) is mostly for writing.',
    needs: ['v:ir', 'v:ver', 'v:fazer'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => is(x, 'v:ir') && /^(?:vou|vai|vamos|vão)$/.test(x.key) && inf(nx(t, i)) && !is(nx(t, i), 'v:ir') && hit(x, main(nx(t, i))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'gostar-de',
    title: 'Liking: gostar de',
    note: 'Gostar always takes de: Gosto de música. Gosto de dançar. De melts with what follows: gosto do Brasil, gosto dela (I like her).',
    needs: ['v:gostar', 'de'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => is(x, 'v:gostar') && /^(?:de|do|da|dos|das|dele|dela|disso|daqui)$/.test(nx(t, i)?.key ?? '') && hit(x, x.key, nx(t, i))) : undefined),
  },
  {
    id: 'modal',
    title: 'Want to, can, need to',
    note: 'Put the next verb in its plain form, with no word for “to”: Quero dormir. Posso entrar? Preciso sair. Você consegue abrir? (can you manage to open it?)',
    needs: ['v:querer', 'v:poder', 'v:precisar'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => is(x, 'v:querer', 'v:poder', 'v:precisar', 'v:conseguir', 'v:dever') && can(x, /^pres_/) && inf(nx(t, i)) && hit(x, main(x)!.id, nx(t, i))) : undefined),
  },
  {
    id: 'plural',
    title: 'More than one',
    note: 'Add -s: casa, casas. After r, s or z add -es: mulheres, vezes. -ão mostly becomes -ões: corações. -m becomes -ns: homens. -l becomes -is: animais. The small words change too: os livros, as casas novas.',
    needs: ['vez', 'homem', 'o'],
    find: (t) => (short(t, 6) ? scan(t, (x) => {
      if (!noun(x) || !slots(x).includes('pl') || slots(x).includes('sg')) return undefined;
      const by = /ões$/.test(x.key) ? 'ões' : /ns$/.test(x.key) ? 'ns' : /[aeou]is$/.test(x.key) && main(x)!.word.endsWith('l') ? 'is' : /[rzs]es$/.test(x.key) && /[rzs]$/.test(main(x)!.word) ? 'es' : undefined;
      return by && hit(x, by);
    }) : undefined),
  },
  {
    id: 'pres-er-ir',
    title: 'Present tense: -er and -ir verbs',
    note: 'Comer: eu como, você / ele come, nós comemos, eles comem. Abrir is the same except for nós: abro, abre, abrimos, abrem. Many common ones change their eu form: sei, faço, digo, posso, durmo.',
    needs: ['v:comer', 'v:viver', 'v:fazer'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const stem = regular(x, /[ei]r$/);
      const end = stem && x.key.startsWith(stem) ? x.key.slice(stem.length) : '';
      return /^(?:o|e|em)$/.test(end) && can(x, /^pres_/) && key(pv(t, i), SUBJ) && hit(x, end);
    }) : undefined),
  },
  {
    id: 'a-gente',
    title: '“We” in speech: a gente',
    note: 'Brazilians mostly say a gente (literally “the people”) for we, and it takes the he/she form: a gente vai, a gente quer. Nós vamos means the same and sounds a little more formal.',
    needs: ['gente', 'v:ir', 'nós'],
    find: (t) => (short(t, 8) ? scan(t, (x, i) => x.key === 'a' && nx(t, i)?.key === 'gente' && can(nx(t, i, 2), /_3s$/) && hit(x, main(nx(t, i, 2))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'possessives',
    title: 'My, your, his, her',
    note: 'Meu, minha, seu, sua match the thing owned, not the owner: minha casa, meus pais. Seu / sua means your. For his, her and their, put dele, dela, deles after the thing: a casa dela, o carro dele.',
    needs: ['meu', 'seu', 'dele', 'casa'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      if (is(x, 'meu', 'seu', 'nosso') && noun(nx(t, i))) return hit(x, main(x)!.id, nx(t, i));
      return is(x, 'dele') && noun(pv(t, i)) && hit(pv(t, i), 'dele', x);
    }) : undefined),
  },
  {
    id: 'ter-que',
    title: 'Have to: ter que',
    note: 'Ter que + verb is “have to”: Tenho que ir (I have to go), Você tem que ver isso. Ter de is the same, only more formal.',
    needs: ['v:ter', 'que', 'v:ir'],
    find: (t) => (short(t, 7) ? scan(t, (x, i) => is(x, 'v:ter') && nx(t, i)?.key === 'que' && inf(nx(t, i, 2)) && hit(x, x.key, nx(t, i))) : undefined),
  },
  {
    id: 'adj-order',
    title: 'Adjectives come after, and agree',
    note: 'The adjective follows the noun and takes its gender and number: um carro novo, uma casa nova, carros novos. Bom, grande and a few others often come first: uma boa ideia.',
    needs: ['novo', 'casa', 'carro'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => noun(x) && adj(nx(t, i)) && agrees(x, nx(t, i)!) && !/^(?:mesmo|próprio|todo|meio|mal|só|certo)/.test(main(nx(t, i))!.word) && hit(x, main(nx(t, i))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'pret-regular',
    title: 'What happened: -ei, -ou, -eu, -iu',
    note: 'The past for finished actions. Falar: falei, falou, falamos, falaram. Comer: comi, comeu, comemos, comeram. Abrir: abri, abriu, abrimos, abriram. Ontem comprei um livro.',
    needs: ['v:falar', 'v:chegar', 'v:comer'],
    find: (t) => (short(t, 6) ? scan(t, (x) => {
      const stem = regular(x, /[aei]r$/);
      const end = stem && x.key.startsWith(stem) ? x.key.slice(stem.length) : '';
      return /^(?:ei|ou|i|eu|iu)$/.test(end) && only(x, /^pret_/) && hit(x, end);
    }) : undefined),
  },
  {
    id: 'demonstratives',
    title: 'This, that, that over there',
    note: 'In speech esse / essa covers both this and that; este / esta is “this” in careful speech. Aquele / aquela is for things away from both of you. Isso and aquilo stand alone: O que é isso?',
    needs: ['esse', 'este', 'aquele', 'isso'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => (is(x, 'esse', 'este', 'aquele') && noun(nx(t, i)) && hit(x, main(x)!.id, nx(t, i))) || (x.key === 'isso' && (verb(nx(t, i)) || verb(pv(t, i))) && hit(x, 'isso'))) : undefined),
  },
  {
    id: 'double-negative',
    title: 'Two negatives are fine',
    note: 'Nada, ninguém, nunca and nenhum can follow the verb, and then não stays: Não vi ninguém (I didn’t see anyone). Before the verb they stand alone: Ninguém viu.',
    needs: ['nada', 'ninguém', 'não', 'v:ver'],
    find: (t) => (short(t, 7) ? scan(t, (x, i) => key(x, NEGATIVE) && t.slice(0, i).some((y, j) => y.key === 'não' && verb(t[j + 1]) && t[j + 1] !== x) && !t.slice(1, i + 1).some((y) => !y.joined) && hit(x, main(x)?.id)) : undefined),
  },
  {
    id: 'object-pronouns',
    title: 'Me, te, nos: before the verb',
    note: 'Ele me ligou (he called me), eu te amo, ela nos viu. For him, her and them, speech uses ele, ela, eles after the verb: Eu vi ela. Writing prefers o, a, os, as: Eu a vi.',
    needs: ['me', 'te', 'v:ligar', 'v:amar'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => /^(?:me|te|nos|lhe)$/.test(x.key) && can(nx(t, i), FINITE) && !is(nx(t, i), ...REFLEXIVE) && hit(x, x.key, nx(t, i))) : undefined),
  },
  {
    id: 'pret-irregular',
    title: 'Pasts to learn by heart',
    note: 'The commonest verbs are irregular. ser and ir: fui, foi, foram. ter: tive, teve. estar: estive, esteve. fazer: fiz, fez. dizer: disse. ver: vi, viu. vir: vim, veio. dar: dei, deu. poder: pude, pôde. querer: quis. saber: soube.',
    needs: ['v:ser', 'v:ter', 'v:fazer', 'v:dizer', 'v:ver'],
    find: (t) => (short(t, 6) ? scan(t, (x) => is(x, ...IRREGULAR_PAST) && only(x, /^pret_/) && hit(x)) : undefined),
  },
  {
    id: 'por-para',
    title: 'Por or para?',
    note: 'Para (pra in speech) points at a goal: para casa, para você, para comer (in order to eat). Por is the way or the reason: por aqui (this way), por isso (that’s why), por dia (per day). Por + o, a = pelo, pela.',
    needs: ['por', 'para', 'pra', 'pelo'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      return /^(?:por|para|pelo|pela)$/.test(x.key) && (noun(n) || inf(n) || key(n, SUBJ) || /^(?:mim|aqui|lá|isso|meu|minha|esta|essa)$/.test(n?.key ?? '')) && n!.key !== 'favor' && hit(x, x.key.replace(/pela/, 'pelo'));
    }) : undefined),
  },
  {
    id: 'commands',
    title: 'Telling someone what to do',
    note: 'For você, -ar verbs swap to -e and -er / -ir verbs to -a: Espere! Coma! Abra! Irregular: vá, faça, diga, venha, seja, tenha. In speech many people use the plain ele form: Espera! Come! Not to: Não fale.',
    needs: ['v:esperar', 'v:fazer', 'v:vir'],
    find: (t, s) => (short(t, 5) && !/\?/.test(s) && t[0] && can(t[0], /^imp_3s$/) && !can(t[0], /^(?:pres|pret)_/) && !/^(?:que|talvez|tomara)$/i.test(t[0].key) ? hit(t[0]) : undefined),
  },
  {
    id: 'reflexive',
    title: 'Verbs with me, se, nos',
    note: 'Some verbs carry a pronoun for the person doing it: eu me sinto bem, ele se chama Pedro, nós nos vimos. You, he, she and they all use se. Brazil puts it before the verb.',
    needs: ['se', 'me', 'v:sentir', 'v:chamar'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      const person = x.key === 'me' ? /_1s$/ : x.key === 'se' ? /_3[sp]$/ : x.key === 'nos' ? /_1p$/ : undefined;
      return person && is(n, ...REFLEXIVE) && can(n, FINITE) && slots(n).some((s) => person.test(s)) && hit(x, main(n)!.id, n);
    }) : undefined),
  },
  {
    id: 'imperfect',
    title: 'What used to happen: -ava, -ia',
    note: 'For habits and background in the past. -ar verbs: falava. -er and -ir verbs: comia, abria. Irregular: ser, era; ter, tinha; vir, vinha. Quando eu era criança, morava aqui (when I was a kid, I lived here).',
    needs: ['v:ser', 'v:ter', 'v:morar'],
    find: (t) => (short(t, 7) ? scan(t, (x) => {
      const by = /ava(?:m|)$/.test(x.key) ? 'ava' : /^eram?$/.test(x.key) ? 'era' : /^tinham?$/.test(x.key) ? 'tinha' : /iam?$/.test(x.key) ? 'ia' : undefined;
      return by && by !== 'tinha' && only(x, /^impf_/) && hit(x, by);
    }) : undefined),
  },
  {
    id: 'comparison',
    title: 'More, less, the most',
    note: 'mais … do que = more than: Ela é mais alta do que eu. o mais alto = the tallest. tão … quanto = as … as. Four are irregular: melhor (better), pior (worse), maior (bigger), menor (smaller).',
    needs: ['mais', 'melhor', 'maior', 'alto'],
    find: (t) => (short(t, 8) ? scan(t, (x, i) => {
      const than = (d: number) => /^(?:que|do)$/.test(nx(t, i, d)?.key ?? '');
      if (is(x, 'melhor', 'pior', 'maior', 'menor') && than(1)) return hit(x);
      return (/^(?:mais|menos)$/.test(x.key) && adj(nx(t, i)) && than(2)) || (x.key === 'tão' && adj(nx(t, i)) && /^(?:quanto|como)$/.test(nx(t, i, 2)?.key ?? '')) ? hit(x, x.key, nx(t, i)) : undefined;
    }) : undefined),
  },
  {
    id: 'saber-conhecer',
    title: 'To know: saber or conhecer',
    note: 'Saber is for facts and skills: Sei onde ele mora, sei nadar (I can swim). Conhecer is for people and places, and for meeting them: Conheço a Ana. Você conhece o Rio?',
    needs: ['v:saber', 'v:conhecer'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => ((is(x, 'v:saber') && can(x, /^pres_/) && /^(?:o|onde|quem|como|que|nadar|dirigir|falar|cozinhar|ler)$/.test(nx(t, i)?.key ?? '')) || (is(x, 'v:conhecer') && can(x, /^pres_/) && !!nx(t, i))) && hit(x)) : undefined),
  },
  {
    id: 'relative-que',
    title: 'That, who, which: que',
    note: 'Que joins a noun to what you say about it, for people and things alike: o livro que eu li, a mulher que ligou. English can drop “that”; Portuguese can’t.',
    needs: ['que', 'homem', 'pessoa'],
    find: (t) => (short(t, 9) ? scan(t, (x, i) => {
      const v = key(nx(t, i), SUBJ) ? nx(t, i, 2) : nx(t, i);
      // "a semana que vem" (next week) is a set phrase.
      return x.key === 'que' && v?.key !== 'vem' && noun(pv(t, i)) && can(v, FINITE) && hit(pv(t, i), main(pv(t, i))!.id, x);
    }) : undefined),
  },
  {
    id: 'ha-faz',
    title: 'Ago and for: há, faz',
    note: 'Há or faz + a stretch of time looks back from now: Cheguei há dois dias (two days ago). Moro aqui há dois anos (I’ve lived here for two years). Portuguese keeps the present tense where English says “have lived”.',
    needs: ['v:haver', 'v:fazer', 'ano', 'dia'],
    find: (t) => (short(t, 8) ? scan(t, (x, i) => /^(?:há|faz)$/.test(x.key) && ((key(nx(t, i), AMOUNT) && key(nx(t, i, 2), UNIT) && hit(x, `${x.key} ${nx(t, i, 2)!.key.replace(/s$/, '')}`, nx(t, i, 2))))) : undefined),
  },
  {
    id: 'participle',
    title: 'Done, closed, tired: -ado, -ido',
    note: 'Swap -ar for -ado and -er / -ir for -ido: fechado, vendido. With ser it is what was done (foi vendido), with estar how things are (está fechado). It agrees: a porta está fechada. Irregular: feito, dito, visto, escrito, aberto.',
    needs: ['v:estar', 'v:ser', 'v:fazer'],
    find: (t) => (short(t, 6) ? scan(t, (x, i) => {
      const n = nx(t, i);
      return is(x, 'v:ser', 'v:estar', 'v:ficar') && !!n && [...n.slots].some((s) => s.startsWith('verb:part_')) && !n.slots.has('verb:ger') && !/^(?:bem|obrigad|perfeit)/.test(n.key) && hit(x, main(n)!.id, n);
    }) : undefined),
  },
  {
    id: 'conditional',
    title: 'Would: -ria',
    note: 'Add -ia to the whole verb: gostaria (I would like), seria, poderia. Irregular: faria, diria, traria. In speech the -ava / -ia past often does the job: Eu queria um café.',
    needs: ['v:gostar', 'v:poder', 'v:ser'],
    find: (t) => (short(t, 7) ? scan(t, (x) => only(x, /^cond_/) && !x.pronouns.length && hit(x)) : undefined),
  },
  {
    id: 'subjunctive',
    title: 'I want you to…: que + subjunctive',
    note: 'After wanting, hoping, doubting and talvez, the next verb changes its vowel: -ar to -e (fale), -er / -ir to -a (coma, abra). Quero que você venha. Irregular: seja, esteja, vá, tenha, faça, possa, saiba.',
    needs: ['v:querer', 'que', 'talvez', 'v:vir'],
    find: (t) => (short(t, 8) ? scan(t, (x, i) => {
      if (!verb(x) || !slots(x).some((s) => /^subj_/.test(s)) || slots(x).some((s) => /^(?:pres|pret|inf|impf)/.test(s))) return undefined;
      // "Quero que você venha", "É melhor que ele saiba", "Talvez ele saiba".
      const at = t.findIndex((y, j) => j < i && j >= i - 3 && (y.key === 'talvez' || (y.key === 'que' && (is(t[j - 1], 'v:querer', 'v:esperar', 'v:precisar', 'v:pedir', 'v:duvidar', 'v:deixar', 'v:preferir', 'v:sugerir') || adj(t[j - 1])))));
      return at >= 0 && hit(x);
    }) : undefined),
  },
  {
    id: 'fut-subjunctive',
    title: 'When / if it happens: quando eu for',
    note: 'After quando, se, assim que and enquanto, a future event takes its own form. Regular verbs look like the plain verb: quando você chegar. Irregular ones start from the past: ir and ser, for; ter, tiver; fazer, fizer; querer, quiser; poder, puder; vir, vier.',
    needs: ['quando', 'se', 'v:querer', 'v:poder'],
    find: (t) => (short(t, 8) ? scan(t, (x, i) => {
      if (!/^(?:se|quando|enquanto)$/.test(x.key)) return undefined;
      const v = key(nx(t, i), SUBJ) || nx(t, i)?.key === 'não' ? nx(t, i, 2) : nx(t, i);
      return only(v, /^subjfut_/) && hit(v);
    }) : undefined),
  },
  {
    id: 'diminutive',
    title: 'Little, cute, friendly: -inho',
    note: '-inho / -inha makes things small (casinha), dear (filhinha) or just friendlier (um cafezinho, obrigadinho). Words ending in a stressed vowel, -ão or -r take -zinho: pãozinho, florzinha.',
    needs: ['pequeno', 'casa'],
    find: (t) => (short(t, 8) ? scan(t, (x) => slots(x).includes('dim') && /z?inh[oa]s?$/.test(x.key) && hit(x)) : undefined),
  },
  {
    id: 'had-done',
    title: 'Had done: tinha + -ado / -ido',
    note: 'For what came before another past event: Quando cheguei, ele já tinha saído (he had already left). Here the -ado / -ido form never changes. Tenho + -ado means “have been doing lately”: Tenho trabalhado muito.',
    needs: ['v:ter', 'v:fazer', 'já'],
    find: (t) => (short(t, 9) ? scan(t, (x, i) => is(x, 'v:ter', 'v:haver') && can(x, /^impf_/) && can(nx(t, i), /^part_ms$/) && hit(x, main(nx(t, i))!.id, nx(t, i))) : undefined),
  },
  {
    id: 'if-were',
    title: 'If I were you: se + -sse',
    note: 'For things that aren’t so, take the eles past, drop -ram and add -sse: foram, fosse; tiveram, tivesse; fizeram, fizesse. The other half takes -ria: Se eu tivesse tempo, iria. Se eu fosse você… = if I were you.',
    needs: ['se', 'v:ser', 'v:ter'],
    find: (t) => (short(t, 9) ? scan(t, (x, i) => {
      if (x.key !== 'se') return undefined;
      const v = key(nx(t, i), SUBJ) ? nx(t, i, 2) : nx(t, i);
      return only(v, /^subjimpf_/) && hit(v);
    }) : undefined),
  },
  {
    id: 'personal-inf',
    title: 'For me to do: para eu fazer',
    note: 'After para and other small words, the plain verb can have its own subject: É para eu fazer isso? (am I supposed to do it?). With nós and eles it takes an ending: para nós irmos, para eles virem.',
    needs: ['para', 'eu', 'v:fazer'],
    find: (t) => (short(t, 9) ? scan(t, (x, i) => /^(?:para|pra)$/.test(x.key) && key(nx(t, i), SUBJ) && can(nx(t, i, 2), /^(?:inf|pinf_)/) && hit(x, nx(t, i)!.key, nx(t, i, 2))) : undefined),
  },
];

/** Pattern k (0-based) is taught no earlier than word GRAMMAR_SPACING × k, and after the words it needs. */
export const GRAMMAR_SPACING = 15;

/** Teaching order, beginner to intermediate. */
const ORDER = [
  'gender', 'ser', 'nao', 'voce', 'estar', 'questions', 'contractions', 'pres-ar', 'ter', 'gerund',
  'ir-inf', 'gostar-de', 'modal', 'plural', 'pres-er-ir', 'a-gente', 'possessives', 'ter-que', 'adj-order', 'pret-regular',
  'demonstratives', 'double-negative', 'object-pronouns', 'pret-irregular', 'por-para', 'commands', 'reflexive', 'imperfect', 'comparison', 'saber-conhecer',
  'relative-que', 'ha-faz', 'participle', 'conditional', 'subjunctive', 'fut-subjunctive', 'diminutive', 'had-done', 'if-were', 'personal-inf',
];
if (ORDER.length !== ALL.length || new Set(ORDER).size !== ALL.length) throw new Error('ORDER must list every grammar pattern exactly once');

export const PATTERNS: Pattern[] = ORDER.map((id) => {
  const p = ALL.find((x) => x.id === id);
  if (!p) throw new Error(`ORDER names an unknown grammar pattern: ${id}`);
  return p;
});
