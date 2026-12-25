// Your own songs and shows: reading their words in every format, the words to learn first, the gaps.
// "Nuvem doce" is made up for these tests.
import { describe, expect, it } from 'vitest';
import type { Item } from './types.ts';
import type { CardRecord } from './progress.ts';
import { Forms, type FormsFile } from './forms.ts';
import { addEnglish, decodeWords, endOf, gapQuestions, isTimed, keepTimes, knownAfter, lineAt, needs, packShare, parseWords, plainWords, tally, toReady } from './lyrics.ts';
import { readText } from './reader.ts';
import { AGAIN, makeSrs } from './srs.ts';
import { gradeCard, skipKnown } from './study.ts';
import { matcherFor } from '../lang/index.ts';

const m = matcherFor('pt');
const texts = (raw: string) => parseWords(raw).lines.map((l) => l.text);

describe('reading words', () => {
  it('takes pasted lyrics a line at a time, verses kept and headings dropped', () => {
    const { lines } = parseWords('\n[Verso 1]\r\nOlha o céu,  olha o mar\r\n  A nuvem vem me buscar \r\n\r\n[Refrão]\r\nVoa comigo (voa, voa)\r\n');
    expect(lines).toEqual([{ text: 'Olha o céu, olha o mar' }, { text: 'A nuvem vem me buscar' }, { text: 'Voa comigo (voa, voa)', gap: true }]);
    expect(isTimed(lines)).toBe(false);
    expect(parseWords(plainWords(lines)).lines).toEqual(lines);
    expect(parseWords(' \n ').lines).toEqual([]);
  });

  it('reads .lrc: times, repeated choruses, the title, word times and empty times', () => {
    const { lines, title } = parseWords('[ti:Nuvem doce]\n[ar:Ninguém]\n[00:12.50]Olha o <00:13.00>céu\n[00:20.00][01:05.250]Voa comigo\n[00:24.00]\n[00:30]Amanhã é cedo');
    expect(title).toBe('Nuvem doce');
    expect(lines).toEqual([
      { text: 'Olha o céu', start: 12.5 },
      { text: 'Voa comigo', start: 20, end: 24 },
      { text: 'Amanhã é cedo', start: 30, gap: true },
      { text: 'Voa comigo', start: 65.25 },
    ]);
    expect(parseWords('[offset:500]\n[00:10.00]Oi').lines[0].start).toBe(9.5);
  });

  it('reads .srt: styling, sound descriptions and a missing empty line', () => {
    const srt = '\uFEFF1\r\n00:00:01,000 --> 00:00:03,500\r\n<i>Mamãe,</i>\r\nolha a nuvem!\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\n[música]\r\n3\r\n00:01:06,000 --> 00:01:08,000\r\n{\\an8}♪ Voa comigo ♪\r\n\r\n4\r\n01:00:00,000 --> 01:00:02,000\r\n(risos)\r\n';
    expect(parseWords(srt).lines).toEqual([
      { text: 'Mamãe, olha a nuvem!', start: 1, end: 3.5 },
      { text: 'Voa comigo', start: 66, end: 68 },
    ]);
  });

  it('reads .vtt: header, notes, settings, entities, and a line shown twice in a row', () => {
    const vtt = 'WEBVTT\n\nNOTE made by hand\n\n00:01.000 --> 00:02.000 align:start position:0%\n<c.yellow>Pão &amp; queijo</c>\n\nintro\n00:02.000 --> 00:03.000\nPão &amp; queijo\n\n00:00:05.000 --> 00:00:06.000\nTchau';
    expect(parseWords(vtt).lines).toEqual([
      { text: 'Pão & queijo', start: 1, end: 3 },
      { text: 'Tchau', start: 5, end: 6 },
    ]);
  });

  it('reads files that aren’t Unicode, as many older subtitles are', () => {
    expect(decodeWords(new Uint8Array([0x61, 0x6d, 0x61, 0x6e, 0x68, 0xe3]), 'pt')).toBe('amanhã');
    expect(decodeWords(new Uint8Array([0xef, 0xf0, 0xe8]), 'ru')).toBe('при');
    expect(decodeWords(new TextEncoder().encode('céu'), 'pt')).toBe('céu');
    expect(decodeWords(new Uint8Array([0xff, 0xfe, 0x6f, 0, 0x69, 0]), 'pt')).toBe('oi');
  });

  it('leaves signs in pasted text alone', () => {
    expect(texts('Eu <3 você > tudo')).toEqual(['Eu <3 você > tudo']);
  });
});

