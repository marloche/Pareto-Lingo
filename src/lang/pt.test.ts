import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../core/answer.ts';
import { matcherFor } from './index.ts';
import { ptAnswerKey, ptKey, ptLooseKey, ptPlain, splitClitics } from './pt.ts';
import { drillSlots, formTables, isDerived, sameInEnglish, singleForms, slotLabel } from './tables.ts';

const m = matcherFor('pt');

describe('Portuguese text', () => {
  it('keeps accents in the lookup key: avó and avô are different words', () => {
    expect(ptKey('Avó')).toBe('avó');
    expect(ptKey('avo\u0302')).toBe('avô'); // typed as o + a combining accent
    expect(ptKey('AVÓ')).not.toBe(ptKey('avô'));
    expect(ptPlain('Não, coração')).toBe('nao, coracao');
  });

  it('ignores punctuation, spaces and capitals in a typed answer', () => {
    expect(ptAnswerKey('  Tudo   bem? ')).toBe('tudo bem');
    expect(ptAnswerKey('Segunda-feira!')).toBe('segunda-feira');
    expect(ptLooseKey('É!')).toBe('e');
  });

  it('counts a missing accent as close, not wrong', () => {
    expect(checkAnswer(m, 'não', ['não'])).toBe('right');
    expect(checkAnswer(m, 'nao', ['não'])).toBe('close');
    expect(checkAnswer(m, 'voce', ['você'])).toBe('close');
    expect(checkAnswer(m, 'sim', ['não'])).toBe('wrong');
  });

  it('finds the verb under the pronouns hanging on it', () => {
    expect(splitClitics('ajudá-lo')).toEqual({ verb: 'ajudar', pronouns: ['lo'] });
    expect(splitClitics('vê-la')).toEqual({ verb: 'ver', pronouns: ['la'] });
    expect(splitClitics('abri-los')).toEqual({ verb: 'abrir', pronouns: ['los'] });
    expect(splitClitics('Diga-me')).toEqual({ verb: 'diga', pronouns: ['me'] });
    expect(splitClitics('guarda-chuva')).toBeUndefined();
    expect(splitClitics('casa')).toBeUndefined();
    expect(m.bare?.('ajudá-lo')).toBe('ajudar');
  });
});

describe('form tables', () => {
  it('names forms in plain words', () => {
    expect(slotLabel('pt', 'pres_1s')).toBe('eu · now');
    expect(slotLabel('pt', 'part_ms')).toBe('participle: done');
    expect(slotLabel('ru', 'pl_gen')).toBe('many · of, without, none (genitive)');
    expect(slotLabel('zh', 'x')).toBe('');
  });

  it('drills only forms that have a name', () => {
    for (const lang of ['pt', 'ru']) {
      expect(drillSlots(lang).length).toBeGreaterThan(5);
      for (const s of drillSlots(lang)) expect(slotLabel(lang, s), s).not.toBe('');
    }
    expect(formTables('pt').length).toBeGreaterThan(5);
    expect(formTables('ru')).toHaveLength(1);
    expect(singleForms('ru')).toEqual([]);
  });

  it('knows which forms English can’t tell apart', () => {
    expect(sameInEnglish('pt', 'pret_1s', 'impf_1s')).toBe(true);
    expect(sameInEnglish('pt', 'impf_1s', 'pret_1s')).toBe(true);
    expect(sameInEnglish('pt', 'pret_1s', 'impf_3s')).toBe(false);
    expect(sameInEnglish('pt', 'pres_1s', 'pret_1s')).toBe(false);
    expect(sameInEnglish('ru', 'sg_gen', 'sg_acc')).toBe(false);
  });

  it('leaves diminutives and superlatives out of drills', () => {
    expect(['casinha', 'muitíssimo', 'carrão'].every((w) => isDerived('pt', w))).toBe(true);
    expect(['mão', 'boa', 'nova'].some((w) => isDerived('pt', w))).toBe(false);
  });
});
