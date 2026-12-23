// Записи через один <audio> на всю гру. iOS дозволяє грати звук без дотику лише елементу, який уже раз зіграв від дотику: unlock() у першому
// дотику («Graj!») грає на ньому коротку тишу, а далі кожне речення — той самий елемент із новим src.
import { ClipError, type ClipPlayer, type Playing } from './clipPlayer';
import { cacheClip, loadLimitMs, noteTimeout, prefetchClip } from './clipCache';

/** Те з HTMLAudioElement, що потрібне програвачу (у тестах — підробка). */
export type AudioElementLike = Pick<HTMLAudioElement, 'src' | 'volume' | 'playbackRate' | 'duration' | 'currentTime' | 'paused' | 'play' | 'pause' | 'onended' | 'onerror' | 'onplaying'>;

/** Тиша на краях записів, яку Web Audio не грає (середнє): на стільки коротша пауза після <audio>. */
export const CLIP_SILENCE_MS = 110;

/** Сторож запису, що вже грає: тривалість із запасом (невідома — пів хвилини). */
export function clipWatchdogMs(duration: number | undefined, playbackRate: number): number {
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return 30000;
  return Math.ceil((duration * 1000) / playbackRate) + 4000;
}

/** 0,05 с тиші (WAV, 8 кГц, 8 біт) — без файлів і мережі. */
function silenceUrl(): string {
  const n = 400;
  const bytes = new Uint8Array(44 + n).fill(128, 44); // тиша у 8-бітному WAV — 128
  const v = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); // розмір fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // моно
  v.setUint32(24, 8000, true); // частота
  v.setUint32(28, 8000, true); // байтів за секунду
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true); // біт на відлік
  text(36, 'data');
  v.setUint32(40, n, true);
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
}

export function elementPlayer(create: () => AudioElementLike = () => new Audio(), silence: () => string = silenceUrl): ClipPlayer {
  let element: AudioElementLike | undefined;
  /** Елемент уже справді зіграв (тишу чи запис) — iOS більше не вимагає дотику. */
  let allowed = false;
  let quiet: string | undefined;
  /** Запис, що грає зараз: елемент один, тож новий запис спершу знімає старий. */
  let current: Playing | undefined;
  const audio = (): AudioElementLike => {
    if (!element) {
      element = create();
      element.onplaying = () => {
        allowed = true;
      };
    }
    return element;
  };

  return {
    play(url, { volume, rate }): Playing {
      current?.stop();
      const el = audio();
      let over = false;
      let halt = (): void => undefined;
      const done = new Promise<number>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        const end = (act: () => void): void => {
          if (over) return;
          over = true;
          clearTimeout(timer);
          el.onended = null;
          el.onerror = null;
          act();
        };
        const fail = (reason: ClipError['reason'], message: string): void =>
          end(() => {
            if (reason === 'clip-timeout') noteTimeout();
            el.pause();
            reject(new ClipError(reason, message));
          });
        halt = () =>
          end(() => {
            el.pause();
            resolve(0);
          });
        el.onended = () => end(() => resolve(CLIP_SILENCE_MS));
        el.onerror = () => fail('clip-error', '<audio>: помилка файла');
        el.src = url; // спершу src: він скидає темп
        el.volume = volume;
        el.playbackRate = rate;
        timer = setTimeout(() => fail('clip-timeout', '<audio>: не почав грати'), loadLimitMs());
        el.play().then(
          () => {
            if (over) return;
            clearTimeout(timer);
            timer = setTimeout(() => fail('clip-timeout', '<audio>: завис'), clipWatchdogMs(el.duration, rate));
          },
          (error: unknown) => fail(error instanceof Error && error.name === 'NotAllowedError' ? 'clip-rejected' : 'clip-error', `<audio>: ${String(error)}`),
        );
        cacheClip(url);
      });
      const playing: Playing = {
        done,
        leftMs: () => (over ? 0 : Number.isFinite(el.duration) && !el.paused ? ((el.duration - el.currentTime) * 1000) / rate : Infinity),
        stop: () => halt(),
      };
      current = playing;
      return playing;
    },
    preload: (url) => prefetchClip(url),
    // Кожен дотик: доки елемент не зіграв, пробуємо ще раз — перша спроба могла не вдатися (дотик не «рахувався», iOS перервав).
    // Коли елемент грає запис — не чіпаємо.
    unlock: () => {
      const el = audio();
      if (allowed || !el.paused) return;
      el.src = quiet ??= silence();
      el.play().catch(() => undefined);
    },
  };
}
