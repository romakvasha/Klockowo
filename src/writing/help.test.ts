import { describe, expect, it } from 'vitest';
import { chooseHelp, helpLevel, isNewStep, levelAfter, moreHelp, WRITE_HELPS, type WriteLevel } from './help';

const LEVELS: readonly WriteLevel[] = [0, 1, 2, 3];

describe('скільки допомоги дає дошка', () => {
  it('нову цифру — по готовій формі, знайому — самостійніше, але не далі, ніж дозволяє місце в програмі', () => {
    expect(LEVELS.map((level) => chooseHelp(level, 'road'))).toEqual(['road', 'road', 'road', 'road']);
    expect(LEVELS.map((level) => chooseHelp(level, 'dots'))).toEqual(['road', 'dots', 'dots', 'dots']);
    expect(LEVELS.map((level) => chooseHelp(level, 'start'))).toEqual(['dots', 'dots', 'start', 'start']);
    expect(LEVELS.map((level) => chooseHelp(level, 'alone'))).toEqual(['start', 'start', 'start', 'alone']);
  });

  it('вийшло — наступного разу на крок самостійніше; рівень не падає від легшого завдання', () => {
    expect(levelAfter(0, 'road', 'road')).toBe(1);
    expect(levelAfter(1, 'dots', 'dots')).toBe(2);
    expect(levelAfter(2, 'start', 'start')).toBe(3);
    expect(levelAfter(3, 'alone', 'alone')).toBe(3);
    expect(levelAfter(3, 'road', 'road')).toBe(3);
  });

  it('довелося допомогти — наступного разу знову там, де не вийшло', () => {
    expect(moreHelp('alone', 1)).toBe('start');
    expect(moreHelp('alone', 2)).toBe('dots');
    expect(moreHelp('start', 1)).toBe('start');
    expect(moreHelp('dots', 5)).toBe('dots');
    expect(levelAfter(3, 'alone', 'dots')).toBe(2);
    expect(levelAfter(3, 'alone', 'start')).toBe(3);
  });

  it('показ — лише коли так цю цифру ще не писали', () => {
    for (const help of WRITE_HELPS) {
      for (const level of LEVELS) expect(isNewStep(level, help)).toBe(level <= helpLevel(help));
      const after = levelAfter(helpLevel(help), help, help);
      if (help !== 'alone') expect(isNewStep(after, help), help).toBe(false);
    }
  });
});
