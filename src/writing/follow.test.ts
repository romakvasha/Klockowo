import { describe, expect, it } from 'vitest';
import { startTrace, traceDown, traceMove, traceShare, traceUp, type Guide, type Trace } from './follow';
import { DIGITS, PATHS, type Digit, type Pt } from './strokes';

const GUIDES: readonly Guide[] = ['road', 'dots'];

/** Веде палець шляхом цифри: `step` точок між подіями, `shake` — тремтіння руки, `lift` — відриває палець посеред кожної лінії. */
function write(trace: Trace, { step = 4, shake = 0, lift = false } = {}): void {
  let n = 0;
  const hand = (p: Pt): Pt => [p[0] + shake * Math.sin(++n * 2.4), p[1] + shake * Math.cos(n * 1.7)];
  for (const line of PATHS[trace.digit]) {
    let at = hand(line[0]!);
    traceDown(trace, at);
    for (let i = step; i < line.length + step; i += step) {
      const to = hand(line[Math.min(line.length - 1, i)]!);
      traceMove(trace, at, to);
      at = to;
      if (lift && i >= line.length / 2 && i < line.length / 2 + step) {
        traceUp(trace);
        traceDown(trace, at);
      }
    }
    traceUp(trace);
  }
}

describe('ведення пальцем', () => {
  it('кожну цифру можна дописати: рівно, швидко, тремтячою рукою, з відривом пальця', () => {
    for (const digit of DIGITS) {
      for (const guide of GUIDES) {
        for (const way of [{}, { step: 12 }, { shake: 6 }, { lift: true }, { step: 9, shake: 5, lift: true }]) {
          const trace = startTrace(digit, guide);
          write(trace, way);
          expect(trace.done, `${digit} ${guide} ${JSON.stringify(way)}`).toBe(true);
          expect(traceShare(trace)).toBe(1);
        }
      }
    }
  });

  it('замість ведення — дотики вздовж доріжки', () => {
    for (const digit of DIGITS) {
      const trace = startTrace(digit, 'road');
      for (const line of PATHS[digit]) for (let i = 0; i < line.length + 9; i += 9) traceDown(trace, line[Math.min(line.length - 1, i)]!);
      expect(trace.done, `${digit}`).toBe(true);
    }
  });

  it('лапка не перестрибує: дотик у кінці, посередині чи збоку нічого не пише', () => {
    for (const digit of DIGITS) {
      const line = PATHS[digit][0]!;
      for (const p of [line[Math.floor(line.length / 2)]!, [150, 150] as Pt, [-40, 0] as Pt]) {
        const trace = startTrace(digit, 'road');
        const { steps } = traceDown(trace, p);
        if (Math.hypot(p[0] - line[0]![0], p[1] - line[0]![1]) > 32) expect([steps, trace.at], `${digit} ${p.join()}`).toEqual([0, 0]);
        expect(trace.done).toBe(false);
      }
    }
  });

  it('на перехресті вісімки лапка йде своїм шляхом, а не зрізає петлю', () => {
    const line = PATHS[8][0]!;
    const trace = startTrace(8, 'road');
    const cross = line.findIndex((p, i) => i > 20 && Math.hypot(p[0] - 50, p[1] - 66) < 3);
    let from = line[0]!;
    traceDown(trace, from);
    for (let i = 4; i <= cross; i += 4) {
      traceMove(trace, from, line[i]!);
      from = line[i]!;
    }
    const before = trace.at;
    traceMove(trace, from, line[line.length - 8]!); // палець пішов одразу вгору, другою половиною петлі
    expect(trace.at - before).toBeLessThan(20);
    expect(trace.done).toBe(false);
  });

  it('палець збоку — лапка чекає; повернувся — іде далі з того самого місця', () => {
    const line = PATHS[1][0]!;
    const trace = startTrace(1, 'dots');
    traceDown(trace, line[0]!);
    traceMove(trace, line[0]!, line[12]!);
    const at = trace.at;
    traceMove(trace, line[12]!, [line[12]![0] - 60, line[12]![1] - 50]);
    expect(trace.at).toBeLessThanOrEqual(at + 6);
    expect(trace.off).toBe(true);
    traceMove(trace, [line[12]![0] - 60, line[12]![1] - 50], line[trace.at + 5]!);
    expect(trace.at).toBeGreaterThanOrEqual(at);
  });

  it('назад лапка не йде, частка лише росте від 0 до 1', () => {
    for (const digit of DIGITS) {
      const trace = startTrace(digit, 'road');
      let last = traceShare(trace);
      expect(last).toBe(0);
      for (const line of PATHS[digit]) {
        traceDown(trace, line[0]!);
        for (let i = 5; i < line.length + 5; i += 5) {
          const p = line[Math.min(line.length - 1, i)]!;
          traceMove(trace, line[i - 5]!, p);
          traceMove(trace, p, line[Math.max(0, i - 12)]!); // і назад
          expect(traceShare(trace)).toBeGreaterThanOrEqual(last);
          last = traceShare(trace);
          traceDown(trace, p);
        }
        traceUp(trace);
      }
    }
  });

  it('по крапках лишається власна лінія дитини, на доріжці — ні', () => {
    for (const digit of [1, 5, 8] as Digit[]) {
      const own = startTrace(digit, 'dots');
      write(own, { shake: 4 });
      expect(own.lines).toHaveLength(PATHS[digit].length);
      for (const line of own.lines) expect(line.length).toBeGreaterThan(8);
      const road = startTrace(digit, 'road');
      write(road);
      expect(road.lines).toEqual([]);
    }
  });
});
