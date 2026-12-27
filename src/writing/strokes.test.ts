import { describe, expect, it } from 'vitest';
import { DIGITS, DIGIT_BOX, PATHS, STEP, distance, isDigit, lengthOf, pack, unpack, walk, type Digit, type Pt } from './strokes';

/** Куди спершу йде рука: різниця координат на перших 20 одиницях лінії. */
const heading = (digit: Digit, stroke = 0): Pt => {
  const line = PATHS[digit][stroke]!;
  return [line[10]![0] - line[0]![0], line[10]![1] - line[0]![1]];
};

describe('цифри як рухи руки', () => {
  it('шкільна кількість ліній: 4, 5 і 7 — двома рухами, решта — одним', () => {
    expect(DIGITS.map((digit) => PATHS[digit].length)).toEqual([1, 1, 1, 1, 2, 2, 1, 2, 1, 1]);
  });

  it('усі точки — в коробці цифри, крок рівний, кінці на місці', () => {
    for (const digit of DIGITS) {
      for (const line of PATHS[digit]) {
        for (const [x, y] of line) {
          expect(x >= 10 && x <= DIGIT_BOX.w - 10 && y >= 10 && y <= DIGIT_BOX.h - 10, `${digit}: ${x}, ${y}`).toBe(true);
        }
        for (let i = 1; i < line.length; i++) expect(distance(line[i - 1]!, line[i]!)).toBeLessThanOrEqual(STEP + 0.01);
        expect(lengthOf(line)).toBeGreaterThan(30);
      }
    }
  });

  it('напрям — як у школі (українська методичка 2018 і польські плакати «z kierunkiem pisania»)', () => {
    const left = (digit: Digit, stroke?: number) => expect(heading(digit, stroke)[0], `${digit}`).toBeLessThan(-4);
    const right = (digit: Digit, stroke?: number) => expect(heading(digit, stroke)[0], `${digit}`).toBeGreaterThan(4);
    const down = (digit: Digit, stroke?: number) => expect(heading(digit, stroke)[1], `${digit}`).toBeGreaterThan(10);
    left(0); // овал — справа вгорі, ліворуч і вниз
    right(1); // спершу паличка навскіс угору
    expect(heading(1)[1]).toBeLessThan(-10);
    right(2);
    right(3);
    down(4); // навскіс униз і праворуч, тоді довга лінія згори вниз
    down(4, 1);
    down(5); // униз і «животик», а дашок — останнім
    right(5, 1);
    left(6); // згори праворуч, ліворуч і вниз
    right(7);
    right(7, 1);
    left(8);
    expect(heading(9)[1]).toBeLessThan(-10); // кружечок від правого краю вгору й ліворуч
  });

  it('isDigit — лише цілі 0–9', () => {
    expect([0, 9, 10, -1, 2.5, '3', null].map(isDigit)).toEqual([true, true, false, false, false, false, false]);
  });
});

describe('збереження написаного', () => {
  it('pack → unpack: та сама форма з точністю до 3 одиниць, і невелика', () => {
    for (const digit of DIGITS) {
      const packed = pack(PATHS[digit]);
      expect(JSON.stringify(packed).length, `${digit}`).toBeLessThan(900);
      const back = unpack(packed);
      expect(back).toHaveLength(PATHS[digit].length);
      PATHS[digit].forEach((line, k) => {
        for (const p of line) expect(Math.min(...back[k]!.map((q) => distance(p, q)))).toBeLessThan(3);
      });
    }
  });

  it('безмежна закарлючка обрізається; порожні лінії зникають', () => {
    const wild = Array.from({ length: 40 }, (_, k): Pt[] => Array.from({ length: 500 }, (__, i): Pt => [i % 100, (i * 7 + k) % 140]));
    const packed = pack([[], ...wild]);
    expect(packed).toHaveLength(8);
    for (const line of packed) expect(line.length).toBeLessThanOrEqual(182);
    expect(pack([[]])).toEqual([]);
  });

  it('walk: рівні кроки; одна точка — теж лінія', () => {
    expect(walk([[0, 0], [10, 0]], 5).map(({ x }) => x)).toEqual([0, 5, 10]);
    expect(walk([[3, 4]], 5)).toEqual([{ x: 3, y: 4, a: 0 }]);
  });
});
