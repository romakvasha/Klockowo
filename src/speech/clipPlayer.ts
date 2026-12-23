// Програвач записів (V10d). Два способи зіграти mp3: Web Audio (webAudioPlayer.ts) і звичайний <audio> (elementPlayer.ts); не вийшло одним — грає інший.
//  • Web Audio — перший на комп'ютерах і Android: запис уже розкодовано, число звучить одразу під пальцем, паузи точні;
//  • <audio> — перший на iPhone та iPad (там Web Audio глушить перемикач беззвучного режиму) і коли «Tempo mowy» не звичайне: він міняє
//    темп, не змінюючи висоти голосу.

/** Чому запис не зіграв (діагностика /#/dev/speech): файл чи мережа; браузер не дозволив; не почав чи завис. */
export type ClipFailure = 'clip-error' | 'clip-rejected' | 'clip-timeout';

export class ClipError extends Error {
  constructor(readonly reason: ClipFailure, message: string) {
    super(message);
    this.name = 'ClipError';
  }
}

export interface PlayOptions {
  volume: number;
  /** 1 — як записано. */
  rate: number;
}

export interface Playing {
  /** Дограв (значення — скільки мс зайвої тиші вже прозвучало в кінці запису) або його зупинили. Не зіграв — виняток ClipError. */
  done: Promise<number>;
  /** Скільки мс лишилося; Infinity — ще не почав. */
  leftMs(): number;
  /** Замовкнути одразу, без клацання. */
  stop(): void;
}

/** Відрізок запису в складеному реченні. */
export interface SoundPiece {
  url: string;
  /** Межі, с, від першого звуку запису; немає — запис цілком. */
  cut?: readonly [from: number, to: number];
  /** Пауза до наступного, мс, від звуку до звуку. */
  gapMs: number;
}
/** Що грати: запис (адреса mp3) або речення зі шматків (складає cutSound.ts). */
export type Sound = string | readonly SoundPiece[];

export interface ClipPlayer<S = string> {
  play(sound: S, opts: PlayOptions): Playing;
  /** Завантажити наперед: наступне речення, фраза в черзі, числа. */
  preload(sound: S): void;
  /** На кожному дотику: до першого браузер звуку не дозволяє. */
  unlock(): void;
}

/** `join` — складає речення зі шматків у готовий звук і дає його адресу: далі він грає як звичайний запис. */
export function createClipPlayer(web: ClipPlayer, element: ClipPlayer, elementFirst: () => boolean, join: (pieces: readonly SoundPiece[]) => Promise<string>): ClipPlayer<Sound> {
  const order = (rate: number): readonly [ClipPlayer, ClipPlayer] => (rate !== 1 || elementFirst() ? [element, web] : [web, element]);
  return {
    play(sound, opts) {
      let current: Playing | undefined;
      let stopped = false;
      const run = async (): Promise<number> => {
        const url = typeof sound === 'string' ? sound : await join(sound);
        let failure: unknown;
        for (const player of order(opts.rate)) {
          if (stopped) return 0;
          current = player.play(url, opts);
          try {
            return await current.done;
          } catch (error) {
            failure = error;
            if (error instanceof ClipError && error.reason === 'clip-timeout') break; // повільна мережа: другий чекав би стільки ж
          }
        }
        throw failure;
      };
      return {
        done: run(),
        leftMs: () => current?.leftMs() ?? Infinity,
        stop: () => {
          stopped = true;
          current?.stop();
        },
      };
    },
    preload(sound) {
      const [player] = order(1);
      if (typeof sound === 'string') player.preload(sound);
      else join(sound).then((url) => player.preload(url), () => undefined);
    },
    unlock: () => {
      element.unlock();
      web.unlock();
    },
  };
}

/** iPhone, iPad (і iPad, що видає себе за Mac). */
export function isAppleTouch(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  return /iP(hone|ad|od)/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
}
