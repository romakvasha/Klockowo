// Справжній браузер для voicePack.ts (у тестах — підроблений) і єдиний пакет голосу гри.
import { createVoicePack, type PackEnv } from './voicePack';

/** Та сама назва, що в runtimeCaching (vite.config.ts). */
const CACHE = 'klockowo-voice';
/** До V10h маніфест записів лежав в окремому кеші. */
const OLD_CACHE = 'klockowo-voice-manifest';

const env: PackEnv = {
  controlled: () =>
    new Promise((resolve) => {
      const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
      if (sw?.controller) resolve();
      else sw?.addEventListener('controllerchange', () => resolve(), { once: true }); // перший візит: service worker ще ставиться
    }),
  cached: async (dir) => {
    void caches.delete(OLD_CACHE);
    const requests = await (await caches.open(CACHE)).keys();
    return requests.map((request) => request.url).filter((url) => url.startsWith(dir));
  },
  forget: async (urls) => {
    const cache = await caches.open(CACHE);
    await Promise.all(urls.map((url) => cache.delete(url)));
  },
  fetch: async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await res.arrayBuffer(); // дочекатися всього файла: темп — за мережею, а не за чергою запитів
  },
  network: () => {
    const { connection } = navigator as { connection?: { saveData?: boolean; type?: string } };
    if (connection?.saveData) return 'saver';
    return connection?.type === 'wifi' || connection?.type === 'ethernet' ? 'free' : 'unknown';
  },
  persist: () => void navigator.storage?.persist?.().catch(() => undefined),
};

export const voicePack = createVoicePack(env);
