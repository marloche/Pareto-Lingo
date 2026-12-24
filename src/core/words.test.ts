// Looking words up: every form of a word, search, reading a text, and the drills built on them.
import { describe, expect, it } from 'vitest';
import type { Item } from './types.ts';
import type { CardRecord } from './progress.ts';
import { Forms, unpackForms, type FormsFile } from './forms.ts';
import { WordIndex } from './search.ts';
import { lookUp, readText, textStats } from './reader.ts';
import {
  buildQuestions, checkDictation, formQuestions, genderHint, genderOf, genderQuestions, hearQuestions, isBuilt, sentenceQuestions, sentenceWords, shuffle,
} from './drills.ts';
import { AGAIN, GOOD, makeSrs } from './srs.ts';
import { gradeCard } from './study.ts';
import { matcherFor } from '../lang/index.ts';

const m = matcherFor('pt');
const item = (id: string, text: string, gloss: string[], more: Partial<Item> = {}): Item => ({ id, kind: 'word', order: 0, text, gloss, examples: [], ...more });
const ex = (text: string, en: string, word: string) => ({ text, en, src: 'test', focus: [text.indexOf(word), text.indexOf(word) + word.length] as [number, number] });

const ser = item('v:ser', 'ser', ['to be'], { pos: 'verb', examples: [ex('Eu fui uma criança feliz.', 'I was a happy child.', 'fui')] });
const ir = item('v:ir', 'ir', ['to go'], { pos: 'verb', examples: [ex('Eu fui para casa ontem.', 'I went home yesterday.', 'fui'), ex('Vai!', 'Go!', 'Vai')] });
const casa = item('casa', 'casa', ['house', 'home'], { pos: 'noun', article: 'a', examples: [ex('As casas são novas.', 'The houses are new.', 'casas')] });
const caca = item('caça', 'caça', ['hunt', 'hunting'], { pos: 'noun', article: 'a' });
const novo = item('novo', 'novo', ['new'], { pos: 'adj', examples: [ex('As casas são novas.', 'The houses are new.', 'novas')] });
const ajudar = item('v:ajudar', 'ajudar', ['to help'], { pos: 'verb' });
const problema = item('problema', 'problema', ['problem'], { pos: 'noun', article: 'o' });
const items = [ser, ir, casa, novo, ajudar, problema, caca];

const file: FormsFile = {
  schema: 1, lang: 'pt', tableOf: 'verb', slots: ['inf', 'pres_1s', 'pres_3s', 'pret_1s', 'pret_3s', 'impf_1s'],
  tables: { 'v:ser': '|ser|sou|é|fui|foi|era', 'v:ir': '|ir|vou|vai|fui|foi|ia', 'v:ajudar': 'ajud|ar|o|a|ei|ou|ava' },
  words: { casa: 'cas|as|inha', novo: 'nov|a|os|as|inho' },
  shared: { fui: ['v:ir', 'v:ser'] },
};
const forms = new Forms(file, items.map((i) => ({ id: i.id, key: m.key(i.text) })));
const zero = () => 0;

describe('forms', () => {
  it('unpacks a stem and its endings', () => {
    expect(unpackForms('fal|ar|o||-')).toEqual(['falar', 'falo', '', 'fal']);
  });

  it('finds the words a spelling can be, likeliest first', () => {
    expect(forms.find('fui')).toEqual(['v:ir', 'v:ser']); // set by the file: "went" is likelier than "was"
    expect(forms.find('foi')).toEqual(['v:ser', 'v:ir']); // otherwise the more common word leads
    expect(forms.find('casas')).toEqual(['casa']);
    expect(forms.find('xyz')).toEqual([]);
  });

  it('knows a verb’s table', () => {
    expect(forms.slot('v:ir', 'pres_1s')).toBe('vou');
    expect(forms.slotsOf('v:ajudar', 'ajudo')).toEqual(['pres_1s']);
    expect(forms.slot('casa', 'pres_1s')).toBeUndefined();
    expect([forms.hasTable('v:ir'), forms.hasTable('casa')]).toEqual([true, false]);
    expect(forms.all('casa')).toEqual(['casas', 'casinha']);
  });
});

describe('search', () => {
  const index = new WordIndex(items, m);
  const ids = (q: string) => index.find(q, forms).map((f) => f.item.id);

  it('finds the exact word before the one that only lacks its accent', () => {
    expect(ids('casa')[0]).toBe('casa');
    expect(ids('caça')[0]).toBe('caça');
    expect(ids('caca')).toEqual(['caça']);
  });

  it('finds a word by any of its forms, and says so', () => {
    expect(index.find('fui', forms).slice(0, 2)).toEqual([{ item: ir, form: true }, { item: ser, form: true }]);
    expect(index.find('casa', forms)[0].form).toBeUndefined();
  });

  it('finds a word by its English meaning, whole words first', () => {
    expect(ids('house')).toEqual(['casa']);
    expect(ids('go')[0]).toBe('v:ir');
    expect(ids('to help')).toEqual(['v:ajudar']);
    expect(ids('hunt')).toEqual(['caça']);
    expect(ids('ouse')).toEqual([]); // not in the middle of a word
  });

  it('finds words by how they start, and nothing for an empty search', () => {
    expect(ids('prob')).toEqual(['problema']);
    expect(ids('  ')).toEqual([]);
    expect(ids('(')).toEqual([]);
  });
});

