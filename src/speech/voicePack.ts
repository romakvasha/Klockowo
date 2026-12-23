// Голос без інтернету (V10h). mp3 не входять у перше завантаження сайту (десятки МБ): service worker (vite.config.ts) кладе в кеш кожен запис, що
// прозвучав, а гра докачує решту:
//  • найчутніші (manifest.core) — сама, тихо, через кілька секунд після старту; у Wi-Fi (де браузер це каже) — і всі інші;
//  • усі — кнопкою в Strefa rodzica («Pobierz cały głos»), із поступом;
//  • на «економії трафіку» сама нічого не качає.
// Записи, яких у новому маніфесті немає, із кешу прибираються. Без service worker (npm run dev, http без https) — phase 'off'.

/** Записи мови гри (її тека — `dir`) і пісенька перерви: адреси, найчутніші — першими (їх `core`), і вага всіх. */
export interface Pack {
  dir: string;
  urls: readonly string[];
  core: number;
  bytes: number;
}

export interface PackState {
  /** off — тут голос не зберегти; failed — «завантажити все» не вдалося (мережа чи місце). */
  phase: 'off' | 'idle' | 'downloading' | 'failed';
  total: number;
  ready: number;
  bytes: number;
}

export interface PackEnv {
  /** Дочекатися service worker: він і кладе записи в кеш. */
  controlled(): Promise<void>;
  /** Адреси всього, що вже в кеші голосу (і записів іншої мови). */
  cached(): Promise<readonly string[]>;
  forget(urls: readonly string[]): Promise<void>;
  /** Завантажити запис (у кеш — service worker); виняток — не вдалося. */
  fetch(url: string): Promise<void>;
  /** free — Wi-Fi чи кабель; saver — «економія трафіку»; unknown — браузер не каже (iPhone, комп'ютер) або мобільна мережа. */
  network(): 'free' | 'saver' | 'unknown';
  /** Попросити браузер не прибирати кеш, коли бракує місця. */
  persist(): void;
}

export interface VoicePack {
  /** Мова гри: попередню докачувати перестаємо. */
  use(pack: Pack): void;
  downloadAll(): void;
  getState(): PackState;
  subscribe(listener: () => void): () => void;
}

/** Не заважати першим фразам і картинкам. */
const START_MS = 8000;
const GENTLE = { workers: 1, gapMs: 150 };
const FAST = { workers: 6, gapMs: 0 };
/** Service worker дописує останні файли в кеш уже після відповіді. */
const SETTLE_MS = 500;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export function createVoicePack(env: PackEnv): VoicePack {
  let state: PackState = { phase: 'off', total: 0, ready: 0, bytes: 0 };
  let pack: Pack = { dir: '', urls: [], core: 0, bytes: 0 };
  /** Номер роботи: нова (інша мова, «завантажити все») знімає попередню. */
  let job = 0;
  const listeners = new Set<() => void>();
  const patch = (p: Partial<PackState>): void => {
    state = { ...state, ...p };
    for (const listener of [...listeners]) listener();
  };

  /** Яких записів ще немає в кеші; зайві записи цієї мови — прибрати. */
  async function check(): Promise<string[]> {
    const { dir, urls } = pack;
    const wanted = new Set(urls);
    const have = new Set(await env.cached());
    const stale = [...have].filter((url) => url.startsWith(dir) && !wanted.has(url));
    if (stale.length > 0) await env.forget(stale);
    const absent = urls.filter((url) => !have.has(url));
    if (urls === pack.urls) patch({ ready: urls.length - absent.length });
    return absent;
  }

  /** false — мережі немає (далі не пробуємо) або роботу знято. */
  async function load(urls: readonly string[], { workers, gapMs }: typeof FAST, id: number): Promise<boolean> {
    let next = 0;
    let ok = true;
    await Promise.all(Array.from({ length: workers }, async () => {
      while (ok && id === job && next < urls.length) {
        const url = urls[next++]!;
        try {
          await env.fetch(url);
          if (id === job) patch({ ready: state.ready + 1 });
          if (gapMs > 0) await sleep(gapMs);
        } catch {
          ok = false;
        }
      }
    }));
    return ok && id === job;
  }

  async function start(id: number): Promise<void> {
    await env.controlled();
    if (id !== job) return;
    patch({ phase: 'idle' });
    await check();
    await sleep(START_MS);
    if (id !== job || env.network() === 'saver') return;
    const core = new Set(pack.urls.slice(0, pack.core));
    const absent = await check();
    if (!(await load(absent.filter((url) => core.has(url)), GENTLE, id)) || env.network() !== 'free') return;
    await load(absent.filter((url) => !core.has(url)), GENTLE, id);
  }

  async function downloadAll(id: number): Promise<void> {
    patch({ phase: 'downloading' });
    env.persist();
    const ok = await load(await check(), FAST, id);
    if (id !== job) return;
    await sleep(SETTLE_MS);
    const absent = await check();
    if (id === job) patch({ phase: ok && absent.length === 0 ? 'idle' : 'failed' });
  }

  return {
    use: (next) => {
      pack = next;
      const id = ++job;
      patch({ phase: 'off', total: next.urls.length, ready: 0, bytes: next.bytes });
      start(id).catch(() => undefined); // кеш недоступний (приватне вікно) — гра працює й так
    },
    downloadAll: () => {
      if (state.phase === 'off' || state.phase === 'downloading') return;
      const id = ++job;
      downloadAll(id).catch(() => id === job && patch({ phase: 'failed' }));
    },
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
