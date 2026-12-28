import { describe, expect, it } from 'vitest';
import type { GameDef, TaskBase } from '../games/engine/types';
import type { WriteLevel } from './help';
import type { Line } from './strokes';
import { digitsOf, helpFor, numberOf, pickNumber, sideBySide, writableNumbers, writesAnswer } from './written';

const task = {} as TaskBase;
const game = (answer: number, more: Partial<GameDef> = {}) => ({ kind: 'choice', answer: () => answer, ...more }) as GameDef;

describe('число цифрами', () => {
  it('0–9 — одна цифра, 10–99 — десятки й одиниці, решту не пишуть', () => {
    expect([0, 7, 10, 47, 99].map(digitsOf)).toEqual([[0], [7], [1, 0], [4, 7], [9, 9]]);
    expect([100, -1, 2.5, Number.NaN].map(digitsOf)).toEqual([null, null, null, null]);
    for (let n = 0; n < 100; n++) expect(numberOf(digitsOf(n)!)).toBe(n);
  });

  it('двоцифрове — лише там, де програма це дозволяє; одна цифра там — крайній випадок', () => {
    expect(writableNumbers(game(15), task)).toEqual([]);
    expect(writableNumbers(game(15), task, true)).toEqual([[1, 5]]);
    expect(writableNumbers(game(100), task, true)).toEqual([]);
    expect(writableNumbers(game(3, { recordsAnswer: false }), task, true)).toEqual([]);
    const pairs = game(0, { writes: () => [8, 12, 35] });
    expect(pickNumber(pairs, task, () => 0)?.digits).toEqual([8]);
    expect(pickNumber(pairs, task, () => 0, true)?.digits).toEqual([1, 2]);
    expect(pickNumber(pairs, task, (digit) => (digit < 3 ? 4 : 1), true)?.digits).toEqual([3, 5]);
    expect(pickNumber(game(8), task, () => 0, true)?.digits).toEqual([8]);
  });

  it('допомоги — стільки, скільки треба найменш знайомій цифрі', () => {
    const levels = (known: Record<number, WriteLevel>) => (digit: number) => known[digit] ?? 0;
    const plan = { digits: [1, 5], target: 'alone' } as const;
    expect(helpFor(plan, levels({ 1: 3, 5: 3 }))).toEqual({ help: 'alone', demo: false });
    expect(helpFor(plan, levels({ 1: 3, 5: 2 }))).toEqual({ help: 'start', demo: true });
    expect(helpFor(plan, levels({ 1: 3 }))).toEqual({ help: 'dots', demo: true });
  });

  it('замість плитки пишуть лише саму відповідь, лише без підказки й лише там, де є плитки', () => {
    const alone = { digits: [1, 5], help: 'alone' } as const;
    expect(writesAnswer(alone, game(15), task)).toBe(true);
    expect(writesAnswer(alone, game(51), task)).toBe(false);
    expect(writesAnswer({ ...alone, help: 'start' }, game(15), task)).toBe(false);
    expect(writesAnswer(alone, game(15, { kind: 'build' }), task)).toBe(false);
  });

  it('цифри з двох клітинок стають поруч, хоч де в клітинці їх написано', () => {
    const stick = (x: number): Line[] => [[[x, 10], [x, 120]]];
    const [first, second] = sideBySide([stick(80), stick(-30)]);
    expect(first).toEqual([[80, 10], [80, 120]]);
    expect(second).toEqual([[100, 10], [100, 120]]);
    expect(sideBySide([stick(40)])).toEqual(stick(40));
  });
});
