import { describe, expect, it } from 'vitest';
import { placeValueMatSize } from '../../components/math/matSize';
import type { Rect } from '../engine/layoutObjects';
import { AREAS_TRAYLESS, AREAS_WITH_TRAY } from '../engine/realAreas.fixture';
import { createRng } from '../engine/rng';
import { BLOCKS_ABOVE, compareLayout, pairBlock } from './layout';
import { sizeFactors } from './View';

const rectsOverlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('compareLayout', () => {
  // сцена для трьох видів екрана (див. frameMath): wide має ділянку Kubika внизу ліворуч, phone — смугу кісточок угорі
  const scenes = [
    { name: 'wide', area: { w: 1180, h: 420 }, reserved: [{ x: 0, y: 296, w: 313, h: 124 }] },
    { name: 'portrait', area: { w: 390, h: 390 }, reserved: [] },
    { name: 'tablet', area: { w: 768, h: 768 }, reserved: [] },
    { name: 'phone', area: { w: 716, h: 340 }, reserved: [{ x: 0, y: 0, w: 716, h: 46 }] },
  ];
  const pairsOfCounts: [number, number][] = [[0, 3], [10, 0], [7, 3], [1, 10], [6, 6], [10, 10], [4, 2]];

  it('предмети купок: у межах своєї картки, не перекриваються, не лізуть у ділянку Kubika, однакового розміру без підступу', () => {
    for (const s of scenes) {
      for (const counts of pairsOfCounts) {
        const layout = compareLayout(s.area, s.reserved, counts, [1, 1], createRng(7));
        expect(layout.sizes[0], `${s.name} ${counts}`).toBe(layout.sizes[1]);
        for (const side of [0, 1] as const) {
          const card = layout.cards[side];
          const boxes = layout.piles[side].map((p) => ({ x: p.x, y: p.y, w: layout.sizes[side], h: layout.sizes[side] }));
          expect(boxes).toHaveLength(counts[side]);
          boxes.forEach((b, i) => {
            expect(b.x, `${s.name} ${counts} ліво`).toBeGreaterThanOrEqual(card.x);
            expect(b.y, `${s.name} ${counts} верх`).toBeGreaterThanOrEqual(card.y);
            expect(b.x + b.w, `${s.name} ${counts} право`).toBeLessThanOrEqual(card.x + card.w);
            expect(b.y + b.h, `${s.name} ${counts} низ`).toBeLessThanOrEqual(card.y + card.h);
            for (const z of s.reserved) expect(rectsOverlap(b, z), `${s.name} ${counts} Kubik`).toBe(false);
            for (let j = i + 1; j < boxes.length; j++) expect(rectsOverlap(b, boxes[j]!), `${s.name} ${counts} перекриття`).toBe(false);
          });
        }
        expect(rectsOverlap(layout.cards[0], layout.cards[1])).toBe(false);
      }
    }
  });

  it('предмети не заходять на тваринок своєї картки', () => {
    for (const s of scenes) {
      const layout = compareLayout(s.area, s.reserved, [10, 10], [1, 1], createRng(3));
      for (const side of [0, 1] as const) {
        for (const p of layout.piles[side]) {
          expect(rectsOverlap({ x: p.x, y: p.y, w: layout.sizes[side], h: layout.sizes[side] }, layout.animals[side]), s.name).toBe(false);
        }
      }
    }
  });

  it('підступ: на меншій купці предмети більші', () => {
    for (const s of scenes) {
      const layout = compareLayout(s.area, s.reserved, [3, 7], sizeFactors(0), createRng(5));
      expect(layout.sizes[0], s.name).toBeGreaterThan(layout.sizes[1]);
      const flipped = compareLayout(s.area, s.reserved, [7, 3], sizeFactors(1), createRng(5));
      expect(flipped.sizes[1], s.name).toBeGreaterThan(flipped.sizes[0]);
    }
  });

  it('пари шикуються п’ятірками вздовж проміжку, дзеркально; зайві — в кінці, без пари навпроти', () => {
    const upper = { x: 100, y: 0, w: 400, h: 200 };
    const lower = { x: 100, y: 230, w: 400, h: 200 };
    const stacked = pairBlock([upper, lower], [7, 6], 60, true);
    expect(stacked.size).toBe(60);
    expect(new Set(stacked.a.slice(0, 5).map((p) => p.y))).toEqual(new Set([140])); // перша лінія — біля нижнього краю верхньої картки
    expect(new Set(stacked.b.slice(0, 5).map((p) => p.y))).toEqual(new Set([230])); // і біля верхнього краю нижньої
    expect(stacked.a.slice(5).map((p) => p.y)).toEqual([74, 74]);
    expect(stacked.a.slice(0, 6).map((p) => p.x)).toEqual(stacked.b.map((p) => p.x));
    expect(Math.max(...stacked.b.map((p) => p.x + 60))).toBeLessThanOrEqual(478); // кут під значок вільний
    const left = { x: 0, y: 100, w: 300, h: 330 };
    const right = { x: 340, y: 100, w: 300, h: 330 };
    const beside = pairBlock([left, right], [2, 6], 60, false);
    expect(new Set(beside.a.map((p) => p.x))).toEqual(new Set([240]));
    expect(new Set(beside.b.slice(0, 5).map((p) => p.x))).toEqual(new Set([340]));
    expect(beside.b[5]!.x).toBe(406);
    expect(pairBlock([left, right], [0, 0], 60, false)).toEqual({ size: 60, a: [], b: [] });
  });

  it('детермінована: те саме зерно — та сама розкладка', () => {
    const a = compareLayout(scenes[0]!.area, scenes[0]!.reserved, [6, 4], [1, 1], createRng(11));
    const b = compareLayout(scenes[0]!.area, scenes[0]!.reserved, [6, 4], [1, 1], createRng(11));
    expect(a).toEqual(b);
  });
});

