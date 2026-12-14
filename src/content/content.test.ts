import { describe, expect, it } from 'vitest';
import { LISTEN, pickLink, SOURCES } from './listen.ts';
import { TIPS, tipFor } from './tips.ts';

describe('Listen picks', () => {
  const all = Object.values(LISTEN).flatMap((l) => [...l.songs, ...l.watch]);

  it('has about ten songs for each language', () => {
    for (const [lang, l] of Object.entries(LISTEN)) expect(l.songs.length, lang).toBeGreaterThanOrEqual(8);
  });

  it('names a source for every pick, and every source is used', () => {
    for (const p of all) expect(SOURCES[p.src], p.title).toBeDefined();
    const used = new Set(all.map((p) => p.src));
    expect(Object.keys(SOURCES).filter((s) => !used.has(s as keyof typeof SOURCES))).toEqual([]);
  });

  it('has no pick twice in a language', () => {
    for (const l of Object.values(LISTEN)) {
      const titles = [...l.songs, ...l.watch].map((p) => p.title);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });

  it('links songs and shows to a YouTube search, podcasts to a web search', () => {
    expect(pickLink({ title: 'Стаканы', by: 'Аквариум', kind: 'song', why: '', src: 'rbth-songs' })).toBe(
      'https://www.youtube.com/results?search_query=%D0%90%D0%BA%D0%B2%D0%B0%D1%80%D0%B8%D1%83%D0%BC%20%D0%A1%D1%82%D0%B0%D0%BA%D0%B0%D0%BD%D1%8B',
    );
    expect(pickLink({ title: 'Russian with Max', by: 'Max', kind: 'podcast', why: '', src: 'storylearning-ru', q: 'Russian with Max' })).toBe(
      'https://duckduckgo.com/?q=Russian%20with%20Max%20podcast',
    );
  });
});

describe('Daily tip', () => {
  it('moves to the next tip each day and starts over after the last', () => {
    const i = (day: string) => TIPS.indexOf(tipFor(day));
    const a = i('2026-12-07');
    expect(i('2026-12-08')).toBe((a + 1) % TIPS.length);
    expect(i('2026-12-31') - i('2026-12-30')).toSatisfy((d: number) => d === 1 || d === 1 - TIPS.length);
    expect(i('2027-01-01')).toBe((i('2026-12-31') + 1) % TIPS.length);
  });

  it('cites every tip', () => {
    for (const t of TIPS) expect(t.cite).toMatch(/\d{4}$/);
  });
});
