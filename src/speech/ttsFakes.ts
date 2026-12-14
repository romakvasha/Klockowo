// Підробки браузера для тестів голосу (tts.test.ts, recorded.test.ts): поводяться, як Chrome. Гра їх не імпортує.
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';
import { createTts, type AudioLike, type ClipEnv, type SynthLike, type TtsConfig, type UtteranceLike } from './tts';
import type { VoiceLike } from './voices';

export class FakeUtterance implements UtteranceLike {
  lang = '';
  voice: VoiceLike | null = null;
  rate = 1;
  volume = 1;
  pitch = 1;
  onend: (() => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  constructor(public text: string) {}
}

export class FakeSynth implements SynthLike {
  speaking = false;
  onvoiceschanged: (() => void) | null = null;
  utterances: FakeUtterance[] = [];
  cancelCount = 0;
  constructor(public voices: VoiceLike[]) {}
  speak(u: UtteranceLike): void {
    this.utterances.push(u as FakeUtterance);
    this.speaking = true;
  }
  /** Як Chrome: cancel() завершує поточну фразу подією error 'canceled'. */
  cancel(): void {
    this.cancelCount++;
    this.speaking = false;
    this.utterances.at(-1)?.onerror?.({ error: 'canceled' });
  }
  getVoices(): VoiceLike[] {
    return this.voices;
  }
  /** Справжні фрази (без тихої «розминки» unlock). */
  get real(): FakeUtterance[] {
    return this.utterances.filter((u) => u.text !== ' ');
  }
  /** Озвучення фрази закінчилось. */
  end(u: FakeUtterance | undefined = this.real.at(-1)): void {
    this.speaking = false;
    u?.onend?.();
  }
}

export class FakeAudio implements AudioLike {
  volume = 1;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  played = false;
  paused = false;
  duration = NaN;
  /** refuse — як iOS без дотику: play() відхиляється; hang — файл не вантажиться: play() не вирішується. */
  constructor(public url: string, private refuse = false, private hang = false, private errorName = 'NotAllowedError') {}
  play(): Promise<void> {
    this.played = true;
    if (this.hang) return new Promise<void>(() => undefined);
    if (!this.refuse) return Promise.resolve();
    const error = new Error('play() refused');
    error.name = this.errorName;
    return Promise.reject(error);
  }
  pause(): void {
    this.paused = true;
  }
  /** Запис дограв. */
  end(): void {
    this.onended?.();
  }
}

export const PL: VoiceLike = { name: 'Microsoft Paulina', lang: 'pl-PL', voiceURI: 'paulina', localService: true };
export const PL2: VoiceLike = { name: 'Google polski', lang: 'pl-PL', voiceURI: 'google-pl', localService: false };
export const EN: VoiceLike = { name: 'Microsoft Zira', lang: 'en-US', voiceURI: 'zira', localService: true };

export interface FakeClips {
  /** Маніфести за мовою; мови без маніфеста — записів немає. */
  manifests?: Partial<Record<Lang, ClipManifest>>;
  /** play() відхиляється (iOS без дотику). */
  refuse?: boolean;
  /** play() не вирішується (файл не вантажиться). */
  hang?: boolean;
  /** Тривалість кожного запису, с. */
  duration?: number;
  /** Маніфест приходить лише після loaded() (повільна мережа); never — не приходить узагалі; об'єкт — лише для названих мов. */
  slow?: boolean | 'never' | Partial<Record<Lang, boolean>>;
  /** Скільки перших запитів маніфеста мови закінчуються збоєм мережі (503, офлайн). */
  failures?: Partial<Record<Lang, number>>;
  /** Копія маніфеста в кеші браузера (Cache API). */
  cached?: Partial<Record<Lang, ClipManifest>>;
  /** play() відхиляється з цією назвою помилки (замість refuse). */
  playError?: string;
}

export function setup(voices: VoiceLike[] = [EN, PL], cfg: TtsConfig = {}, fake: FakeClips | null = null) {
  const synth = new FakeSynth(voices);
  const audios: FakeAudio[] = [];
  const loads: Lang[] = [];
  const warms: Lang[] = [];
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
        cached: fake.cached ? (lang) => Promise.resolve(fake.cached?.[lang] ?? null) : undefined,
        prefetch: (url) => {
          prefetches.push(url);
        },
        url: (lang, file) => `audio/${lang}/${file}.mp3`,
        make: (url) => {
          const a = new FakeAudio(url, fake.refuse || fake.playError !== undefined, fake.hang, fake.playError);
          if (fake.duration !== undefined) a.duration = fake.duration;
          audios.push(a);
          return a;
        },
        prime: () => {
          primes++;
        },
        warm: (lang) => {
          warms.push(lang);
        },
      }
    : undefined;
  const tts = createTts(
    { synth, makeUtterance: (t) => new FakeUtterance(t), clips, onOnline: (l) => (online = l) },
    cfg,
  );
  /** Маніфест «повільної» мови нарешті прийшов (без мови — усі, що чекають). */
  const loaded = (lang?: Lang): void => {
    for (const l of lang ? [lang] : (Object.keys(releases) as Lang[])) {
      const list = releases[l] ?? [];
      releases[l] = [];
      for (const r of list) r();
    }
  };
  return { synth, tts, audios, loads, warms, prefetches, primes: () => primes, loaded, online: () => online() };
}
