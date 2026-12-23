// Записаний голос офлайн (V5): mp3 не входять у перше завантаження сайту (десятки МБ). Service worker (vite.config.ts) кладе в кеш
// кожен запис, що прозвучав, а найчутніші (manifest.core) гра тихо докачує після старту — по одному, з паузами.
// Без service worker (npm run dev, перший візит до його запуску) нічого не робимо: браузер і так кешує сам.
import { ClipError } from './clipPlayer';

function controlled(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.serviceWorker?.controller;
}

/** Запис, що звучить, — у кеш: сам <audio> просить шматки (Range), а кеш бере лише повний файл. Уже в кеші — відповідь миттєва. */
export function cacheClip(url: string): void {
  if (controlled()) fetch(url).catch(() => undefined);
}

/** Скільки чекати файл, перш ніж сказати те саме іншими записами (числа вже в кеші). Мережа щойно «зависла» — не змушуємо дитину чекати щоразу. */
const LOAD_MS = 6000;
const LOAD_AGAIN_MS = 1500;
const SLOW_FOR_MS = 30_000;
let slowUntil = 0;

export const loadLimitMs = (): number => (Date.now() < slowUntil ? LOAD_AGAIN_MS : LOAD_MS);
export function noteTimeout(): void {
  slowUntil = Date.now() + SLOW_FOR_MS;
}

/** Байти запису (service worker кладе їх у кеш сам). Збій мережі чи 5xx — ще одна спроба; довше за loadLimitMs() не чекаємо. */
export async function fetchClip(url: string): Promise<ArrayBuffer> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), loadLimitMs());
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(url, { signal: abort.signal });
        if (res.ok) return await res.arrayBuffer();
        if (res.status < 500 || attempt > 1) throw new ClipError('clip-error', `HTTP ${res.status}`);
      } catch (error) {
        if (error instanceof ClipError) throw error;
        if (abort.signal.aborted) {
          noteTimeout();
          throw new ClipError('clip-timeout', 'файл не завантажився вчасно');
        }
        if (attempt > 1) throw new ClipError('clip-error', String(error));
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  } finally {
    clearTimeout(timer);
  }
}

/** Записи, які вже просили наперед (щоб не просити двічі за сеанс). */
const prefetched = new Set<string>();

/** Наперед завантажити запис, що прозвучить зараз (наступне речення, фраза в черзі) — у кеш service worker, щоб <audio> не чекав мережі.
 *  Без service worker — нічого: без нього браузер і так кешує, а зайвий запит міг би завантажити файл двічі. */
export function prefetchClip(url: string): void {
  if (!controlled() || prefetched.has(url)) return;
  prefetched.add(url);
  fetch(url).catch(() => prefetched.delete(url));
}

/** Тихо докачує записи (найчутніші першими) через `delayMs` після старту; не на «економії трафіку». Повертає «зупинити» (зміна мови). */
export function warmClips(urls: readonly string[], delayMs = 8000, gapMs = 150): () => void {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
  if (!controlled() || saveData || urls.length === 0) return () => undefined;
  let stopped = false;
  const run = async () => {
    for (const url of urls) {
      if (stopped) return;
      try {
        await fetch(url);
      } catch {
        return; // немає мережі — докачаємо наступного разу
      }
      await new Promise((r) => setTimeout(r, gapMs));
    }
  };
  const timer = setTimeout(() => void run(), delayMs);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
