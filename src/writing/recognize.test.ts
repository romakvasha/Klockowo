import { describe, expect, it } from 'vitest';
import { createRng } from '../games/engine/rng';
import { childDigit, inMirror } from './childHand.fixture';
import { readDigit, type Reading } from './recognize';
import { DIGITS, PATHS, type Digit, type Line, type Pt } from './strokes';

const TRIES = 60;
const MIRRORABLE = DIGITS.filter((digit) => digit !== 0 && digit !== 8);

/** Яка частка спроб дала `reading`. */
const share = (digits: readonly Digit[], reading: Reading, write: (digit: Digit, seed: number) => readonly Line[], want: (digit: Digit, seed: number) => Digit = (d) => d): number => {
  let hits = 0;
  for (const digit of digits) for (let seed = 1; seed <= TRIES; seed++) if (readDigit(write(digit, seed), want(digit, seed)).is === reading) hits++;
  return hits / (digits.length * TRIES);
};

describe('упізнавання написаної цифри', () => {
  it('рівна шкільна цифра — завжди', () => {
    for (const digit of DIGITS) expect(readDigit(PATHS[digit], digit), `${digit}`).toEqual({ is: 'ok', seen: digit });
  });

  it('дитяча рука — майже завжди; дуже крива — здебільшого', () => {
    expect(share(DIGITS, 'ok', (digit, seed) => childDigit(digit, seed))).toBeGreaterThan(0.95);
    expect(share(DIGITS, 'ok', (digit, seed) => childDigit(digit, seed, 1.5))).toBeGreaterThan(0.88);
  });

  it('розмір, місце на дошці, напрям і порядок рухів не важать', () => {
    for (const digit of DIGITS) {
      const small = PATHS[digit].map((line) => line.map(([x, y]): Pt => [x * 0.35 + 190, y * 0.35 - 60]));
      const backwards = [...PATHS[digit]].reverse().map((line) => [...line].reverse());
      expect([readDigit(small, digit).is, readDigit(backwards, digit).is], `${digit}`).toEqual(['ok', 'ok']);
    }
  });

  it('іншу цифру за потрібну не приймає — каже, яка це', () => {
    const other = (digit: Digit, seed: number) => ((digit + 1 + (seed % 9)) % 10) as Digit;
    expect(share(DIGITS, 'ok', (digit, seed) => childDigit(digit, seed), other)).toBeLessThan(0.05);
    for (const digit of DIGITS) expect(readDigit(PATHS[digit], other(digit, 4)), `${digit}`).toEqual({ is: 'other', seen: digit });
    expect(readDigit(inMirror(PATHS[3]), 5), 'дзеркальна трійка замість п\'ятірки').toEqual({ is: 'other', seen: 3 });
  });

  it('дзеркальну цифру помічає', () => {
    expect(share(MIRRORABLE, 'mirror', (digit, seed) => inMirror(childDigit(digit, seed)))).toBeGreaterThan(0.9);
    expect(share(MIRRORABLE, 'ok', (digit, seed) => inMirror(childDigit(digit, seed)))).toBeLessThan(0.05);
  });

  it('каракулі, цятка, рисочка й порожня дошка — не цифра', () => {
    const rng = createRng(5);
    const scribble = (): Line[] => [Array.from({ length: 8 }, (): Pt => [rng.next() * 100, rng.next() * 140])
      .flatMap((p, i, all) => (i === 0 ? [p] : Array.from({ length: 12 }, (_, k): Pt => [all[i - 1]![0] + ((p[0] - all[i - 1]![0]) * (k + 1)) / 12, all[i - 1]![1] + ((p[1] - all[i - 1]![1]) * (k + 1)) / 12])))];
    let taken = 0;
    for (let i = 0; i < 300; i++) if (readDigit(scribble(), (i % 10) as Digit).is === 'ok') taken++;
    expect(taken / 300).toBeLessThan(0.08);
    const flat: Line = Array.from({ length: 30 }, (_, i): Pt => [10 + i * 2.7, 70]);
    for (const digit of DIGITS) {
      for (const nothing of [[], [[[40, 40]]], [flat]] as Line[][]) expect(readDigit(nothing, digit), `${digit}`).toEqual({ is: 'unclear', seen: null });
    }
  });
});
