// Лише для тестів: цифра, написана дитячою рукою, — нахил, стиск, плавні викривлення, тремтіння, недописані кінці, з'їхала друга лінія.
import { createRng, type Rng } from '../games/engine/rng';
import { PATHS, type Digit, type Line, type Pt } from './strokes';

/** `rough` — наскільки рука невправна: 1 — звичайна дитяча, 1,5 — дуже крива. */
export function childDigit(digit: Digit, seed: number, rough = 1): Pt[][] {
  return childHand(PATHS[digit], createRng(seed * 977 + digit), rough);
}

export function childHand(lines: readonly Line[], rng: Rng, rough: number): Pt[][] {
  const off = (max: number) => (rng.next() * 2 - 1) * max;
  const turn = off(0.21 * rough);
  const lean = off(0.28 * rough);
  const wide = Math.exp(off(0.36 * rough));
  const size = 0.6 + rng.next() * 0.8;
  const shake = 0.9 * rough * rng.next();
  const waves = [0, 1, 2].map(() => ({ kx: off(0.045), ky: off(0.045), at: rng.next() * Math.PI * 2, dx: off(5.5 * rough), dy: off(5.5 * rough) }));
  return lines.map((line, i) => {
    const slip: Pt = i > 0 ? [off(6 * rough), off(6 * rough)] : [0, 0];
    const head = Math.floor(line.length * rng.next() * 0.07 * rough);
    const tail = Math.floor(line.length * rng.next() * 0.09 * rough);
    let [jx, jy] = [0, 0];
    return line.slice(head, line.length - tail).map(([px, py]): Pt => {
      let x = px - 50 + slip[0];
      let y = py - 70 + slip[1];
      for (const w of waves) {
        const s = Math.sin(w.kx * x + w.ky * y + w.at);
        x += w.dx * s;
        y += w.dy * s;
      }
      jx = jx * 0.7 + off(shake);
      jy = jy * 0.7 + off(shake);
      x = (x + jx) * wide - (y + jy) * lean;
      y += jy;
      return [size * (x * Math.cos(turn) - y * Math.sin(turn)) + 50, size * (x * Math.sin(turn) + y * Math.cos(turn)) + 70];
    });
  });
}

/** Та сама цифра, написана дзеркально. */
export const inMirror = (lines: readonly Line[]): Pt[][] => lines.map((line) => line.map(([x, y]): Pt => [100 - x, y]));
