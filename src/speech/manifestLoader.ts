// Маніфести записаного голосу (V9c): окремо для кожної мови, з повторами після тимчасових збоїв.
//  • один запит на мову за раз (паралельні ensure() не дублюють запит);
//  • збій мережі / 5xx → повтор через 1, 2, 4, 8, 16, 30, 60 с; після MAX_ATTEMPTS — пауза до wake() (повернулась мережа чи гра);
//    нескінченних запитів немає;
//  • 404 («записів цієї мови немає») — не помилка: більше не питаємо до wake();
//  • останній вдалий маніфест лишається, навіть якщо оновлення не вдалося; копія з кешу (cached) — одразу, мережа — потім замінює її;
//  • усе за мовою: подія однієї мови не будить фрази, що чекають іншу (onChange(lang)).
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';

export type ManifestPhase = 'idle' | 'loading' | 'retry' | 'ready' | 'none' | 'gave-up';

export interface ManifestStatus {
  phase: ManifestPhase;
  /** Скільки спроб поспіль не вдалось (0 — остання вдалась). */
  failures: number;
  /** Звідки поточний маніфест: кеш браузера (до відповіді мережі) чи мережа. */
  source: 'cache' | 'network' | null;
  lastError: string | null;
  /** Коли буде наступна спроба (мс від epoch), якщо phase === 'retry'. */
  retryAt: number | null;
  clips: number;
}

export interface ManifestLoaderDeps {
  /** Мережа: маніфест; null — записів цієї мови немає (404); виняток — тимчасовий збій (повторимо). */
  load(lang: Lang): Promise<ClipManifest | null>;
  /** Остання збережена копія (Cache API) — щоб почати одразу, не чекаючи мережі; null — немає. */
  cached?(lang: Lang): Promise<ClipManifest | null>;
  /** Змінився маніфест чи стан мови `lang`. */
  onChange(lang: Lang): void;
  now?(): number;
}

/** Паузи між повторами, мс; далі — остання. */
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000, 30000, 60000] as const;
/** Після стількох збоїв поспіль — чекаємо wake(), а не стукаємо далі. */
export const MAX_ATTEMPTS = 8;
/** Фраза чекає маніфест, лише якщо наступна спроба вже скоро (інакше — браузерний голос, щоб дитина не чекала в тиші). */
const PENDING_RETRY_MS = 2500;
/** wake() оновлює вже завантажений маніфест, якщо він старший за це (нові записи без перезавантаження сторінки). */
export const REFRESH_AFTER_MS = 60 * 60 * 1000;

interface Entry {
  manifest: ClipManifest | null;
  source: 'cache' | 'network' | null;
  phase: ManifestPhase;
  failures: number;
  lastError: string | null;
  retryAt: number | null;
  timer: ReturnType<typeof setTimeout> | undefined;
  inflight: boolean;
  loadedAt: number;
}

export interface ManifestLoader {
  /** Почати завантаження мови (якщо ще не почато); вдруге нічого не робить. */
  ensure(lang: Lang): void;
  /** Останній вдалий маніфест мови або null. */
  get(lang: Lang): ClipManifest | null;
  /** Варто почекати: маніфесту ще немає, але він уже в дорозі (чи повтор зовсім скоро). */
  pending(lang: Lang): boolean;
  /** Кличе `then` раз: щойно маніфест є; null — чекати нема чого або минуло `timeoutMs`. Уже є — одразу. Повертає «більше не чекаю». */
  when(lang: Lang, timeoutMs: number, then: (manifest: ClipManifest | null, timedOut: boolean) => void): () => void;
  status(lang: Lang): ManifestStatus;
  /** Повернулась мережа чи гра з фону: мови без маніфеста пробуємо знову одразу, застарілі — оновлюємо. */
  wake(): void;
}