describe('times', () => {
  const lines = parseWords('[00:05.00]a\n[00:10.00]b\n[00:15.00]c').lines;

  it('finds the line at a moment, and where it ends', () => {
    expect([0, 5, 9.99, 10, 99].map((t) => lineAt(lines, t))).toEqual([-1, 0, 1, 1, 2]);
    expect([endOf(lines, 0), endOf(lines, 2, 42)]).toEqual([10, 42]);
    // Tapped along only half way: the rest has no times.
    const half = [{ text: 'a', start: 5 }, { text: 'b' }, { text: 'c' }];
    expect([lineAt(half, 50), endOf(half, 0, 42)]).toEqual([0, 42]);
  });

  it('keeps the times of lines that are still there after a change', () => {
    const fixed = keepTimes(lines, parseWords('a\nB!\nc').lines);
    expect(fixed.map((l) => [l.text, l.start])).toEqual([['a', 5], ['B!', 10], ['c', 15]]);
    const longer = keepTimes(lines, parseWords('a\nnew\nb\nc').lines);
    expect(longer.map((l) => l.start)).toEqual([5, undefined, 10, 15]);
  });

  it('puts English subtitles under the lines they were shown with', () => {
    const pt = parseWords('1\n00:00:01,000 --> 00:00:03,000\nOi\n\n2\n00:00:04,000 --> 00:00:08,000\nTudo bem?\n').lines;
    const en = parseWords('1\n00:00:01,200 --> 00:00:03,100\nHi\n\n2\n00:00:04,000 --> 00:00:05,500\nIs everything\n\n3\n00:00:05,600 --> 00:00:08,000\nall right?\n\n4\n00:01:00,000 --> 00:01:01,000\nLater\n').lines;
    expect(addEnglish(pt, en).map((l) => l.en)).toEqual(['Hi', 'Is everything all right?']);
    expect(addEnglish(addEnglish(pt, en), []).some((l) => l.en)).toBe(false);
  });
});

const item = (id: string, rank: number, more: Partial<Item> = {}): Item => ({ id, kind: 'word', order: rank, rank, text: id, gloss: [`${id} in English`], examples: [], ...more });
const items = [
  item('o', 1, { pos: 'article' }), item('eu', 2, { pos: 'pron' }), item('vir', 40, { pos: 'verb' }), item('olhar', 90, { pos: 'verb' }), item('mar', 700, { pos: 'noun' }), item('céu', 600, { pos: 'noun' }),
  item('voar', 900, { pos: 'verb' }), item('nuvem', 1500, { pos: 'noun' }), item('doce', 1200, { pos: 'adj' }), item('devagar', 1100, { pos: 'adv' }), item('buscar', 400, { pos: 'verb' }), item('hoje', 60, { pos: 'adv' }), item('querer', 30, { pos: 'verb' }),
];
const byId = new Map(items.map((i) => [i.id, i]));
const file: FormsFile = { schema: 1, lang: 'pt', tableOf: 'verb', slots: [], tables: {}, words: { vir: 've|m', olhar: 'olh|a', voar: 'vo|a', querer: 'quer|o' }, shared: {} };
const forms = new Forms(file, items.map((i) => ({ id: i.id, key: m.key(i.text) })));
const SONG = 'Olha o céu, olha o mar\nVem, nuvem doce, vem devagar\nHoje eu quero voar\n\nVoa, nuvem, voa';
const { lines } = parseWords(SONG);
const rank = (id: string) => byId.get(id)!.rank!;
const t0 = new Date(2026, 11, 25, 10);
const srs = await makeSrs(0.9, false);
/** Cards of words you know, and of ones you've only started. */
function cards(known: string[], learning: string[] = []): Map<string, CardRecord> {
  const out = new Map<string, CardRecord>();
  for (const id of known) for (const c of skipKnown(srs, out, byId.get(id)!, t0, 4).save) out.set(c.key, c);
  for (const id of learning) for (const c of gradeCard(srs, out, byId.get(id)!, 'read', AGAIN, t0, 4).save) out.set(c.key, c);
  return out;
}

