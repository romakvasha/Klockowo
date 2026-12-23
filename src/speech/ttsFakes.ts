// Підробки програвача й мережі для тестів голосу (tts.test.ts, recorded*.test.ts, cutSpeech.test.ts). Гра їх не імпортує.
import { ClipError, type ClipFailure, type Playing, type Sound } from './clipPlayer';
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';
import { createTts, type ClipEnv, type TtsConfig } from './tts';

/** Що грає програвач, одним рядком: адреса запису або «a.mp3 [0.5–1.2] + b.mp3» для речення зі шматків. */
const nameOf = (sound: Sound): string => (typeof sound === 'string' ? sound : sound.map(({ url, cut }) => (cut ? `${url} [${cut.join('–')}]` : url)).join(' + '));

/** Запис, який «грає» підроблений програвач: end() — дограв, fail() — не зіграв. */
export class FakeClip implements Playing {
  paused = false;
  left = Infinity;
  readonly done: Promise<number>;
  private resolve: (silenceMs: number) => void = () => undefined;
  private reject: (error: ClipError) => void = () => undefined;
  constructor(readonly url: string, readonly volume: number, readonly playbackRate: number) {
    this.done = new Promise((resolve, reject) => {
      this.resolve = resolve;
      this.reject = reject;
    });
  }
  leftMs(): number {
    return this.left;
  }
  stop(): void {
    this.paused = true;
    this.resolve(0);
  }
  /** Запис дограв; у кінці вже прозвучало `silenceMs` тиші. */
  end(silenceMs = 0): void {
    this.resolve(silenceMs);
  }
  fail(reason: ClipFailure = 'clip-error', message = 'HTTP 404'): void {
    this.reject(new ClipError(reason, message));
  }
}

export interface FakeClips {
  /** Маніфести за мовою; мови без маніфеста — записів немає. */
  manifests?: Partial<Record<Lang, ClipManifest>>;
  /** Файли, які не грають, і чому. */
  broken?: Partial<Record<string, ClipFailure>>;
  /** Маніфест приходить лише після loaded() (повільна мережа); never — не приходить узагалі; об'єкт — лише для названих мов. */
  slow?: boolean | 'never' | Partial<Record<Lang, boolean>>;
  /** Скільки перших запитів маніфеста мови закінчуються збоєм мережі (503, офлайн). */
  failures?: Partial<Record<Lang, number>>;
}

/** Голос із підробленим програвачем; `fake` = null — звук тут не зіграти зовсім (середовище без Audio). */
export function setup(fake: FakeClips | null, cfg: TtsConfig = {}) {
  const audios: FakeClip[] = [];
  const loads: Lang[] = [];
  const packs: Lang[] = [];
  let primes = 0;
  const releases: Partial<Record<Lang, (() => void)[]>> = {};
  const prefetches: string[] = [];
  let online = (): void => undefined;
  const failuresLeft: Partial<Record<Lang, number>> = { ...fake?.failures };
  const clips: ClipEnv | undefined = fake
    ? {
        load: (lang) => {
          loads.push(lang);
          const m = fake.manifests?.[lang] ?? null;
          const left = failuresLeft[lang] ?? 0;
          if (left > 0) {
            failuresLeft[lang] = left - 1;
            return Promise.reject(new Error('HTTP 503'));
          }
          if (fake.slow === 'never') return new Promise(() => undefined);
          const slow = typeof fake.slow === 'object' ? fake.slow[lang] === true : fake.slow === true;
          if (slow) return new Promise((resolve) => (releases[lang] ??= []).push(() => resolve(m)));
          return Promise.resolve(m);
        },
        url: (lang, file) => `audio/${lang}/${file}.mp3`,
        player: {
          play: (sound, { volume, rate }) => {
            const clip = new FakeClip(nameOf(sound), volume, rate);
            audios.push(clip);
            const urls = typeof sound === 'string' ? [sound] : sound.map(({ url }) => url);
            const failure = urls.map((url) => fake.broken?.[url.split('/').at(-1)?.replace('.mp3', '') ?? '']).find(Boolean);
            if (failure) clip.fail(failure);
            return clip;
          },
          preload: (sound) => {
            const name = nameOf(sound);
            if (!prefetches.includes(name)) prefetches.push(name);
          },
          unlock: () => {
            primes++;
          },
        },
        pack: (lang) => {
          packs.push(lang);
        },
      }
    : undefined;
  const tts = createTts({ clips, onOnline: (l) => (online = l) }, cfg);
  /** Маніфест «повільної» мови нарешті прийшов (без мови — усі, що чекають). */
  const loaded = (lang?: Lang): void => {
    for (const l of lang ? [lang] : (Object.keys(releases) as Lang[])) {
      const list = releases[l] ?? [];
      releases[l] = [];
      for (const r of list) r();
    }
  };
  /** Що вже грало: файли польських записів без адреси й «.mp3», по черзі. */
  const played = (): string[] => audios.map(({ url }) => url.replaceAll('audio/pl/', '').replaceAll('.mp3', ''));
  return { tts, audios, played, loads, packs, prefetches, primes: () => primes, loaded, online: () => online() };
}