export function createManifestLoader(deps: ManifestLoaderDeps): ManifestLoader {
  const now = deps.now ?? (() => Date.now());
  const entries = new Map<Lang, Entry>();
  /** Хто чекає маніфест — окремо для кожної мови: подія однієї мови не будить фрази іншої. */
  const waiters = new Map<Lang, Set<() => void>>();

  function changed(lang: Lang): void {
    for (const check of [...(waiters.get(lang) ?? [])]) check();
    deps.onChange(lang);
  }

  const entry = (lang: Lang): Entry => {
    let e = entries.get(lang);
    if (!e) {
      e = { manifest: null, source: null, phase: 'idle', failures: 0, lastError: null, retryAt: null, timer: undefined, inflight: false, loadedAt: 0 };
      entries.set(lang, e);
    }
    return e;
  };

  function attempt(lang: Lang): void {
    const e = entry(lang);
    if (e.inflight) return;
    if (e.timer !== undefined) clearTimeout(e.timer);
    e.timer = undefined;
    e.retryAt = null;
    e.inflight = true;
    if (!e.manifest) e.phase = 'loading';
    changed(lang);
    deps.load(lang).then(
      (m) => {
        e.inflight = false;
        e.failures = 0;
        e.lastError = null;
        e.loadedAt = now();
        if (m) {
          e.manifest = m;
          e.source = 'network';
          e.phase = 'ready';
        } else if (e.manifest) {
          e.phase = 'ready'; // 404 після вдалого (напр. кеш) — лишаємо, що є
        } else {
          e.phase = 'none';
        }
        changed(lang);
      },
      (error: unknown) => {
        e.inflight = false;
        e.failures++;
        e.lastError = error instanceof Error ? error.message || error.name : String(error);
        if (e.failures >= MAX_ATTEMPTS) {
          e.phase = e.manifest ? 'ready' : 'gave-up';
        } else {
          const delay = RETRY_DELAYS_MS[Math.min(e.failures - 1, RETRY_DELAYS_MS.length - 1)] ?? 60000;
          e.phase = e.manifest ? 'ready' : 'retry';
          e.retryAt = now() + delay;
          e.timer = setTimeout(() => attempt(lang), delay);
        }
        changed(lang);
      },
    );
  }

  function ensure(lang: Lang): void {
    const e = entry(lang);
    if (e.phase !== 'idle') return;
    if (deps.cached) {
      deps.cached(lang).then(
        (m) => {
          // мережа вже відповіла — її маніфест новіший
          if (!m || e.source === 'network') return;
          e.manifest = m;
          e.source = 'cache';
          if (e.phase !== 'ready') e.phase = 'ready';
          changed(lang);
        },
        () => undefined,
      );
    }
    attempt(lang);
  }

  const get = (lang: Lang): ClipManifest | null => entries.get(lang)?.manifest ?? null;

  function pending(lang: Lang): boolean {
    const e = entries.get(lang);
    if (!e || e.manifest) return false;
    if (e.phase === 'loading') return true;
    return e.phase === 'retry' && e.retryAt !== null && e.retryAt - now() <= PENDING_RETRY_MS;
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
    ensure,
    get,
    pending,
    when,
    status: (lang) => {
      const e = entries.get(lang);
      return {
        phase: e?.phase ?? 'idle',
        failures: e?.failures ?? 0,
        source: e?.source ?? null,
        lastError: e?.lastError ?? null,
        retryAt: e?.retryAt ?? null,
        clips: e?.manifest ? Object.keys(e.manifest.clips).length : 0,
      };
    },
    wake: () => {
      for (const [lang, e] of entries) {
        if (e.inflight) continue;
        const noManifest = !e.manifest && (e.phase === 'retry' || e.phase === 'gave-up' || e.phase === 'none');
        const stale = e.manifest !== null && (e.source === 'cache' || now() - e.loadedAt >= REFRESH_AFTER_MS);
        if (noManifest || stale) {
          e.failures = 0;
          attempt(lang);
        }
      }
    },
  };
}
