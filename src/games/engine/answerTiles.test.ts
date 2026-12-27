import { describe, expect, it } from 'vitest';
import { answerTiles, nearby, slips } from './answerTiles';
import { createRng } from './rng';

const SEEDS = 3000;
/** Частки місць правильної відповіді (ліворуч, посередині, праворуч) за багатьма зернами. */
function places(make: (seed: number) => { answer: number; tiles: number[] }): number[] {
  const count = [0, 0, 0];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { answer, tiles } = make(seed);
    count[tiles.indexOf(answer)]!++;
  }
  return count.map((n) => n / SEEDS);
}

describe('answerTiles', () => {
  it('три різні числа за зростанням у межах, серед них відповідь', () => {
    for (let answer = 1; answer <= 10; answer++) {
      for (let seed = 1; seed <= 40; seed++) {
        const rng = createRng(seed);
        const tiles = answerTiles(answer, slips(answer, 1, 2, rng), { min: 1, max: 10 }, rng);
        const tag = `${answer}#${seed}: ${tiles}`;
        expect(new Set(tiles).size, tag).toBe(3);
        expect(tiles, tag).toEqual([...tiles].sort((a, b) => a - b));
        expect(tiles, tag).toContain(answer);
        expect(tiles[0], tag).toBeGreaterThanOrEqual(1);
        expect(tiles[2], tag).toBeLessThanOrEqual(10);
      }
    }
  });

  it('місце відповіді не підказує: ліворуч, посередині й праворуч — однаково часто', () => {
    const plain = places((seed) => { const rng = createRng(seed); return { answer: 6, tiles: answerTiles(6, slips(6, 1, 2, rng), { min: 1, max: 10 }, rng) }; });
    for (const part of plain) expect(part).toBeCloseTo(1 / 3, 1);
    // обов'язкова плитка: 26 ↔ 62 (більша) і 62 ↔ 26 (менша) разом теж дають рівні місця
    const swapped = places((seed) => {
      const rng = createRng(seed);
      const [answer, must] = seed % 2 === 0 ? [26, 62] : [62, 26];
      return { answer, tiles: answerTiles(answer, slips(answer, 10, 1, rng), { min: 11, max: 99, must }, rng) };
    });
    for (const part of swapped) expect(part).toBeCloseTo(1 / 3, 1);
  });

  it('обов’язкова помилка — серед плиток завжди, коли вона в межах', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(answerTiles(7, [], { min: 1, max: 9, must: 2 }, createRng(seed))).toContain(2);
      expect(answerTiles(7, [], { min: 1, max: 9, must: 9 }, createRng(seed))).toContain(9);
      expect(answerTiles(7, [], { min: 1, max: 9, must: 12 }, createRng(seed))).not.toContain(12);
    }
  });

  it('важливіша помилка береться першою на своєму боці', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const tiles = answerTiles(20, [15, 27, 19, 21], { min: 0, max: 100 }, createRng(seed));
      expect([[15, 19, 20], [15, 20, 27], [20, 21, 27]]).toContainEqual(tiles);
    }
  });

  it('біля краю діапазону хибні беруться з другого боку', () => {
    expect(answerTiles(1, [], { min: 1, max: 10 }, createRng(4))).toEqual([1, 2, 3]);
    expect(answerTiles(10, [], { min: 1, max: 10 }, createRng(4))).toEqual([8, 9, 10]);
    expect(answerTiles(2, [], { min: 1, max: 3 }, createRng(4))).toEqual([1, 2, 3]);
  });

  it('extra: false — лише запропоновані числа', () => {
    for (let seed = 1; seed <= 50; seed++) expect(answerTiles(50, [30, 40, 60, 70], { min: 10, max: 100, extra: false }, createRng(seed)).every((n) => n % 10 === 0)).toBe(true);
  });
});

describe('slips і nearby', () => {
  it('slips: спершу дві помилки різного кроку по різні боки, далі дзеркальні', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const [a, b, c, d] = slips(50, 10, 1, createRng(seed)) as [number, number, number, number];
      expect(Math.abs(a - 50)).toBe(10);
      expect(Math.abs(b - 50)).toBe(1);
      expect(Math.sign(a - 50)).toBe(-Math.sign(b - 50));
      expect([c, d]).toEqual([100 - a, 100 - b]);
    }
  });

  it('nearby: найближчі першими', () => {
    expect(nearby(10, 1, 2)).toEqual([9, 11, 8, 12]);
    expect(nearby(50, 10, 1)).toEqual([40, 60]);
  });
});
