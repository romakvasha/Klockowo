// Типи голосу (Tts, TtsState…) і «навколишнє середовище» (SynthLike, AudioLike…), яке в браузері справжнє, а в тестах підроблене.
// Їх реекспортує tts.ts: усі споживачі імпортують лише з tts.ts.
import type { ClipManifest } from './clips';
import type { VoiceDiagnostics } from './ttsDiagnostics';
import type { Lang } from './langCode';
import type { VoiceLike } from './voices';

export type TtsStatus = 'unsupported' | 'loading' | 'no-voice' | 'ready';
/** spoken — договорив; cancelled — скасовано (cancel / interrupt); skipped — не озвучено (немає дотику, голосу, збій). */
export type SpeakResult = 'spoken' | 'cancelled' | 'skipped';
/** Записаний голос мови гри: none — записів немає; partial — частина фраз; complete — усе, що гра може сказати. */
export type RecordedStatus = 'none' | 'partial' | 'complete';

export interface SpeakOptions {
  /** Множник до загального темпу: < 1 — повільніше (плутані пари 13/30, 14/40…). */
  rate?: number;
  /** Спершу скасувати поточну фразу й чергу («Posłuchaj» — повторити інструкцію спочатку). */
  interrupt?: boolean;
}

export interface TtsState {
  unlocked: boolean;
  status: TtsStatus;
  speaking: boolean;
  /** Голоси браузера мовою гри (за замовчуванням — польські), найкращі першими. */
  voices: readonly VoiceLike[];
  /** Скільки голосів бачить браузер усього (для діагностики «немає польського»). */
  voiceCount: number;
  /** Голос, обраний у Strefa rodzica; null — автовибір. */
  voiceURI: string | null;
  rate: number;
  volume: number;
  /** Чи є записаний голос (mp3) для мови гри. */
  recorded: RecordedStatus;
  /** Strefa rodzica → «Nagrany głos»: грати записи, коли вони є (інакше — завжди браузерний голос). */
  useRecorded: boolean;
}

export interface Tts {
  speak(text: string, opts?: SpeakOptions): Promise<SpeakResult>;
  /** Зупиняє поточну фразу й очищає чергу; усі очікувані Promise вирішуються як 'cancelled'. */
  cancel(): void;
  /** Вкладку сховано / знову видно: схована — голос замовкає, очікувані Promise вирішуються як 'skipped' (сценарії йдуть далі), нові фрази не звучать. */
  setHidden(hidden: boolean): void;
  /** Мова гри: голос, записи й статус — для неї (за замовчуванням польська). */
  setLanguage(lang: Lang): void;
  /** «Nagrany głos»: true — записи, де вони є; false — лише браузерний голос. */
  setUseRecorded(on: boolean): void;
  /** Викликати в обробнику першого дотику (installAudioUnlock робить це сам). */
  unlock(): void;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  setVoiceURI(uri: string | null): void;
  getState(): TtsState;
  subscribe(listener: () => void): () => void;
  /** Діагностика для /#/dev/speech: останні висловлювання, джерело звуку, причини браузерного голосу, стан маніфеста. */
  getDiagnostics(): VoiceDiagnostics;
  subscribeDiagnostics(listener: () => void): () => void;
}

// ---------- Навколишнє середовище (у браузері — справжнє, у тестах — підроблене) ----------
export interface UtteranceLike {
  text: string;
  lang: string;
  voice: VoiceLike | null;
  rate: number;
  volume: number;
  pitch: number;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
}
export interface SynthLike {
  readonly speaking: boolean;
  speak(u: UtteranceLike): void;
  cancel(): void;
  getVoices(): VoiceLike[];
  onvoiceschanged: (() => void) | null;
}
export interface AudioLike {
  volume: number;
  /** Темп запису (висота не змінюється — у браузері preservesPitch за замовчуванням). */
  playbackRate: number;
  /** Тривалість у секундах (NaN, поки невідома). */
  readonly duration?: number;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
}
export interface ClipEnv {
  /** manifest.json записів мови (public/audio/<мова>/) з мережі; null — записів мови немає (404); виняток — тимчасовий збій (буде повтор). */
  load(lang: Lang): Promise<ClipManifest | null>;
  /** Остання збережена копія маніфеста (Cache API) — щоб не чекати мережі на старті; null — немає. */
  cached?(lang: Lang): Promise<ClipManifest | null>;
  /** Наперед завантажити запис (наступне речення, фраза в черзі), щоб не чекати його в тиші. */
  prefetch?(url: string): void;
  url(lang: Lang, file: string): string;
  make(url: string): AudioLike;
  /** У першому дотику: iOS дозволяє грати без дотику лише елементу, що вже раз зіграв від дотику (clipAudio.ts). */
  prime?(): void;
  /** Записи мови гри завантажено: найчутніші тихо докачати для офлайну (clipCache.ts); попередню мову — зупинити. */
  warm?(lang: Lang, manifest: ClipManifest): void;
}
export interface TtsEnv {
  synth: SynthLike | undefined;
  makeUtterance(text: string): UtteranceLike;
  clips?: ClipEnv;
  /** Підписка на «мережа повернулась» (window 'online'): маніфест, що не завантажився, пробуємо знову. */
  onOnline?(listener: () => void): void;
}
export interface TtsConfig {
  /** Скільки чекати на асинхронне завантаження голосів, перш ніж вирішити «польського голосу немає». */
  voiceWaitMs?: number;
  /** Пауза після скасування перед наступною фразою (Chrome губить speak() одразу після cancel()). */
  cancelCooldownMs?: number;
  /** Пауза між реченнями запису, мс. */
  sentenceGapMs?: number;
  /** Скільки фраза чекає маніфест записів, що ще вантажиться (тести). */
  manifestWaitMs?: number;
  /** Збирати діагностику для /#/dev/speech (за замовчуванням — лише в режимі розробки). */
  diagnostics?: boolean;
}
