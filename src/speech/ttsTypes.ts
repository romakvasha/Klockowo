// Типи голосу (Tts, TtsState…) і «навколишнє середовище» (ClipEnv…), яке в браузері справжнє, а в тестах підроблене.
// Їх реекспортує tts.ts: усі споживачі імпортують лише з tts.ts.
import type { ClipPlayer, Sound } from './clipPlayer';
import type { ClipManifest } from './clips';
import type { VoiceDiagnostics } from './ttsDiagnostics';
import type { Lang } from './langCode';

/** Голос мови гри: loading — маніфест записів у дорозі; ready — є чим говорити; no-voice — мова без записів (англійська) або маніфест не завантажився. */
export type TtsStatus = 'loading' | 'ready' | 'no-voice';
/** spoken — договорив; cancelled — скасовано (cancel / interrupt); skipped — не озвучено (немає дотику чи запису, збій). */
export type SpeakResult = 'spoken' | 'cancelled' | 'skipped';

export interface SpeakOptions {
  /** Множник до загального темпу: < 1 — повільніше (плутані пари 13/30, 14/40…). */
  rate?: number;
  /** Спершу скасувати поточну фразу й чергу («Posłuchaj» — повторити інструкцію спочатку). Останній склад вона договорить. */
  interrupt?: boolean;
  /** Інструкція завдання: перше речення («Policz rybki.») дозвучить, навіть коли дитина вже торкається предметів. */
  keep?: boolean;
}

export interface TtsState {
  unlocked: boolean;
  status: TtsStatus;
  speaking: boolean;
  rate: number;
  volume: number;
}

export interface Tts {
  speak(text: string, opts?: SpeakOptions): Promise<SpeakResult>;
  /** Зупиняє поточну фразу й очищає чергу; усі очікувані Promise вирішуються як 'cancelled'. */
  cancel(): void;
  /** Вкладку сховано / знову видно: схована — голос замовкає, очікувані Promise вирішуються як 'skipped' (сценарії йдуть далі), нові фрази не звучать. */
  setHidden(hidden: boolean): void;
  /** Мова гри: записи й статус — для неї (за замовчуванням польська). */
  setLanguage(lang: Lang): void;
  /** Викликати в обробнику першого дотику (installAudioUnlock робить це сам). */
  unlock(): void;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  getState(): TtsState;
  subscribe(listener: () => void): () => void;
  /** Діагностика для /#/dev/speech: останні висловлювання, з яких файлів, чому не тим записом чи мовчки, стан маніфеста. */
  getDiagnostics(): VoiceDiagnostics;
  subscribeDiagnostics(listener: () => void): () => void;
}

// ---------- Навколишнє середовище (у браузері — справжнє, у тестах — підроблене) ----------
export interface ClipEnv {
  /** Маніфест записів мови (voice/manifests/); null — записів мови немає; виняток — тимчасовий збій (буде повтор). */
  load(lang: Lang): Promise<ClipManifest | null>;
  url(lang: Lang, file: string): string;
  player: ClipPlayer<Sound>;
  /** Маніфест мови гри завантажено: записи — докачувати для офлайну (voicePack.ts). */
  pack?(lang: Lang, manifest: ClipManifest): void;
}
export interface TtsEnv {
  /** Немає — звук тут не зіграти (Node): гра мовчить. */
  clips?: ClipEnv;
  /** Підписка на «мережа повернулась» (window 'online'): маніфест, що не завантажився, пробуємо знову. */
  onOnline?(listener: () => void): void;
}
export interface TtsConfig {
  /** Пауза між реченнями запису, мс. */
  sentenceGapMs?: number;
  /** Скільки фраза чекає маніфест записів, що ще вантажиться (тести). */
  manifestWaitMs?: number;
  /** Збирати діагностику для /#/dev/speech (за замовчуванням — лише в режимі розробки). */
  diagnostics?: boolean;
}
