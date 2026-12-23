// Голос гри: черга фраз і записи, якими їх сказати (V10d).
//  • фрази звучать по одній; speak() повертає Promise, який вирішується, коли голос ДОГОВОРИВ (або фразу скасовано, або сказати її нічим) —
//    на цьому тримається правило «наступне завдання — лише коли голос договорив»;
//  • речення без власного запису каже правило мови наявними записами чи вирізками з них (voice/voicing.ts); файл не завантажився — те саме
//    речення іншими цілими записами;
//  • мови з voicePolicy.ts говорять ЛИШЕ записами; решті незаписане висловлювання каже браузер — цілим, без змішування голосів (browserVoice.ts);
//  • до першого дотику (unlock) — тиша: браузер не дозволяє звук без жесту, а застарілі фрази не мають «вибухнути» після нього;
//  • перебита фраза договорює останній склад, а інструкція (keep) — перше речення; решта замовкає одразу;
//  • застосунок згорнуто (setHidden) — голос замовкає, але сценарії не обриваються: фрази вирішуються як 'skipped', не 'cancelled';
//  • subscribe() — для React (useTts) і для музики, що стихає під голосом (M2b).
import { createBrowserVoice } from './browserVoice';
import { ClipError, type Playing, type Sound } from './clipPlayer';
import { clipKey, splitSentences, type ClipManifest } from './clips';
import type { Lang } from './langCode';
import { createManifestLoader } from './manifestLoader';
import { numberWords } from './numberWords';
import { createDiagRecorder, type FallbackReason, type VoiceEvent } from './ttsDiagnostics';
import { browserEnv } from './ttsEnv';
import type { RecordedStatus, SpeakOptions, SpeakResult, Tts, TtsConfig, TtsEnv, TtsState } from './ttsTypes';
import { RECORDED_ONLY } from './voicePolicy';
import { soundOf, voiceText, type VoicedPart } from './voice/voicing';

export type { ClipEnv, RecordedStatus, SpeakOptions, SpeakResult, SynthLike, Tts, TtsConfig, TtsEnv, TtsState, TtsStatus, UtteranceLike } from './ttsTypes';

export const DEFAULT_RATE = 0.9; // POLISH_COPY §8: числа слухати на ≈0,9; записи зроблено саме так — для них це звичайний темп
const VOICE_WAIT_MS = 2500;
const CANCEL_COOLDOWN_MS = 80;
const MANIFEST_WAIT_MS = 6000; // фраза до завантаження маніфеста записів чекає його стільки (повільна мобільна мережа)
const SENTENCE_GAP_MS = 330; // тиша між реченнями — як природна пауза в мовленні
const FINISH_MS = 250; // перебита фраза, якій лишилося менше, договорює: обрубаний останній склад ріже вухо
const MAX_FAILURES = 3; // після стількох збоїв файлів за одну фразу — далі мовчки: дитина не чекає
const COUNTED = 10; // числа, розкодовані наперед: звучать під пальцем під час лічби
const NO_VOICES: TtsState['voices'] = [];

const clamp = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));

interface Job {
  text: string;
  rate: number;
  keep: boolean;
  resolve: (r: SpeakResult) => void;
}

interface Active {
  job: Job;
  /** Promise фрази вже вирішено. */
  settled: boolean;
  /** Фраза звільнила місце наступній. */
  over: boolean;
  /** Перебита, але дозвучує — до кінця запису чи речення; наступна чекає. */
  tail?: 'part' | 'sentence';
  /** Запис, що звучить (у паузі — немає), і номер його речення; −1 — ще не почала. */
  clip?: Playing;
  sentence: number;
  /** Замовкнути (пауза, чекання маніфеста, браузерний голос). */
  stop: () => void;
  /** Подія діагностики (/#/dev/speech). */
  ev: VoiceEvent;
}

