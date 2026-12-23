// Записи через Web Audio (V10d): файл розкодовано в пам'ять (останні MAX_DECODED), тиша на краях запису не грає — паузи між частинами такі, як задано.
import { ClipError, type ClipPlayer, type Playing } from './clipPlayer';

export interface WebAudioDeps {
  /** Спільний AudioContext гри (ефекти, музика); undefined — ще не було дотику або Web Audio немає. */
  context(): AudioContext | undefined;
  /** Байти mp3; виняток — ClipError. */
  fetchClip(url: string): Promise<ArrayBuffer>;
  /** Перед звуком: на iPhone — «це відтворення», щоб перемикач беззвучного режиму не заглушив голос. */
  beforePlay?(): void;
}

/** ≈ 2 с моно — 0,4 МБ: 48 записів ≈ 20 МБ. */
const MAX_DECODED = 48;
/** Контекст «заснув» (дзвінок, згорнутий застосунок): скільки чекати пробудження, перш ніж грати через <audio>. */
const RESUME_MS = 400;
/** Запас, якщо подія ended загубилась. */
const LATE_END_MS = 1500;
/** Скільки тиші лишити перед першим і після останнього звуку, с: м'які «sz», «ć» тихіші за поріг. Те саме — у пробі голосу (tools/voice/audition.mjs). */
export const LEAD_S = 0.02;
export const TAIL_S = 0.07;
const FADE_S = 0.05;

interface Clip {
  buffer: AudioBuffer;
  from: number;
  to: number;
}

/** Де в записі звук, с. Поріг — 2 % від найгучнішого місця. */
export function soundBounds(data: Float32Array, sampleRate: number): { from: number; to: number } {
  const end = data.length / sampleRate;
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const threshold = Math.max(0.006, peak * 0.02);
  let a = 0;
  while (a < data.length && Math.abs(data[a] ?? 0) < threshold) a++;
  let z = data.length - 1;
  while (z > a && Math.abs(data[z] ?? 0) < threshold) z--;
  if (a >= z) return { from: 0, to: end };
  return { from: Math.max(0, a / sampleRate - LEAD_S), to: Math.min(end, z / sampleRate + TAIL_S) };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function wake(ctx: AudioContext): Promise<void> {
  if (ctx.state === 'running') return;
  await Promise.race([ctx.resume().catch(() => undefined), sleep(RESUME_MS)]);
  if ((ctx.state as string) !== 'running') throw new ClipError('clip-rejected', `AudioContext: ${ctx.state}`);
}

export function webAudioPlayer({ context, fetchClip, beforePlay }: WebAudioDeps): ClipPlayer {
  const decoded = new Map<string, Promise<Clip>>();

  async function decode(ctx: AudioContext, url: string): Promise<Clip> {
    const data = await fetchClip(url);
    try {
      const buffer = await ctx.decodeAudioData(data);
      return { buffer, ...soundBounds(buffer.getChannelData(0), buffer.sampleRate) };
    } catch (error) {
      throw new ClipError('clip-error', `не розкодовано: ${String(error)}`);
    }
  }

  function load(ctx: AudioContext, url: string): Promise<Clip> {
    let clip = decoded.get(url);
    if (clip) decoded.delete(url); // і знову в кінець: найдавніший — перший
    else {
      const fresh = decode(ctx, url);
      fresh.catch(() => {
        if (decoded.get(url) === fresh) decoded.delete(url); // збій не запам'ятовуємо
      });
      clip = fresh;
    }
    decoded.set(url, clip);
    const oldest = decoded.keys().next().value;
    if (decoded.size > MAX_DECODED && oldest !== undefined) decoded.delete(oldest);
    return clip;
  }

  return {
    play(url, { volume }): Playing {
      let stopped = false;
      let halt = (): void => undefined;
      let leftMs = (): number => Infinity;
      const run = async (): Promise<number> => {
        const ctx = context();
        if (!ctx) throw new ClipError('clip-rejected', 'немає AudioContext');
        const [{ buffer, from, to }] = await Promise.all([load(ctx, url), wake(ctx)]);
        if (stopped) return 0;
        beforePlay?.();
        const seconds = to - from;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = volume;
        source.connect(gain);
        gain.connect(ctx.destination);
        const startedAt = ctx.currentTime;
        leftMs = () => Math.max(0, (startedAt + seconds - ctx.currentTime) * 1000);
        return new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => {
            source.onended = null;
            // контекст заснув посеред запису — нехай скаже <audio>; майже дограв — вважаємо сказаним
            if (leftMs() > seconds * 400) reject(new ClipError('clip-rejected', `AudioContext: ${ctx.state}`));
            else resolve(0);
          }, seconds * 1000 + LATE_END_MS);
          source.onended = () => {
            clearTimeout(timer);
            resolve(0);
          };
          halt = () => {
            clearTimeout(timer);
            source.onended = null;
            gain.gain.setValueAtTime(volume, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE_S);
            source.stop(ctx.currentTime + FADE_S);
            resolve(0);
          };
          source.start(0, from, seconds);
        });
      };
      return {
        done: run(),
        leftMs: () => leftMs(),
        stop: () => {
          stopped = true;
          halt();
        },
      };
    },
    preload(url) {
      const ctx = context();
      if (ctx) load(ctx, url).catch(() => undefined);
    },
    unlock: () => undefined, // контекст будить sfx.unlock()
  };
}
