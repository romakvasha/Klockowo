import { describe, expect, it } from 'vitest';
import { crossed } from './cross';

const cell = { left: 100, right: 300 };
const trail = (...xs: number[]) => xs.map((clientX) => ({ clientX, clientY: 50 }));

describe('crossed — лінія, почата на межі двох клітинок', () => {
  it('почали біля правого краю й пішли вправо — вона сусідня', () => {
    expect(crossed(trail(290, 298, 310, 330), cell)).toBe(true);
    expect(crossed(trail(110, 102, 90, 70), cell)).toBe(true);
  });

  it('палець лише трохи виступив за край — пише далі тут', () => {
    expect(crossed(trail(290, 310, 320), cell)).toBe(false);
    expect(crossed(trail(290, 280), cell)).toBe(false);
  });

  it('довга лінія цієї клітинки лишається її, хоч і виїхала за край', () => {
    expect(crossed(trail(290, 240, 200, 290, 340), cell)).toBe(false);
    expect(crossed(trail(150, 200, 330), cell)).toBe(false);
  });

  it('порожній слід — нічого', () => {
    expect(crossed([], cell)).toBe(false);
  });
});
