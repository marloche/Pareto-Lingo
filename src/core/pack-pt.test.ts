// Checks the built Portuguese files (public/packs/pt): the pack, the word forms, the stories and the
// recordings they point at.
import { describe, expect, it } from 'vitest';
import rawForms from '../../public/packs/pt/forms.json?raw';
import raw from '../../public/packs/pt/pack.json?raw';
import rawStories from '../../public/packs/pt/stories.json?raw';
import { matcherFor } from '../lang/index.ts';
import { Forms, type FormsFile } from './forms.ts';
import { readText, textStats, type StoriesFile } from './reader.ts';
import type { Pack } from './types.ts';

const pack = JSON.parse(raw) as Pack;
const { stories } = JSON.parse(rawStories) as StoriesFile;
const m = matcherFor(pack.matcher);
const words = pack.items.filter((i) => i.kind === 'word');
const files = (glob: Record<string, unknown>) => new Set(Object.keys(glob).map((f) => f.replace(/^.*\/public\//, '')));

describe('Portuguese pack', () => {
  it('is CC BY-SA and names its sources', () => {
    expect(pack.lang).toBe('pt');
    expect(pack.license).toBe('CC BY-SA 4.0');
    expect(pack.sources.map((s) => s.name).join(' ')).toMatch(/FrequencyWords.*Wiktionary.*Tatoeba/i);
  });

  it('numbers items 1…n with unique ids', () => {
    expect(pack.items.map((i) => i.order)).toEqual(pack.items.map((_, i) => i + 1));
    expect(new Set(pack.items.map((i) => i.id)).size).toBe(pack.items.length);
  });

  it('teaches words in frequency order, with sounds and grammar in between', () => {
    const ranks = words.flatMap((i) => i.rank ?? []);
    expect(ranks).toHaveLength(5000);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    const kinds = pack.items.slice(0, 400).map((i) => i.kind);
    expect(new Set(kinds)).toEqual(new Set(['letter', 'word', 'grammar']));
    expect(kinds.lastIndexOf('letter')).toBeGreaterThan(kinds.indexOf('word'));
  });

  it('has phrases, which carry no rank and no share of their own', () => {
    const phrases = words.filter((i) => i.pos === 'phrase');
    expect(phrases.length).toBeGreaterThan(100);
    expect(phrases.filter((i) => i.rank || i.share).map((i) => i.id)).toEqual([]);
  });

  it('gives every word and pattern an example that marks its focus word', () => {
    const bad = pack.items
      .filter((i) => i.kind !== 'letter')
      .filter((i) => !i.examples.length || i.examples.some((e) => !e.en || !e.focus || e.focus[0] < 0 || e.focus[0] >= e.focus[1] || e.focus[1] > e.text.length))
      .map((i) => i.id);
    expect(bad).toEqual([]);
  });

  it('shows the article of nearly every noun', () => {
    const nouns = words.filter((i) => i.pos === 'noun');
    expect(nouns.filter((i) => i.article).length / nouns.length).toBeGreaterThan(0.95);
  });

  it('covers over 90% of everyday text, under 100%', () => {
    const total = pack.items.reduce((s, i) => s + (i.share ?? 0), 0);
    expect(total).toBeGreaterThan(0.9);
    expect(total).toBeLessThan(1);
  });

  it('points only at recordings that are there, and credits each one', () => {
    const there = files(import.meta.glob('../../public/audio/pt/*.m4a'));
    const used = words.flatMap((i) => i.audio ?? []);
    expect(used.length).toBeGreaterThan(200);
    expect(used.filter((f) => !there.has(f))).toEqual([]);
    expect(there.size).toBe(new Set(used).size);
    const credits = Object.values(import.meta.glob('../../public/audio/pt/credits.txt', { query: '?raw', import: 'default', eager: true }))[0] as string;
    expect([...there].filter((f) => !credits.includes(`${f.split('/').at(-1)} `))).toEqual([]);
    expect(credits).not.toMatch(/unknown/i);
  });
});

const forms = new Forms(JSON.parse(rawForms) as FormsFile, words.map((i) => ({ id: i.id, key: m.key(i.text) })));

describe('Portuguese forms', () => {
  it('has no dictionary labels or other words among them', () => {
    expect(forms.find('metaphonic')).toEqual([]);
    expect(forms.find('jogos')).toEqual(['pt:w:noun:jogo']);
    expect(forms.find('moça')).toEqual([words.find((w) => w.text === 'moça')!.id]);
  });
});

describe('Portuguese stories', () => {

  it('have a picture and a recording for every page, and name their makers and license', () => {
    const there = files({ ...import.meta.glob('../../public/stories/pt/*/*.jpg'), ...import.meta.glob('../../public/stories/pt/*/*.m4a') });
    const missing: string[] = [];
    for (const st of stories) {
      for (let p = 1; p <= st.pages.length + 1; p++) {
        for (const ext of ['jpg', 'm4a']) {
          const f = `stories/pt/${st.id}/${String(p).padStart(2, '0')}.${ext}`;
          if (!there.has(f)) missing.push(f);
        }
      }
      for (const k of ['title', 'en', 'by', 'art', 'translator', 'reader', 'url'] as const) expect(st[k], `${st.id} ${k}`).toBeTruthy();
      expect(st.license, st.id).toMatch(/^CC BY [34]\.0$/);
      expect(st.pages.every((p) => p.text && p.en), st.id).toBe(true);
    }
    expect(missing).toEqual([]);
  });

  it('are mostly made of words the pack teaches', () => {
    for (const st of stories) {
      const pieces = readText(st.pages.map((p) => p.text).join('\n'), forms, m, new Map());
      const rare = pieces.filter((p) => p.word?.state === 'rare').length;
      const all = pieces.filter((p) => p.word && p.word.state !== 'name').length;
      expect(textStats(pieces).fresh.length, st.id).toBeGreaterThan(0);
      expect(rare / all, `${st.id} ${st.title}`).toBeLessThan(0.35);
    }
  });
});
