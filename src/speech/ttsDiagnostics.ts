// Діагностика голосу (V9d) для /#/dev/speech: що звучить, звідки (mp3 чи браузер) і чому браузер. Лише в пам'яті сторінки:
// нікуди не надсилається, дитина цього не бачить (сторінки /#/dev є лише в режимі розробки).
import type { ManifestStatus } from './manifestLoader';
import type { Lang } from './langCode';
import type { SpeakResult } from './ttsTypes';

export type VoiceSource = 'mp3' | 'browser' | 'silent';

/** Чому висловлювання сказав браузерний голос (чи ніхто). */
export type FallbackReason =
  | 'recorded-off' // Strefa rodzica → «Nagrany głos» вимкнено
  | 'no-recordings' // для мови немає маніфеста (404) або програвача
  | 'manifest-wait' // маніфест не встиг завантажитися, поки фраза чекала
  | 'manifest-failed' // маніфест не завантажився (мережа), повтори ще йдуть чи вичерпані
  | 'not-recorded' // бракує запису хоч одного речення
  | 'clip-error' // файл не завантажився / помилка відтворення
  | 'clip-rejected' // play() відхилено (iOS без дотику, автоплей)
  | 'clip-timeout' // запис не почав грати вчасно або завис
  | 'no-voice'; // браузерного голосу мови немає — фраза мовчить

export interface VoiceEvent {
  id: number;
  at: number;
  lang: Lang;
  text: string;
  source: VoiceSource | 'waiting';
  reason?: FallbackReason;
  /** Файли записів (без .mp3), якщо висловлювання записане. */
  files?: string[];
  /** Речення без запису. */
  missing?: string[];
  /** Помилка завантаження чи відтворення. */
  error?: string;
  result?: SpeakResult;
}

export interface VoiceDiagnostics {
  events: readonly VoiceEvent[];
  /** Речення без запису, почуті за цей сеанс (без повторів). */
  missing: readonly string[];
  manifest: ManifestStatus;
  lang: Lang;
}

const LIMIT = 60;

/** enabled = false (production-збірка) — нічого не зберігає: подія живе лише до кінця фрази. */
export function createDiagRecorder(enabled: boolean, now: () => number = () => Date.now()) {
  let events: VoiceEvent[] = [];
  const missing = new Set<string>();
  const listeners = new Set<() => void>();
  let nextId = 1;
  const emit = (): void => {
    for (const l of [...listeners]) l();
  };
  return {
    start(lang: Lang, text: string): VoiceEvent {
      const ev: VoiceEvent = { id: nextId++, at: now(), lang, text, source: 'waiting' };
      if (!enabled) return ev;
      events = [ev, ...events].slice(0, LIMIT);
      emit();
      return ev;
    },
    update(ev: VoiceEvent, patch: Partial<VoiceEvent>): void {
      Object.assign(ev, patch);
      if (!enabled) return;
      for (const m of patch.missing ?? []) missing.add(m);
      events = [...events];
      emit();
    },
    events: (): readonly VoiceEvent[] => events,
    missing: (): readonly string[] => [...missing],
    changed: emit,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
export type DiagRecorder = ReturnType<typeof createDiagRecorder>;
