// Записи через один <audio> на всю гру. iOS дозволяє грати звук без дотику лише елементу, який уже раз зіграв від дотику: unlock() у першому
// дотику («Graj!») грає на ньому коротку тишу, а далі кожне речення — той самий елемент із новим src.
import { ClipError, type ClipPlayer, type Playing } from './clipPlayer';
import { cacheClip, loadLimitMs, noteTimeout, prefetchClip } from './clipCache';
import { wavOf } from './wav';

/** Те з HTMLAudioElement, що потрібне програвачу (у тестах — підробка). */
export type AudioElementLike = Pick<HTMLAudioElement, 'src' | 'volume' | 'muted' | 'playbackRate' | 'duration' | 'currentTime' | 'paused' | 'play' | 'pause' | 'onended' | 'onerror' | 'onplaying'>;

/** Тиша на краях записів, яку Web Audio не грає (середнє): на стільки коротша пауза після <audio>. */
export const CLIP_SILENCE_MS = 110;

/** Сторож запису, що вже грає: тривалість із запасом (невідома — пів хвилини). */
export function clipWatchdogMs(duration: number | undefined, playbackRate: number): number {
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) return 30000;
  return Math.ceil((duration * 1000) / playbackRate) + 4000;
}

/** 0,05 с тиші — без файлів і мережі. */
const silenceUrl = (): string => URL.createObjectURL(new Blob([wavOf(new Float32Array(400), 8000)], { type: 'audio/wav' }));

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
      const el = element;
      el.onplaying = () => {
        if (!el.muted) allowed = true; // беззвучно iOS грає й без дотику — це ще не дозвіл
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
        el.volume = volume; // на iPhone та iPad не діє (там гучність — кнопками пристрою), а muted діє: «Mowa 0%» — тиша
        el.muted = volume <= 0;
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
      el.muted = false;
      el.play().catch(() => undefined);
    },
  };
}
