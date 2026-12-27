import { describe, expect, it } from 'vitest';
import { contrast } from '../styles/contrast';
import { INKS, INK_LOOK, isInk, nextInk } from './ink';

describe('чим писати', () => {
  it('кнопка перебирає всі «фарби» й вертається до першої', () => {
    const round = INKS.map((_, i) => INKS.slice(0, i + 1).reduce((ink) => nextInk(ink), INKS[0]!));
    expect(new Set(round).size).toBe(INKS.length);
    expect(round.at(-1)).toBe(INKS[0]);
    expect([isInk('chalk'), isInk('gold'), isInk(null)]).toEqual([true, false, false]);
  });

  it('крапки й край доріжки видно на своїй дошці — ≥ 3 : 1 (WCAG, графіка)', () => {
    for (const ink of INKS) {
      const { board, form, rim, dot } = INK_LOOK[ink];
      expect(contrast(dot, board), `крапки: ${ink}`).toBeGreaterThanOrEqual(3);
      expect(Math.max(contrast(rim, board), contrast(rim, form)), `край доріжки: ${ink}`).toBeGreaterThanOrEqual(3);
    }
  });
});
