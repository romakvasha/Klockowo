import { describe, expect, it } from 'vitest';
import { ClipError, type SoundPiece } from './clipPlayer';
import { cutJoiner, joinSlices } from './cutSound';
import { wavOf } from './wav';
import { LEAD_S, soundRange, TAIL_S } from './webAudioPlayer';

const RATE = 8000;
/** Запис: тиша, а між парами часів (с) — рівний звук. */
function recording(seconds: number, ...sounds: [from: number, to: number][]): Float32Array {
  const data = new Float32Array(seconds * RATE);
  for (const [from, to] of sounds) data.fill(0.5, from * RATE, to * RATE);
  return data;
}
/** Де в готовому звуці чути, с (з точністю до 10 мс). */
function heard(out: Float32Array): [number, number][] {
  const spans: [number, number][] = [];
  let from = -1;
  for (let i = 0; i <= out.length; i++) {
    const loud = Math.abs(out[i] ?? 0) > 0.25;
    if (loud && from < 0) from = i;
    if (!loud && from >= 0) {
      spans.push([Math.round((100 * from) / RATE) / 100, Math.round((100 * i) / RATE) / 100]);
      from = -1;
    }
  }
  return spans;
}

describe('joinSlices: речення з вирізок одним звуком', () => {
  // «trzy» і «cztery» в одному записі, «pięć» — в іншому; тиша на початку різна
  const row = recording(2, [0.1, 0.5], [0.8, 1.2]);
  const last = recording(1, [0.3, 0.7]);

  it('паузи — точно від звуку до звуку, хоч би скільки тиші було у вирізках', () => {
    const out = joinSlices([{ data: row, cut: [-0.05, 0.6], gapMs: 200 }, { data: row, cut: [0.6, 1.3], gapMs: 300 }, { data: last, gapMs: 0 }], RATE);
    expect(heard(out)).toEqual([[0.02, 0.42], [0.62, 1.02], [1.32, 1.72]]);
    expect(out.length / RATE).toBeCloseTo(1.72 + TAIL_S, 2);
  });

  it('межі рахуються від першого звуку: інша тиша на початку mp3 нічого не зсуває', () => {
    const shifted = recording(2, [0.15, 0.55], [0.85, 1.25]);
    const cut = [0.6, 1.3] as const;
    expect(heard(joinSlices([{ data: shifted, cut, gapMs: 0 }], RATE))).toEqual(heard(joinSlices([{ data: row, cut, gapMs: 0 }], RATE)));
  });

  it('краї м’які: різ посеред звуку згасає довше, ніж звичайний', () => {
    const whole = joinSlices([{ data: row, cut: [0, 0.6], gapMs: 0 }], RATE);
    const mid = joinSlices([{ data: row, cut: [0, 0.3], gapMs: 0 }], RATE);
    expect(whole[0]).toBe(0);
    expect(Math.abs(mid.at(-1) ?? 1)).toBeLessThan(0.01);
    expect(Math.abs(mid[mid.length - Math.round(0.02 * RATE)] ?? 1)).toBeCloseTo(0.25, 1); // за 20 мс до кінця — уже половина гучності
    expect(Math.max(...mid)).toBeCloseTo(0.5);
  });

  it('вирізка на самому краю запису чи запис без звуку нічого не ламає', () => {
    const out = joinSlices([{ data: new Float32Array(RATE), cut: [0, 0.5], gapMs: 100 }, { data: last, cut: [0, 9], gapMs: 0 }], RATE);
    expect(out.every(Number.isFinite)).toBe(true);
    expect(heard(out)).toEqual([[0.62, 1.02]]);
  });

  it('soundRange: межі звуку всередині відрізка', () => {
    const { first, last: end } = soundRange(row, RATE, 0.6, 1.9);
    expect([first, end].map((s) => Math.round(s * 100) / 100)).toEqual([0.8, 1.2]);
    expect(LEAD_S).toBeLessThan(0.05);
  });
});

describe('cutJoiner: готовий звук у пам’яті', () => {
  const PIECES: SoundPiece[] = [{ url: 'a.mp3', cut: [0, 0.6], gapMs: 200 }, { url: 'b.mp3', gapMs: 0 }];
  const setup = (opts: { context?: boolean; broken?: boolean } = {}) => {
    const log: string[] = [];
    const wavs: Uint8Array[] = [];
    const sounds = recording(1, [0.1, 0.5]);
    const ctx = {
      sampleRate: RATE,
      decodeAudioData: async () => {
        if (opts.broken) throw new Error('bad mp3');
        return { getChannelData: () => sounds };
      },
    } as unknown as BaseAudioContext;
    const join = cutJoiner({
      context: () => (opts.context === false ? undefined : ctx),
      fetchClip: async (url) => {
        log.push(url);
        if (url === 'slow.mp3') throw new ClipError('clip-timeout', url);
        return new ArrayBuffer(8);
      },
      toUrl: (wav) => `blob:${wavs.push(wav)}`,
      forget: (url) => log.push(`forget ${url}`),
    });
    return { join, log, wavs };
  };
  const reasonOf = (p: Promise<unknown>) => p.catch((e: unknown) => (e instanceof ClipError ? e.reason : String(e)));

  it('складає раз: наперед і потім на гру — той самий звук; WAV — моно 16 біт', async () => {
    const t = setup();
    const [a, b] = [t.join(PIECES), t.join([...PIECES])];
    expect(await a).toBe('blob:1');
    expect(await b).toBe('blob:1');
    expect(t.log).toEqual(['a.mp3', 'b.mp3']);
    const view = new DataView(t.wavs[0]!.buffer as ArrayBuffer);
    expect(view.getUint32(24, true)).toBe(RATE);
    expect(view.getUint32(40, true)).toBe(t.wavs[0]!.length - 44);
  });

  it('пам’ять не росте: найдавніше речення забувається', async () => {
    const t = setup();
    for (let i = 0; i < 17; i++) await t.join([{ url: `${i}.mp3`, gapMs: 0 }]);
    await Promise.resolve();
    expect(t.log.filter((line) => line.startsWith('forget'))).toEqual(['forget blob:1']);
  });

  it('збої: немає звуку в браузері, мережа, зіпсований файл — і наступного разу пробує знову', async () => {
    expect(await reasonOf(setup({ context: false }).join(PIECES))).toBe('clip-rejected');
    expect(await reasonOf(setup({ broken: true }).join(PIECES))).toBe('clip-error');
    const t = setup();
    const slow: SoundPiece[] = [{ url: 'slow.mp3', gapMs: 0 }];
    expect(await reasonOf(t.join(slow))).toBe('clip-timeout');
    expect(await reasonOf(t.join(slow))).toBe('clip-timeout');
    expect(t.log).toEqual(['slow.mp3', 'slow.mp3']);
  });

  it('wavOf: гучність у межах, без переповнення', () => {
    const view = new DataView(wavOf(Float32Array.of(0, 1.5, -1.5), RATE).buffer);
    expect([44, 46, 48].map((at) => view.getInt16(at, true))).toEqual([0, 32767, -32767]);
  });
});
