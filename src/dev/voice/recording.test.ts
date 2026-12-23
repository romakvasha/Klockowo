import { describe, expect, it } from 'vitest';
import { numberWords } from '../../speech/numberWords';
import type { Heard } from './journey';
import { contexts, coreFiles, playCounts, takes, unusedKeys, usefulKeys } from './recording';

const HEARD: Heard = new Map([
  ['Brawo! Pięć dodać trzy równa się osiem.', 6],
  ['Policz rybki. Dotykaj po kolei. Ile jest rybek?', 9],
  ['Daj misiowi pięć jabłek.', 2],
]);
const nothing = async (): Promise<void> => undefined;

describe('план запису (V10g)', () => {
  it('playCounts: скільки разів зазвучить кожен файл — разом із замінами за правилами', () => {
    const counts = playCounts('pl', { brawo: 'b', osiem: 'n8', 'dotykaj po kolei': 'd' }, HEARD);
    expect(Object.fromEntries(counts)).toEqual({ b: 6, n8: 6, d: 9 });
  });

  it('contexts: сусіди з найчутнішого висловлювання; одинокому реченню сусідів немає', async () => {
    const around = await contexts(HEARD, async (visit) => visit('Udało się! Pięć dodać trzy równa się osiem.'));
    expect(around.get('dotykaj po kolei')).toEqual({ before: 'Policz rybki.', after: 'Ile jest rybek?' });
    expect(around.get('pięć dodać trzy równa się osiem')).toEqual({ before: 'Brawo!', after: undefined });
    expect(around.has('daj misiowi pięć jabłek')).toBe(false);
  });

  it('takes: найчутніше — першим; свій контекст не чіпаємо; донор вартий стільки, скільки речень із його вирізок почують', async () => {
    const units = [
      { key: 'daj misiowi pięć jabłek', text: 'Daj misiowi pięć jabłek.' },
      { key: 'cztery dodać trzy równa się siedem', text: 'Cztery dodać trzy równa się siedem.', cuts: ['…dodać trzy…'] },
      { key: 'brawo', text: 'Brawo!', before: 'Hura!' },
      { key: 'ile jest rybek?', text: 'Ile jest rybek?' },
    ];
    const clips = { 'pięć…': ['x', 0, 1], '…równa się osiem': ['y', 1, 2] } as const;
    const plan = takes('pl', clips, units, HEARD, await contexts(HEARD, nothing));
    expect(plan.map((take) => [take.key, take.heard])).toEqual([['ile jest rybek?', 9], ['brawo', 6], ['cztery dodać trzy równa się siedem', 6], ['daj misiowi pięć jabłek', 2]]);
    expect(plan[0]).toMatchObject({ before: 'Policz rybki. Dotykaj po kolei.' });
    expect(plan[1]).toMatchObject({ before: 'Hura!' });
  });

  it('coreFiles: спершу числа 0–100, далі найчутніше, не більше за межу', () => {
    const numbers = Object.fromEntries(Array.from({ length: 101 }, (_, n) => [numberWords(n), `n${n}`]));
    const clips = { ...numbers, brawo: 'b', 'dotykaj po kolei': 'd', nieznane: 'x' };
    const core = coreFiles('pl', clips, HEARD, 103);
    expect(core.slice(0, 101)).toEqual(Array.from({ length: 101 }, (_, n) => `n${n}`));
    expect(core.slice(101)).toEqual(['b', 'd']);
    expect(coreFiles('pl', clips, HEARD, 5)).toHaveLength(5);
  });

  it('usefulKeys: саме речення й усе, чим його замінюють правила', async () => {
    const keys = await usefulKeys('pl', ['Pięć dodać trzy równa się osiem.', 'Brawo!']);
    expect([...keys]).toEqual(['pięć dodać trzy równa się osiem', 'pięć i trzy to osiem', 'pięć…', '…dodać trzy…', '…równa się osiem', 'osiem', 'brawo']);
  });

  it('unusedKeys: лишаються записи, які гра каже, з яких вирізає, і ряди чисел; решту можна прибрати', () => {
    const clips = { brawo: 'b', 'jeżyk ma dwa': 'old', 'pięć dodać dwa równa się siedem': 'sum', 'cztery, dwa': 'row' };
    const cuts = { '…dodać dwa…': ['sum', 0.5, 1.1] } as const;
    expect(unusedKeys('pl', clips, cuts, new Set(['brawo']))).toEqual(['jeżyk ma dwa']);
    expect(unusedKeys('pl', clips, {}, new Set(['brawo']))).toEqual(['jeżyk ma dwa', 'pięć dodać dwa równa się siedem']);
  });
});