export function createTts(env: TtsEnv, cfg: TtsConfig = {}): Tts {
  const clipEnv = env.clips;
  const sentenceGapMs = cfg.sentenceGapMs ?? SENTENCE_GAP_MS;
  const manifestWaitMs = cfg.manifestWaitMs ?? MANIFEST_WAIT_MS;
  const recordedOnly = clipEnv ? (cfg.recordedOnly ?? RECORDED_ONLY) : new Set<Lang>();

  let state: TtsState = {
    unlocked: false, status: 'loading', speaking: false, voices: NO_VOICES, voiceCount: 0, voiceURI: null, rate: DEFAULT_RATE, volume: 1, recorded: 'none', useRecorded: true,
  };
  const listeners = new Set<() => void>();
  const queue: Job[] = [];
  let active: Active | null = null;
  let hidden = false;
  let lang: Lang = 'pl';
  const diag = createDiagRecorder(cfg.diagnostics ?? import.meta.env.DEV);

  function patch(p: Partial<TtsState>): void {
    if (Object.entries(p).every(([k, v]) => Object.is(state[k as keyof TtsState], v))) return;
    state = { ...state, ...p };
    for (const l of [...listeners]) l();
  }

  // ---------- Маніфести записів і браузерний голос ----------
  /** Маніфест, записи якого вже докачуються (voicePack.ts): той самий двічі не починаємо. */
  const packed = new Map<Lang, ClipManifest>();
  const loader = createManifestLoader({
    load: (l) => (clipEnv ? clipEnv.load(l) : Promise.resolve(null)),
    onChange: (l) => {
      if (l === lang) {
        sync();
        packLang(l, false);
      }
      diag.changed();
    },
  });
  const browser = createBrowserVoice(env.synth, env.makeUtterance, { voiceWaitMs: cfg.voiceWaitMs ?? VOICE_WAIT_MS, cooldownMs: cfg.cancelCooldownMs ?? CANCEL_COOLDOWN_MS }, () => sync());

  /** Стан голосу мови гри для екранів: мові «лише записи» браузерні голоси не потрібні. */
  function sync(): void {
    const m = loader.get(lang);
    const only = recordedOnly.has(lang);
    const recorded: RecordedStatus = !m || Object.keys(m.clips).length === 0 ? 'none' : m.complete || only ? 'complete' : 'partial';
    patch(only ? { recorded, status: loader.pending(lang) ? 'loading' : 'ready', voices: NO_VOICES, voiceCount: 0 } : { recorded, ...browser.getState() });
  }

  /** Записи мови гри докачуються для офлайну: раз для кожного нового маніфеста, і знову — при поверненні до мови. */
  function packLang(l: Lang, again: boolean): void {
    const m = loader.get(l);
    if (!m || (!again && packed.get(l) === m)) return;
    packed.set(l, m);
    clipEnv?.pack?.(l, m);
    preloadNumbers();
  }

  function preloadNumbers(): void {
    const m = loader.get(lang);
    if (!m || !clipEnv || !state.unlocked) return;
    for (let n = 1; n <= COUNTED; n++) {
      const file = m.clips[clipKey(numberWords(n))];
      if (typeof file === 'string') clipEnv.player.preload(clipEnv.url(lang, file));
    }
  }

  const soundIn = (l: Lang, part: VoicedPart): Sound => soundOf(part, (file) => clipEnv?.url(l, file) ?? '');

  function loadRecorded(l: Lang): void {
    if (clipEnv) {
      const known = loader.status(l).phase !== 'idle';
      loader.ensure(l);
      if (known) packLang(l, true);
    }
    sync();
  }
  loadRecorded(lang);
  env.onOnline?.(() => loader.wake());

  // ---------- Черга ----------
  function settle(a: Active, result: SpeakResult): void {
    if (a.settled) return;
    a.settled = true;
    diag.update(a.ev, { result });
    a.job.resolve(result);
  }

  /** Фраза закінчилась: місце — наступній. */
  function end(a: Active, result: SpeakResult): void {
    if (a.over) return;
    a.over = true;
    if (active === a) active = null;
    settle(a, result);
    pump();
  }

  /** Замовкнути одразу. */
  function halt(a: Active, result: SpeakResult): void {
    a.over = true;
    if (active === a) active = null;
    settle(a, result);
    a.clip?.stop();
    a.stop();
  }

  function pump(): void {
    if (active) return;
    const job = queue.shift();
    patch({ speaking: job !== undefined });
    if (job) begin(job);
  }

  function begin(job: Job): void {
    const a: Active = { job, settled: false, over: false, sentence: -1, stop: () => undefined, ev: diag.start(lang, job.text) };
    active = a;
    const l = lang;
    if (!clipEnv) return withoutClips(a, 'no-recordings');
    if (!recordedOnly.has(l) && !state.useRecorded) return withoutClips(a, 'recorded-off');
    // Маніфест ще в дорозі (перші фрази після старту, повільна мережа телефона, повтор після збою) — чекаємо, але не довше manifestWaitMs
    let begun = false;
    const giveUp = loader.when(l, manifestWaitMs, (m, timedOut) => {
      begun = true;
      if (!m) {
        const { phase, lastError } = loader.status(l);
        return withoutClips(a, timedOut ? 'manifest-wait' : phase === 'none' ? 'no-recordings' : 'manifest-failed', { error: lastError ?? undefined });
      }
      const { parts, missing } = voiceText(l, m.clips, job.text, sentenceGapMs);
      if (parts.length === 0 || (missing.length > 0 && !recordedOnly.has(l))) return withoutClips(a, 'not-recorded', { missing });
      if (missing.length > 0) diag.update(a.ev, { reason: 'not-recorded', missing }); // не буває: voice:verify
      void playParts(a, l, m, parts);
    });
    if (!begun) a.stop = giveUp;
  }

  /** Записами не сказати: мові «лише записи» — тиша, решті — браузерний голос (`text` — що ще лишилося сказати). */
  function withoutClips(a: Active, reason: FallbackReason, extra: Partial<VoiceEvent> = {}, text = a.job.text): void {
    if (recordedOnly.has(a.ev.lang)) {
      diag.update(a.ev, { source: 'silent', reason, ...extra });
      return end(a, 'skipped');
    }
    diag.update(a.ev, { source: 'browser', reason, ...extra });
    a.clip = undefined;
    a.stop = () => undefined;
    a.stop = browser.speak(text, { rate: state.rate * a.job.rate, volume: state.volume, voiceURI: state.voiceURI }, (result) => {
      if (result === 'skipped' && browser.getState().voices.length === 0) diag.update(a.ev, { source: 'silent', reason: a.ev.reason ?? 'no-voice' });
      end(a, result);
    });
  }

  /** Записи один за одним; темп — від «Tempo mowy» (звичайний 0,9 — запис як є), гучність — «Mowa». */
  async function playParts(a: Active, l: Lang, m: ClipManifest, plan: VoicedPart[]): Promise<void> {
    if (!clipEnv) return;
    const { player } = clipEnv;
    const broken = new Set<string>();
    let failures = 0;
    let parts = plan;
    const filesOf = (part: VoicedPart): string => part.pieces.map(({ file }) => file).join('.mp3 + ');
    diag.update(a.ev, { source: 'mp3', files: parts.map(filesOf) });
    for (const part of parts.slice(1)) player.preload(soundIn(l, part)); // наступні вантажаться, поки звучить перший
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      a.sentence = part.sentence;
      a.clip = player.play(soundIn(l, part), { volume: state.volume, rate: clamp((state.rate * a.job.rate) / DEFAULT_RATE, 0.5, 2) });
      let silence = 0;
      try {
        silence = await a.clip.done;
      } catch (error) {
        if (a.over) return;
        if (a.tail) return end(a, 'cancelled');
        failures++;
        if (part.pieces.length === 1) broken.add(filesOf(part));
        const reason = error instanceof ClipError ? error.reason : 'clip-error';
        const why = { error: `${filesOf(part)}.mp3 — ${error instanceof Error ? error.message : String(error)}` };
        const rest = splitSentences(a.job.text).slice(part.sentence).join(' ');
        if (!recordedOnly.has(l)) return withoutClips(a, reason, why, rest);
        diag.update(a.ev, { reason, ...why });
        // те саме речення іншими записами, цілими: шматків треба кілька, а числа вже в кеші телефона; далі — решта речень
        const left = Object.fromEntries(Object.entries(m.clips).filter(([, clip]) => typeof clip === 'string' && !broken.has(clip)));
        const again = failures < MAX_FAILURES ? voiceText(l, left, rest, sentenceGapMs).parts : [];
        parts = [...parts.slice(0, i), ...again.map((p) => ({ ...p, sentence: p.sentence + part.sentence }))];
        i--;
        continue;
      }
      if (a.over) return;
      const next = parts[i + 1];
      if (!next || a.tail === 'part' || (a.tail === 'sentence' && next.sentence !== part.sentence)) break;
      a.clip = undefined;
      a.sentence = next.sentence;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.max(0, part.gapMs - silence));
        a.stop = () => clearTimeout(timer);
      });
      if (a.over) return;
    }
    end(a, parts.length > 0 ? 'spoken' : 'skipped');
  }

  function dropQueue(result: SpeakResult): void {
    for (const job of queue.splice(0)) job.resolve(result);
  }

  /** Нова фраза важливіша за поточну. Сценарій, що чекав поточну, обривається зразу, а звук — ні, якщо лишився останній склад
   *  або звучить перше речення інструкції (його дитина має почути; «Posłuchaj» — та сама фраза — починає спочатку). */
  function interrupt(text: string): void {
    dropQueue('cancelled');
    const a = active;
    if (!a) return;
    const kept = a.job.keep && a.sentence === 0 && a.job.text !== text;
    if (!kept && (a.clip?.leftMs() ?? Infinity) > FINISH_MS) return halt(a, 'cancelled');
    a.tail ??= kept ? 'sentence' : 'part';
    settle(a, 'cancelled');
  }

  function stopAll(result: SpeakResult): void {
    dropQueue(result);
    if (active) halt(active, result);
    pump();
  }

  // ---------- Публічне API ----------
  return {
    speak(text: string, opts: SpeakOptions = {}): Promise<SpeakResult> {
      const clean = text.trim();
      if (import.meta.env.DEV && /\d/.test(clean)) {
        console.warn(`tts.speak: у тексті цифри («${clean}») — числа озвучуємо словами (numberWords.ts)`);
      }
      if (!clean || !state.unlocked || hidden) return Promise.resolve('skipped');
      if (opts.interrupt) interrupt(clean);
      const m = active && clipEnv ? loader.get(lang) : null;
      if (m && clipEnv) for (const part of voiceText(lang, m.clips, clean, 0).parts) clipEnv.player.preload(soundIn(lang, part)); // чекатиме в черзі
      return new Promise<SpeakResult>((resolve) => {
        queue.push({ text: clean, rate: opts.rate ?? 1, keep: opts.keep ?? false, resolve });
        pump();
      });
    },
    cancel: () => stopAll('cancelled'),
    /** Вкладку сховано (застосунок згорнуто, екран заблоковано): фрази, що звучали чи чекали, — 'skipped': сценарій (похвала, підказка, показ «разом») іде далі
     *  без голосу, а не обривається, інакше завдання зависло б у фазі відгуку. Поки сховано, нові фрази теж не звучать. */
    setHidden(next) {
      hidden = next;
      if (next) stopAll('skipped');
      else loader.wake(); // повернулись: маніфест, що не завантажився у фоні (чи застарів), пробуємо знову
    },
    /** Мова гри: записи, голос і статус — для неї; фраза старою мовою обривається. */
    setLanguage(next) {
      if (next === lang) return;
      lang = next;
      stopAll('cancelled');
      browser.setLanguage(next);
      loadRecorded(next);
    },
    setUseRecorded: (useRecorded) => patch({ useRecorded }),
    unlock() {
      clipEnv?.player.unlock(); // на кожному дотику: програвач сам знає, чи вже «розблокований»
      if (state.unlocked) return;
      patch({ unlocked: true });
      preloadNumbers();
      browser.unlock(); // лише «розминка» (iOS), навіть якщо зараз мова «лише записи»: її можуть перемкнути
    },
    setRate: (rate) => patch({ rate: clamp(rate, 0.5, 1.5) }),
    setVolume: (volume) => patch({ volume: clamp(volume, 0, 1) }),
    setVoiceURI: (voiceURI) => patch({ voiceURI }),
    getState: () => state,
    getDiagnostics: () => ({ events: diag.events(), missing: diag.missing(), manifest: loader.status(lang), lang }),
    subscribeDiagnostics: (listener) => diag.subscribe(listener),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Єдиний голос додатка. */
export const tts: Tts = createTts(browserEnv());
