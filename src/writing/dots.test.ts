import { describe, expect, it } from 'vitest';
import { DOTS, dotsAhead } from './dots';
import { DIGITS, PATHS, distance } from './strokes';

describe('крапки цифри', () => {
  it('не збиваються докупи й тримають усю форму', () => {
    for (const digit of DIGITS) {
      const dots = DOTS[digit].map(({ p }) => p);
      dots.forEach((a, i) => dots.slice(i + 1).forEach((b) => expect(distance(a, b), `${digit}`).toBeGreaterThanOrEqual(9)));
      for (const p of PATHS[digit].flat()) expect(Math.min(...dots.map((d) => distance(d, p))), `${digit}`).toBeLessThan(13);
    }
  });

  it('спершу видно всі, наступна — не під сонечком початку; пройдені зникають, остання лишається до кінця', () => {
    for (const digit of DIGITS) {
      PATHS[digit].forEach((line, stroke) => {
        const start = dotsAhead(digit, stroke, 0);
        if (stroke === 0) expect(start.dots).toHaveLength(DOTS[digit].length);
        expect(distance(start.next!, line[0]!), `${digit}`).toBeGreaterThan(13);
        let count = start.dots.length;
        for (let at = 1; at < line.length - 1; at++) {
          const { dots, next } = dotsAhead(digit, stroke, at);
          expect(dots.length).toBeLessThanOrEqual(count);
          expect(next, `${digit} ${stroke} ${at}`).not.toBeNull();
          expect(dots).toContain(next);
          count = dots.length;
        }
      });
    }
  });

  it('перехрестя вісімки й замкнений нуль: крапка — одна на обидва проходи', () => {
    expect(DOTS[8].some(({ passes }) => passes.length === 2 && passes[1]![1] - passes[0]![1] > 40)).toBe(true);
    expect(DOTS[0][0]!.passes.map(([, at]) => at)).toEqual([0, PATHS[0][0]!.length - 1]);
  });
});
