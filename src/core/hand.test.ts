import { describe, expect, it } from 'vitest';
import { blankLetter, handwriting, letterForms } from './hand.ts';
import type { Item } from './types.ts';

const letter = (ch: string, order: number): Item => ({ id: `ru:l:${ch}`, kind: 'letter', order, text: `${ch.toUpperCase()} ${ch}`, gloss: [], examples: [] });
const word: Item = { id: 'ru:w:other:да', kind: 'word', order: 3, text: 'да', gloss: ['yes'], examples: [] };

describe('handwriting', () => {
  const items = [letter('а', 1), letter('б', 2), word];

  it('offers only letters you have studied, in alphabet order', () => {
    const set = handwriting(items, (k) => k === 'ru:l:б|read' || k === 'ru:l:а|read' || k === 'ru:w:other:да|read');
    expect(set).toEqual({ id: 'hand:letters', title: 'Handwriting', keys: ['ru:l:а|read', 'ru:l:б|read'] });
  });

  it('is not offered before any letter is studied', () => {
    expect(handwriting(items, (k) => k === 'ru:w:other:да|read')).toBeUndefined();
  });
});

describe('letterForms', () => {
  it('splits capital and small', () => {
    expect(letterForms('Б б')).toEqual(['Б', 'б']);
    expect(letterForms('Ъ ъ')).toEqual(['Ъ', 'ъ']);
  });
});

describe('blankLetter', () => {
  const b = ['Б', 'б'];

  it('leaves out every copy of the letter', () => {
    expect(blankLetter('брат', b)).toEqual([null, 'рат']);
    expect(blankLetter('бабушка', b)).toEqual([null, 'а', null, 'ушка']);
  });

  it('leaves out the capital too', () => {
    expect(blankLetter('Москва', ['М', 'м'])).toEqual([null, 'осква']);
  });

  it('takes a stress mark on a left-out vowel with it, and keeps the others', () => {
    expect(blankLetter('спо́соб', ['О', 'о'])).toEqual(['сп', null, 'с', null, 'б']);
    expect(blankLetter('спо́соб', b)).toEqual(['спо́со', null]);
  });

  it('treats е and ё as different letters', () => {
    expect(blankLetter('ещё', ['Е', 'е'])).toEqual([null, 'щё']);
    expect(blankLetter('ещё', ['Ё', 'ё'])).toEqual(['ещ', null]);
  });

  it('leaves out й whether it is stored as one character or as и + breve', () => {
    expect(blankLetter('мой', ['Й', 'й'])).toEqual(['мо', null]);
    expect(blankLetter('мой', ['Й', 'й'])).toEqual(['мо', null]);
  });
});
