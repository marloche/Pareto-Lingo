import { describe, expect, it } from 'vitest';
import { AGAIN, EASY, GOOD, NEW, isKnown, makeSrs } from './srs.ts';
import { canListen, canWrite, gradeCard, isTricky, LISTEN_UNLOCK_DAYS, skipKnown, TRICKY_LAPSES, WRITE_UNLOCK_DAYS } from './study.ts';
import type { CardRecord } from './progress.ts';
import { grammar, letter, word } from './test-fixtures.ts';

const t0 = new Date(2026, 10, 17, 10);
const item = word(1);

describe('grading', () => {
  it('creates the card on its first grade, dated to the study day, and logs the review', async () => {
    const srs = await makeSrs(0.9, false);
    const g = gradeCard(srs, new Map(), item, 'read', GOOD, t0, 4);
    expect(g.save).toHaveLength(1);
    expect(g.save[0]).toMatchObject({ key: 't:w:1|read', itemId: 't:w:1', mode: 'read', added: '2026-11-17' });
    expect(g.entry).toEqual({ at: t0.getTime(), key: 't:w:1|read', grade: GOOD });
    expect(g.again).toBe(false);
    expect(g.unlocked).toEqual([]);
  });

  it('a missed card comes back in the same session', async () => {
    const srs = await makeSrs(0.9, false);
    expect(gradeCard(srs, new Map(), item, 'read', AGAIN, t0, 4).again).toBe(true);
  });

  it('unlocks the listening card at a week and the typing card at three, each once', async () => {
    const srs = await makeSrs(0.9, false);
    const cards = new Map<string, CardRecord>();
    let now = t0;
    const order: string[] = [];
    for (let i = 0; i < 8; i++) {
      const g = gradeCard(srs, cards, item, 'read', GOOD, now, 4);
      for (const c of g.save) cards.set(c.key, c);
      const days = g.save[0].srs.scheduledDays;
      expect(cards.has('t:w:1|listen')).toBe(order.includes('listen') || days >= LISTEN_UNLOCK_DAYS);
      expect(cards.has('t:w:1|write')).toBe(order.includes('write') || days >= WRITE_UNLOCK_DAYS);
      order.push(...g.unlocked.map((c) => c.mode));
      now = g.save[0].srs.dueAt;
    }
    expect(order).toEqual(['listen', 'write']);
    expect(cards.get('t:w:1|write')).toMatchObject({ itemId: 't:w:1', mode: 'write', srs: { state: NEW } });
  });

  it('unlocks nothing that can’t be studied here; the next review tries again', async () => {
    const srs = await makeSrs(0.9, false);
    const cards = new Map<string, CardRecord>();
    let now = t0;
    for (let i = 0; i < 5; i++) {
      const g = gradeCard(srs, cards, item, 'read', EASY, now, 4, (_, mode) => mode !== 'listen');
      for (const c of g.save) cards.set(c.key, c);
      now = g.save[0].srs.dueAt;
    }
    expect([...cards.keys()].sort()).toEqual(['t:w:1|read', 't:w:1|write']);
    expect(gradeCard(srs, cards, item, 'read', GOOD, now, 4).unlocked.map((c) => c.mode)).toEqual(['listen']);
  });

  it('“I already know this” starts the card far out, marked, and unlocks nothing yet', async () => {
    const srs = await makeSrs(0.9, false);
    const g = skipKnown(srs, new Map(), item, t0, 4);
    expect(g.save).toHaveLength(1);
    expect(g.save[0].known).toBe(true);
    expect(isKnown(g.save[0].srs)).toBe(true);
    expect(g.save[0].srs.scheduledDays).toBeGreaterThanOrEqual(7);
    expect(g.again).toBe(false);
  });

  it('a card forgotten several times is tricky', async () => {
    const srs = await makeSrs(0.9, false);
    const c = gradeCard(srs, new Map(), item, 'read', GOOD, t0, 4).save[0];
    expect(isTricky(undefined)).toBe(false);
    expect(isTricky({ ...c, srs: { ...c.srs, lapses: TRICKY_LAPSES - 1 } })).toBe(false);
    expect(isTricky({ ...c, srs: { ...c.srs, lapses: TRICKY_LAPSES } })).toBe(true);
  });

  it('only words get listening and typing cards', () => {
    expect([word(1), letter(1), grammar(1)].map(canListen)).toEqual([true, false, false]);
    expect(canWrite(word(1))).toBe(true);
    expect(canWrite(letter(1))).toBe(false);
    expect(canWrite(grammar(1))).toBe(false);
    expect(canWrite({ ...word(2), examples: [{ text: 'x', en: 'x', src: 'pack' }] })).toBe(false);
  });
});
