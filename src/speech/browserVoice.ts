// Голос браузера (Web Speech API) — лише для мов, де ще бракує записів (voicePolicy.ts). Єдине місце в коді, що торкається speechSynthesis;
// коли українську буде дописано (V10j), файл і все, що його кличе, видаляємо.
import type { Lang } from './langCode';
import type { SpeakResult, SynthLike, TtsStatus, UtteranceLike } from './ttsTypes';
import { pickVoiceFor, voicesFor, type VoiceLike } from './voices';

const PRIME_CLEANUP_MS = 500;
const clamp = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));

/** Сторожовий таймер: якщо браузер «загубив» подію end (буває), гра не має зависнути. */
export function watchdogMs(text: string, rate: number): number {
  return Math.ceil((text.length * 150) / rate) + 4000;
}

export interface BrowserVoiceState {
  status: TtsStatus;
  voices: readonly VoiceLike[];
  voiceCount: number;
}

export interface BrowserVoiceOptions {
  rate: number;
  volume: number;
  voiceURI: string | null;
}

export interface BrowserVoice {
  getState(): BrowserVoiceState;
  setLanguage(lang: Lang): void;
  /** Каже фразу; `onEnd` — рівно один раз ('skipped' — голосу мови немає). Повертає «замовкнути» (тоді onEnd не викликається). */
  speak(text: string, options: BrowserVoiceOptions, onEnd: (result: SpeakResult) => void): () => void;
  unlock(): void;
}

export interface BrowserVoiceConfig {
  /** Скільки чекати на асинхронне завантаження голосів, перш ніж вирішити «голосу немає». */
  voiceWaitMs: number;
  /** Пауза після скасування перед наступною фразою (Chrome губить speak() одразу після cancel()). */
  cooldownMs: number;
}

export function createBrowserVoice(
  synth: SynthLike | undefined,
  makeUtterance: (text: string) => UtteranceLike,
  { voiceWaitMs, cooldownMs }: BrowserVoiceConfig,
  onChange: () => void,
): BrowserVoice {
  let lang: Lang = 'pl';
  let state: BrowserVoiceState = { status: synth ? 'loading' : 'unsupported', voices: [], voiceCount: 0 };
  /** Голоси завантажились або чекати більше нема чого. */
  let settled = !synth;
  /** Фраза, що чекає на голоси чи паузу після скасування. */
  let waiting: (() => void) | undefined;
  let coolingDown = false;
  let notify = (): void => undefined; // доки створюємось, стан ще нікому читати
  /** Фраза, що звучить. Посилання тримаємо, щоб збирач сміття не з'їв подію end (відомий баг Chrome). */
  let current: UtteranceLike | undefined;

  function wake(): void {
    const start = waiting;
    waiting = undefined;
    start?.();
  }

  function refresh(): void {
    if (!synth) return;
    const all = synth.getVoices();
    const forLang = voicesFor(all, lang);
    const same = forLang.length === state.voices.length && forLang.every((v, i) => v.voiceURI === state.voices[i]?.voiceURI);
    const status: TtsStatus = forLang.length > 0 ? 'ready' : settled ? 'no-voice' : 'loading';
    if (!same || status !== state.status || all.length !== state.voiceCount) {
      state = { voices: same ? state.voices : forLang, status, voiceCount: all.length };
      notify();
    }
    if (status !== 'loading') wake();
  }

  function cool(): void {
    if (coolingDown) return;
    coolingDown = true;
    setTimeout(() => {
      coolingDown = false;
      wake();
    }, cooldownMs);
  }

  if (synth) {
    synth.onvoiceschanged = refresh;
    refresh();
    if (!settled) {
      setTimeout(() => {
        settled = true;
        refresh();
      }, voiceWaitMs);
    }
  }
  notify = onChange;

  return {
    getState: () => state,
    setLanguage(next) {
      lang = next;
      refresh();
    },
    speak(text, options, onEnd) {
      let over = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let utterance: UtteranceLike | undefined;
      const end = (result: SpeakResult): void => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        if (current === utterance) current = undefined;
        onEnd(result);
      };
      const start = (): void => {
        if (over) return;
        if (!synth) return end('skipped');
        refresh(); // голоси могли з'явитися без події voiceschanged
        if (coolingDown || state.status === 'loading') {
          waiting = start;
          return;
        }
        const voice = pickVoiceFor(synth.getVoices(), lang, options.voiceURI);
        if (!voice) return end('skipped');
        const u = (current = utterance = makeUtterance(text));
        u.lang = voice.lang;
        u.voice = voice;
        u.rate = clamp(options.rate, 0.3, 2);
        u.volume = options.volume;
        u.pitch = 1;
        u.onend = () => end('spoken');
        u.onerror = (e) => end(e.error === 'canceled' || e.error === 'interrupted' ? 'cancelled' : 'skipped');
        timer = setTimeout(() => {
          cool();
          end('skipped');
          synth.cancel();
        }, watchdogMs(text, u.rate));
        synth.speak(u);
      };
      start();
      return () => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        if (waiting === start) waiting = undefined;
        if (!utterance) return;
        if (current === utterance) current = undefined;
        cool();
        synth?.cancel();
      };
    },
    unlock() {
      refresh();
      if (!synth || synth.speaking) return;
      // Тиха «розминка» просто в жесті: iOS дозволяє подальші speak() лише після першого виклику з дотику.
      const primer = makeUtterance(' ');
      primer.volume = 0;
      synth.speak(primer);
      setTimeout(() => {
        if (!current && synth.speaking) synth.cancel(); // розминка «застрягла» — не блокуємо чергу браузера
      }, PRIME_CLEANUP_MS);
    },
  };
}
