// How word forms are named and grouped on screen: Portuguese verb tenses, Russian noun cases. The slot
// names ("pres_1s", "sg_gen") come from each pack's forms.json.

export interface FormRow {
  label: string;
  /** One slot per column. */
  slots: string[];
}

export interface FormTable {
  title: string;
  /** When the forms are used, in a few words. */
  hint: string;
  /** Column headings, when there is more than one column. */
  columns?: string[];
  rows: FormRow[];
}

const PT_PERSONS: [string, string][] = [
  ['1s', 'eu'],
  ['3s', 'você, ele, ela, a gente'],
  ['1p', 'nós'],
  ['3p', 'vocês, eles, elas'],
];
const PT_TENSES: { slot: string; title: string; hint: string }[] = [
  { slot: 'pres', title: 'Now', hint: 'present' },
  { slot: 'pret', title: 'Past, done', hint: 'it happened, finished' },
  { slot: 'impf', title: 'Past, ongoing', hint: 'used to, was doing' },
  { slot: 'cond', title: 'Would', hint: 'I would…' },
  { slot: 'subj', title: 'After que, talvez', hint: 'wishes, doubts, orders' },
  { slot: 'subjimpf', title: 'After se: if I did', hint: 'imagined' },
  { slot: 'subjfut', title: 'After quando, se: when I do', hint: 'still to come' },
  { slot: 'fut', title: 'Will', hint: 'mostly written; in speech: vou + verb' },
];

const RU_CASES: [string, string][] = [
  ['nom', 'who, what (nominative)'],
  ['acc', 'object, going to (accusative)'],
  ['gen', 'of, without, none (genitive)'],
  ['prep', 'in, on, about (prepositional)'],
  ['dat', 'to, for someone (dative)'],
  ['inst', 'with, by (instrumental)'],
];

/** The tables a word's page shows, most useful first. */
export function formTables(lang: string): FormTable[] {
  if (lang === 'pt') {
    return PT_TENSES.map((t) => ({ title: t.title, hint: t.hint, rows: PT_PERSONS.map(([p, label]) => ({ label, slots: [`${t.slot}_${p}`] })) }));
  }
  if (lang === 'ru') {
    return [{ title: 'Cases', hint: 'the ending shows the word’s job', columns: ['one', 'many'], rows: RU_CASES.map(([c, label]) => ({ label, slots: [`sg_${c}`, `pl_${c}`] })) }];
  }
  return [];
}

/** Single forms shown above the tables. */
export const singleForms = (lang: string): { slot: string; label: string }[] =>
  lang === 'pt'
    ? [
        { slot: 'ger', label: 'doing' },
        { slot: 'part_ms', label: 'done' },
        { slot: 'imp_3s', label: 'command' },
      ]
    : [];

/** What a form is, in learner's words: "pres_1s" → "eu · now". */
export function slotLabel(lang: string, slot: string): string {
  const [name, who = ''] = slot.split('_');
  if (lang === 'pt') {
    if (name === 'inf' || name === 'pinf') return 'plain form';
    if (name === 'ger') return '-ndo form: doing';
    if (name === 'part') return 'participle: done';
    if (name === 'imp') return who === '3s' || who === '2s' ? 'command to one person' : 'command';
    const tense = PT_TENSES.find((t) => t.slot === name);
    const person = PT_PERSONS.find(([p]) => p === who)?.[1];
    return [person, tense ? tense.title.toLowerCase() : ''].filter(Boolean).join(' · ');
  }
  if (lang === 'ru') {
    const c = RU_CASES.find(([k]) => k === who)?.[1];
    return c ? `${name === 'pl' ? 'many' : 'one'} · ${c}` : '';
  }
  return '';
}

/** The forms worth drilling, commonest first: no tu and vós forms, nothing that is only written. */
const PT_DRILL = 'pres_3s pres_1s inf pret_3s pres_3p pret_1s ger pres_1p impf_3s subj_3s pret_3p pret_1p cond_3s impf_3p impf_1s subj_1s subj_3p subjfut_3s subjimpf_3s cond_1s part_ms'.split(' ');
const RU_DRILL = RU_CASES.flatMap(([c]) => [`sg_${c}`, `pl_${c}`]);
export const drillSlots = (lang: string): readonly string[] => (lang === 'pt' ? PT_DRILL : lang === 'ru' ? RU_DRILL : []);

/**
 * Two forms the English can't tell apart, so one is never offered as a wrong answer for the other:
 * "I was at home" can be eu estive or eu estava.
 */
export function sameInEnglish(lang: string, a: string, b: string): boolean {
  if (lang !== 'pt') return false;
  const [ta, pa] = a.split('_');
  const [tb, pb] = b.split('_');
  return pa === pb && [ta, tb].sort().join() === 'impf,pret';
}

/** Forms that are really other words (casinha, "little house"; muitíssimo): no use in a drill. */
export const isDerived = (lang: string, form: string) => lang === 'pt' && /(?:inh[oa]s?|íssim[oa]s?|ão|ões|ona)$/.test(form) && form.length > 5;
