// Підробки браузера для тестів голосу (tts.test.ts, recorded.test.ts): поводяться, як Chrome. Гра їх не імпортує.
import { ClipError, type ClipFailure, type Playing, type Sound } from './clipPlayer';
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';
import { createTts, type ClipEnv, type SynthLike, type TtsConfig, type UtteranceLike } from './tts';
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

export const PL: VoiceLike = { name: 'Microsoft Paulina', lang: 'pl-PL', voiceURI: 'paulina', localService: true };
export const PL2: VoiceLike = { name: 'Google polski', lang: 'pl-PL', voiceURI: 'google-pl', localService: false };
export const EN: VoiceLike = { name: 'Microsoft Zira', lang: 'en-US', voiceURI: 'zira', localService: true };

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

/** Типово — мови, де браузерний голос ще є (`recordedOnly` порожній). */
export function setup(voices: VoiceLike[] = [EN, PL], cfg: TtsConfig = {}, fake: FakeClips | null = null) {
  const synth = new FakeSynth(voices);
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
  const tts = createTts(
    { synth, makeUtterance: (t) => new FakeUtterance(t), clips, onOnline: (l) => (online = l) },
    { recordedOnly: new Set(), ...cfg },
  );
  /** Маніфест «повільної» мови нарешті прийшов (без мови — усі, що чекають). */
  const loaded = (lang?: Lang): void => {
    for (const l of lang ? [lang] : (Object.keys(releases) as Lang[])) {
      const list = releases[l] ?? [];
      releases[l] = [];
      for (const r of list) r();
    }
  };
  return { synth, tts, audios, loads, packs, prefetches, primes: () => primes, loaded, online: () => online() };
}