describe('words to learn first', () => {
  const t = tally(lines, forms, m);
  const base = cards(['o', 'eu', 'vir', 'olhar', 'hoje', 'querer']);

  it('puts the most repeated first, whatever form they take, then the more common', () => {
    const x = needs(t, base, rank);
    expect(x.words).toBe(18);
    expect(x.keys.map((k) => [k.id, k.n])).toEqual([['voar', 3], ['nuvem', 2], ['céu', 1], ['mar', 1], ['devagar', 1], ['doce', 1]]);
    expect(knownAfter(x)).toBeCloseTo(9 / 18);
    expect(knownAfter(x, 2)).toBeCloseTo(14 / 18);
    expect(knownAfter(x, 99)).toBe(1);
    // 90% of 18 words is 16.2, so five of them.
    expect(toReady(x)).toBe(5);
  });

  it('marks the ones you’ve started, and drops the ones you know', () => {
    const x = needs(t, cards(['o', 'eu', 'vir', 'olhar', 'hoje', 'querer', 'voar'], ['nuvem']), rank);
    expect(x.keys.map((k) => [k.id, k.learning])).toEqual([['nuvem', true], ['céu', false], ['mar', false], ['devagar', false], ['doce', false]]);
  });

  it('tells a text in another language', () => {
    expect(packShare(t)).toBe(1);
    expect(packShare(tally(parseWords('Why does it fly so slowly?').lines, forms, m))).toBe(0);
    expect(packShare(tally([], forms, m))).toBe(0);
  });

  it('a capital that opens a line of a song is no name', () => {
    const word = (text: string, w: string) => readText(text, forms, m, new Map()).find((p) => p.text === w)?.word?.state;
    expect(word('hoje eu quero\nXyz o mar', 'Xyz')).toBe('rare');
    expect(word('hoje eu quero\n"Xyz o mar', 'Xyz')).toBe('rare');
    expect(word('hoje eu quero Xyz', 'Xyz')).toBe('name');
    expect(word('hoje. — Xyz', 'Xyz')).toBe('rare');
  });
});

describe('fill the gap', () => {
  const media = [{ id: 's1', lines }];
  const first = () => 0;

  it('leaves out words you’ve started, once each, and never one the line says twice', () => {
    const qs = gapQuestions(media, forms, m, cards(['o', 'olhar'], ['nuvem', 'voar', 'mar']), byId, 10, first);
    // "Voa, nuvem, voa" says voa twice, so there only nuvem can be missing.
    expect(qs.map((q) => q.itemId).sort()).toEqual(['mar', 'nuvem', 'voar']);
    for (const q of qs) {
      const l = lines[q.media!.line];
      expect(l.text.slice(...q.ex!.focus!).toLowerCase()).toBe(q.answer);
      expect(q.options).toHaveLength(3);
      expect(q.options).toContain(q.answer);
      expect(new Set(q.options).size).toBe(3);
    }
    expect(new Set(qs.map((q) => q.media!.line)).size).toBe(3);
  });

  it('asks nothing when none of its words were started', () => {
    expect(gapQuestions(media, forms, m, new Map(), byId)).toEqual([]);
  });

  it('offers three different words, not two forms of one', () => {
    const wordsOf = (text: string) => forms.find(m.key(text)).join();
    for (let i = 0; i < 40; i++) for (const q of gapQuestions(media, forms, m, cards([], ['nuvem', 'mar', 'céu']), byId)) expect(new Set(q.options!.map(wordsOf)).size).toBe(3);
  });

  it('never offers another form of the right word', () => {
    for (let i = 0; i < 30; i++) for (const q of gapQuestions(media, forms, m, cards([], ['voar']), byId)) expect(q.options!.filter((o) => ['voa', 'voar'].includes(o))).toEqual([q.answer]);
  });
});
