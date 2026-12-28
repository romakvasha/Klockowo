import { describe, expect, it } from 'vitest';
import { crownSample, emptyWriting, recordWriting, type WritingProgress } from '../store/writing';
import { ALBUM_ORDER, ENOUGH, bestSample, candidates, crownTurn, sameSample } from './album';
import { DIGITS, type Digit } from './strokes';

const DAY = '2026-12-28';
const write = (writing: WritingProgress, digit: Digit, x: number) =>
  recordWriting(writing, { digit, started: 'dots', done: 'dots', ink: 'paint', lines: [[x, 0, x, 9]], ms: 1 }, DAY);
const times = (n: number, digit: Digit = 7) => Array.from({ length: n }, (_, i) => i).reduce((all, i) => write(all, digit, i), emptyWriting());
const xs = (writing: WritingProgress, digit: Digit = 7) => candidates(writing.digits[digit]).map(({ lines }) => lines[0]![0]);

describe('альбом «Moje cyfry»', () => {
  it('у ньому всі десять цифр, кожна раз', () => {
    expect([...ALBUM_ORDER].sort()).toEqual([...DIGITS]);
  });

  it('на сторінці — остання цифра, а щойно є корона — вона', () => {
    let writing = times(3);
    expect(bestSample(undefined)).toBeNull();
    expect(bestSample(writing.digits[7])!.lines[0]![0]).toBe(2);
    writing = crownSample(writing, 7, writing.digits[7]!.samples[0]!);
    expect(bestSample(writing.digits[7])!.lines[0]![0]).toBe(0);
  });

  it('цифра з короною не губиться, коли дитина пише далі, і не повторюється', () => {
    let writing = times(3);
    writing = crownSample(writing, 7, writing.digits[7]!.samples[0]!);
    expect(xs(writing)).toEqual([0, 1, 2]);
    for (const x of [10, 11, 12, 13]) writing = write(writing, 7, x);
    expect(xs(writing)).toEqual([0, 10, 11, 12, 13]);
  });

  it('гра питає сама лише про щойно писану цифру, лише коли є з чого вибирати й лише раз', () => {
    expect(crownTurn(emptyWriting())).toBeNull();
    expect(crownTurn(times(ENOUGH - 1))).toBeNull();
    const enough = times(ENOUGH);
    expect(crownTurn(enough)).toBe(7);
    expect(crownTurn(write(enough, 2, 1))).toBeNull();
    expect(crownTurn(crownSample(enough, 7, enough.digits[7]!.samples[1]!))).toBeNull();
  });

  it('однакові зразки впізнаються й після збереження', () => {
    const sample = times(1).digits[7]!.samples[0]!;
    expect(sameSample(sample, JSON.parse(JSON.stringify(sample)))).toBe(true);
    expect(sameSample(sample, { ...sample, ink: 'chalk' })).toBe(false);
  });
});
