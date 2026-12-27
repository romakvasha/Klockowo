import { describe, expect, it } from 'vitest';
import { blockLine, matColumns, matFit, matMetrics, placeValueMatSize } from './matSize';

describe('мат «dziesiątki | jedności»', () => {
  it('ширина колонок не залежить від числа: під дев’ять стовпчиків і сітку 3 × 3', () => {
    for (const mini of [false, true]) {
      for (const cell of [4, 7, 10, 14, 22]) {
        const { gap, pad } = matMetrics(cell, mini);
        expect(matColumns(cell, mini)).toEqual({ tens: 9 * cell + 8 * gap + 2 * pad, ones: 3 * cell + 2 * gap + 2 * pad });
      }
    }
  });

  it('малий мат менший за повний з тими самими кубиками, а без цифр — ще нижчий', () => {
    for (const cell of [7, 10, 14]) {
      const full = placeValueMatSize(cell);
      const mini = placeValueMatSize(cell, { mini: true });
      const bare = placeValueMatSize(cell, { mini: true, digits: false });
      expect(mini.w).toBeLessThan(full.w);
      expect(mini.h).toBeLessThan(full.h);
      expect(bare.w).toBe(mini.w);
      expect(bare.h).toBeLessThan(mini.h);
    }
  });

  it('matFit: підібраний мат завжди вміщується в ділянку, а в більшій ділянці кубики не дрібніші', () => {
    let last = 0;
    for (let k = 0; k <= 40; k++) {
      const region = { w: 110 + k * 8, h: 70 + k * 6 };
      for (const digits of [true, false]) {
        const look = matFit(region, { digits });
        const size = placeValueMatSize(look.cell, look);
        const tag = `${region.w}×${region.h} → ${JSON.stringify(look)}`;
        expect(size.w, tag).toBeLessThanOrEqual(region.w);
        expect(size.h, tag).toBeLessThanOrEqual(region.h);
        if (!digits) {
          expect(look.digits, tag).toBe(false);
          if (look.mini) {
            expect(look.cell, tag).toBeGreaterThanOrEqual(last);
            last = look.cell;
          }
        }
      }
    }
  });

  it('велика ділянка — повний мат із написами й цифрами', () => {
    expect(matFit({ w: 600, h: 400 })).toEqual({ cell: 14, digits: true, mini: false });
  });

  it('контур блоків: 3 px у великих, у дрібних тонший, але не зникає', () => {
    expect(blockLine(22)).toBe(3);
    for (let cell = 4; cell < 18; cell++) {
      expect(blockLine(cell), `${cell}`).toBeGreaterThanOrEqual(1);
      expect(blockLine(cell), `${cell}`).toBeLessThanOrEqual(blockLine(cell + 1));
      expect(blockLine(cell), `${cell}`).toBeLessThan(cell / 3);
    }
  });
});