describe.each([...AREAS_WITH_TRAY, ...AREAS_TRAYLESS])('картки на справжній дошці: $name', ({ area, reserved }) => {
  const apart = (a: Rect, b: Rect): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  const within = (a: Rect, b: Rect): boolean => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  const board: Rect = { x: 0, y: 0, ...area };
  /** Значок «спробуй ще» (StateBadge: 44 px, виступає на 14 px над правим верхнім кутом). */
  const badgeOn = (card: Rect): Rect => ({ x: card.x + card.w - 30, y: card.y - 14, w: 44, h: 44 });

  it('двоцифрові числа: мат розрядів — у своїй картці, не на тваринці; картки не накривають одна одну', () => {
    for (const counts of [[34, 43], [21, 99], [57, 75], [99, 98], [20, 21]] as const) {
      const l = compareLayout(area, reserved, counts, [1, 1], createRng(5));
      expect(l.mat, `${counts}`).not.toBeNull();
      const size = placeValueMatSize(l.mat!.cell, l.mat!);
      expect(apart(l.cards[0], l.cards[1])).toBe(true);
      for (const side of [0, 1] as const) {
        const where = `${counts} картка ${side}`;
        expect(within(l.cards[side], board), where).toBe(true);
        for (const r of reserved) expect(apart(l.cards[side], r), where).toBe(true);
        expect(within(l.animals[side], l.cards[side]), where).toBe(true);
        expect(within(l.regions[side], l.cards[side]), where).toBe(true);
        expect(apart(l.animals[side], l.regions[side]), where).toBe(true);
        expect(size.w, where).toBeLessThanOrEqual(l.regions[side].w);
        expect(size.h, where).toBeLessThanOrEqual(l.regions[side].h);
      }
    }
  });

  it('купки до 20 предметів: кожен — у своїй картці й не лежить на іншому', () => {
    for (const counts of [[1, 5], [7, 9], [10, 10], [14, 17], [BLOCKS_ABOVE, 18]] as const) {
      const l = compareLayout(area, reserved, counts, [1, 1], createRng(11));
      expect(l.mat, `${counts}`).toBeNull();
      for (const side of [0, 1] as const) {
        const boxes = l.piles[side].map((p): Rect => ({ ...p, w: l.sizes[side], h: l.sizes[side] }));
        expect(boxes, `${counts}`).toHaveLength(counts[side]);
        boxes.forEach((b, i) => {
          expect(within(b, l.cards[side]), `${counts} картка ${side}, предмет ${i}`).toBe(true);
          if (counts[side] <= 10) expect(apart(b, badgeOn(l.cards[side])), `${counts} картка ${side}, предмет ${i} на значку`).toBe(true);
          for (const o of boxes.slice(i + 1)) expect(apart(b, o), `${counts} картка ${side}, предмет ${i}`).toBe(true);
        });
      }
    }
  });

  it('пари: кожен предмет — у картці свого господаря, не на тваринці й не на іншому; пара — точно навпроти', () => {
    for (const counts of [[0, 3], [1, 5], [6, 4], [9, 10], [10, 0], [10, 10]] as const) {
      const l = compareLayout(area, reserved, counts, [1, 1], createRng(9));
      const boxes = ([0, 1] as const).map((side) => l.paired[side].map((p): Rect => ({ ...p, w: l.pairSize, h: l.pairSize })));
      expect(l.pairSize, `${counts}`).toBeGreaterThanOrEqual(18);
      for (const side of [0, 1] as const) {
        expect(boxes[side], `${counts}`).toHaveLength(counts[side]);
        boxes[side]!.forEach((b, i) => {
          const where = `${counts} картка ${side}, предмет ${i}`;
          expect(within(b, l.cards[side]), where).toBe(true);
          expect(apart(b, l.animals[side]), where).toBe(true);
          expect(apart(b, badgeOn(l.cards[side])), where).toBe(true);
          for (const o of boxes[side]!.slice(i + 1)) expect(apart(b, o), where).toBe(true);
        });
      }
      const stacked = l.cards[0].x === l.cards[1].x;
      for (let i = 0; i < Math.min(...counts); i++) {
        const [a, b] = [l.paired[0][i]!, l.paired[1][i]!];
        expect(stacked ? a.x : a.y, `${counts} пара ${i}`).toBe(stacked ? b.x : b.y);
      }
    }
  });
});