describe('reading', () => {
  it('looks up the verb under a pronoun', () => {
    expect(lookUp('Ajudá-lo', forms, m)).toEqual(['v:ajudar']);
  });

  it('marks what you know, what you’re learning, names, and words outside the pack', async () => {
    const srs = await makeSrs(0.9, false);
    const cards = new Map<string, CardRecord>();
    for (const [i, grade] of [[casa, GOOD], [novo, AGAIN]] as const) {
      for (const c of gradeCard(srs, cards, i, 'read', grade, new Date(), 4).save) cards.set(c.key, c);
    }
    const pieces = readText('Akoo foi para casa. “Novas casas!”, disse Akoo.', forms, m, cards);
    expect(pieces.map((p) => p.text).join('')).toBe('Akoo foi para casa. “Novas casas!”, disse Akoo.');
    expect(pieces.flatMap((p) => (p.word ? [[p.text, p.word.state]] : []))).toEqual([
      ['Akoo', 'name'], ['foi', 'new'], ['para', 'rare'], ['casa', 'known'], ['Novas', 'learning'], ['casas', 'known'], ['disse', 'rare'], ['Akoo', 'name'],
    ]);
    const stats = textStats(pieces);
    expect(stats.words).toBe(8);
    expect(stats.known).toBe(4 / 8);
    expect(stats.fresh).toEqual(['v:ser']);
  });
});

describe('drills', () => {
  it('shuffles without losing anything', () => {
    expect(shuffle([1, 2, 3, 4], () => 0.4).sort()).toEqual([1, 2, 3, 4]);
  });

  it('splits a sentence into words', () => {
    expect(sentenceWords('Não, dá-me isso às 8h!')).toEqual(['Não', 'dá-me', 'isso', 'às', '8h']);
  });

  it('“which word did you hear” offers lookalikes, never the answer twice', () => {
    const pack = ['pato', 'pata', 'gato', 'mato', 'rato', 'banana'].map((w) => item(w, w, [w]));
    const [q] = hearQuestions([pack[0]], pack, () => true, m, 1, zero);
    expect(q.answer).toBe('pato');
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options).toContain('pato');
    expect(hearQuestions(pack, pack, () => false, m)).toEqual([]);
  });

  it('never offers two words that sound the same', () => {
    const pack = [item('a', 'a', ['the'], { ipa: 'a' }), item('à', 'à', ['to the'], { ipa: 'a' }), item('e', 'e', ['and']), item('o', 'o', ['the']), item('é', 'é', ['is'])];
    const [q] = hearQuestions([pack[0]], pack, () => true, m, 1, zero);
    expect(q.options).not.toContain('à');
  });

  it('builds a sentence from shuffled words plus some that don’t belong', () => {
    const list = buildQuestions([ir, casa, novo], m, (k) => forms.find(k).length > 0 || k === 'as' || k === 'eu', 3, () => 0.3);
    const q = list.find((x) => x.itemId === 'v:ir')!;
    expect(q.answer).toBe('Eu fui para casa ontem.');
    expect(q.tiles).toHaveLength(7);
    expect(q.tiles).toEqual(expect.arrayContaining(['eu', 'fui', 'para', 'casa', 'ontem']));
    expect(isBuilt(m, ['eu', 'fui', 'para', 'casa', 'ontem'], q.answer)).toBe(true);
    expect(isBuilt(m, ['fui', 'eu', 'para', 'casa', 'ontem'], q.answer)).toBe(false);
    expect(isBuilt(m, ['eu', 'fui', 'para', 'casa'], q.answer)).toBe(false);
  });

  it('asks for the form a sentence needs, among forms of the same word', () => {
    const [q] = formQuestions('pt', [ir], forms, m, 1, zero);
    expect(q).toMatchObject({ itemId: 'v:ir', answer: 'fui' });
    expect(q.options).toContain('fui');
    expect(q.options).not.toContain('ia'); // "I was going" and "I went" can't be told apart from "I was at home"
    expect(q.note).toBeDefined();
    const [adj] = formQuestions('pt', [novo], forms, m, 1, zero);
    expect(adj.answer).toBe('novas');
    expect(adj.options).not.toContain('novinho');
  });

  it('asks o or a, and explains the ending', () => {
    expect(genderOf('pt', casa)).toBe('a');
    expect(genderOf('pt', ir)).toBeUndefined();
    expect(genderOf('ru', item('x', 'мама', [], { pos: 'noun', info: 'f' }))).toBe('она');
    expect(genderQuestions('pt', items).map((q) => q.itemId).sort()).toEqual(['casa', 'caça', 'problema']);
    expect(genderHint('pt', 'nação', 'a')).toMatch(/-ção/);
    expect(genderHint('pt', 'problema', 'o')).toMatch(/-ema/);
    expect(genderHint('pt', 'mão', 'a')).toMatch(/breaks/);
    expect(genderHint('pt', 'mês', 'o')).toBeUndefined();
  });

  it('checks a dictation word by word: one missed word doesn’t spoil the rest', () => {
    const say = (typed: string) => checkDictation(m, typed, 'Eu não sei onde ele mora.');
    expect(say('eu não sei onde ele mora')).toMatchObject({ verdict: 'right' });
    const accent = say('eu nao sei onde ele mora');
    expect(accent.verdict).toBe('close');
    expect(accent.words[1]).toEqual({ text: 'não', state: 'accent' });
    const missed = say('eu não sei ele mora');
    expect(missed.verdict).toBe('close');
    expect(missed.words.map((w) => w.state)).toEqual(['right', 'right', 'right', 'missing', 'right', 'right']);
    expect(say('eu sei ele').verdict).toBe('wrong');
    expect(say('').verdict).toBe('wrong');
  });

  it('takes whole sentences for repeating and dictation', () => {
    expect(sentenceQuestions([ir, casa, caca], 10, zero).map((q) => q.itemId).sort()).toEqual(['casa', 'v:ir']);
  });
});
