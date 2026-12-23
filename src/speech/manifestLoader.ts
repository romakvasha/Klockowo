// Маніфести записаного голосу: окремо для кожної мови, з повторами після тимчасових збоїв (V9c). Файл маніфеста — частина збірки (V10h): він завжди
// відповідає коду, а після першого візиту лежить у кеші service worker, тож мережа потрібна лише першого разу.
//  • один запит на мову за раз (паралельні ensure() не дублюють запит);
//  • збій мережі / 5xx → повтор через 1, 2, 4, 8, 16, 30, 60 с; після MAX_ATTEMPTS — пауза до wake() (повернулась мережа чи гра);
//    нескінченних запитів немає;
//  • записів цієї мови немає (null) — не помилка: більше не питаємо;
//  • усе за мовою: подія однієї мови не будить фрази, що чекають іншу (onChange(lang)).
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';

export type ManifestPhase = 'idle' | 'loading' | 'retry' | 'ready' | 'none' | 'gave-up';

export interface ManifestStatus {
  phase: ManifestPhase;
  /** Скільки спроб поспіль не вдалось (0 — остання вдалась). */
  failures: number;
  lastError: string | null;
  /** Коли буде наступна спроба (мс від epoch), якщо phase === 'retry'. */
  retryAt: number | null;
  clips: number;
}

export interface ManifestLoaderDeps {
  /** Маніфест; null — записів цієї мови немає; виняток — тимчасовий збій (повторимо). */
  load(lang: Lang): Promise<ClipManifest | null>;
  /** Змінився маніфест чи стан мови `lang`. */
  onChange(lang: Lang): void;
  now?(): number;
}

/** Паузи між повторами, мс; далі — остання. */
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000, 60000] as const;
/** Після стількох збоїв поспіль — чекаємо wake(), а не стукаємо далі. */
export const MAX_ATTEMPTS = 8;
/** Фраза чекає маніфест, лише якщо наступна спроба вже скоро (інакше дитина чекала б у тиші). */
const PENDING_RETRY_MS = 2500;

interface Entry {
  manifest: ClipManifest | null;
  phase: ManifestPhase;
  failures: number;
  lastError: string | null;
  retryAt: number | null;
  timer: ReturnType<typeof setTimeout> | undefined;
}

const IDLE: Readonly<Entry> = { manifest: null, phase: 'idle', failures: 0, lastError: null, retryAt: null, timer: undefined };

export interface ManifestLoader {
  /** Почати завантаження мови (якщо ще не почато); вдруге нічого не робить. */
  ensure(lang: Lang): void;
  get(lang: Lang): ClipManifest | null;
  /** Варто почекати: маніфесту ще немає, але він уже в дорозі (чи повтор зовсім скоро). */
  pending(lang: Lang): boolean;
  /** Кличе `then` раз: щойно маніфест є; null — чекати нема чого або минуло `timeoutMs`. Уже є — одразу. Повертає «більше не чекаю». */
  when(lang: Lang, timeoutMs: number, then: (manifest: ClipManifest | null, timedOut: boolean) => void): () => void;
  status(lang: Lang): ManifestStatus;
  /** Повернулась мережа чи гра з фону: мови, чий маніфест не завантажився, пробуємо знову одразу. */
  wake(): void;
}

export function createManifestLoader(deps: ManifestLoaderDeps): ManifestLoader {
  const now = deps.now ?? (() => Date.now());
  const entries = new Map<Lang, Entry>();
  /** Хто чекає маніфест — окремо для кожної мови. */
  const waiters = new Map<Lang, Set<() => void>>();

  function change(lang: Lang, patch: Partial<Entry>): Entry {
    const e = { ...(entries.get(lang) ?? IDLE), ...patch };
    entries.set(lang, e);
    for (const check of [...(waiters.get(lang) ?? [])]) check();
    deps.onChange(lang);
    return e;
  }

  function attempt(lang: Lang, afresh = false): void {
    clearTimeout(entries.get(lang)?.timer);
    change(lang, { phase: 'loading', retryAt: null, timer: undefined, ...(afresh ? { failures: 0 } : {}) });
    deps.load(lang).then(
      (manifest) => void change(lang, { manifest, phase: manifest ? 'ready' : 'none', failures: 0, lastError: null }),
      (error: unknown) => {
        const failures = (entries.get(lang)?.failures ?? 0) + 1;
        const lastError = error instanceof Error ? error.message || error.name : String(error);
        if (failures >= MAX_ATTEMPTS) return void change(lang, { phase: 'gave-up', failures, lastError });
        const delay = RETRY_DELAYS_MS[Math.min(failures - 1, RETRY_DELAYS_MS.length - 1)] ?? 60000;
        change(lang, { phase: 'retry', failures, lastError, retryAt: now() + delay, timer: setTimeout(() => attempt(lang), delay) });
      },
    );
  }

  const get = (lang: Lang): ClipManifest | null => entries.get(lang)?.manifest ?? null;

  function pending(lang: Lang): boolean {
    const { phase, retryAt } = entries.get(lang) ?? IDLE;
    return phase === 'loading' || (phase === 'retry' && retryAt !== null && retryAt - now() <= PENDING_RETRY_MS);
  }

  function when(lang: Lang, timeoutMs: number, then: (manifest: ClipManifest | null, timedOut: boolean) => void): () => void {
    const waiting = waiters.get(lang) ?? new Set<() => void>();
    waiters.set(lang, waiting);
    const timer = setTimeout(() => done(true), timeoutMs);
    const check = (): void => {
      if (!pending(lang)) done(false);
    };
    const cancel = (): void => {
      clearTimeout(timer);
      waiting.delete(check);
    };
    const done = (timedOut: boolean): void => {
      cancel();
      then(get(lang), timedOut);
    };
    waiting.add(check);
    check();
    return cancel;
  }

  return {
    ensure: (lang) => {
      if (!entries.has(lang)) attempt(lang);
    },
    get,
    pending,
    when,
    status: (lang) => {
      const { phase, failures, lastError, retryAt, manifest } = entries.get(lang) ?? IDLE;
      return { phase, failures, lastError, retryAt, clips: manifest ? Object.keys(manifest.clips).length : 0 };
    },
    wake: () => {
      for (const [lang, { phase }] of entries) if (phase === 'retry' || phase === 'gave-up') attempt(lang, true);
    },
  };
}
