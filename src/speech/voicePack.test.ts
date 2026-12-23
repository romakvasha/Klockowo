import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createVoicePack, type PackEnv } from './voicePack';

const PACK = { dir: 'pl/', urls: ['pl/a', 'pl/b', 'pl/c', 'song'], core: 2, bytes: 1000 };
const MIN = 60_000;

function setup(network: ReturnType<PackEnv['network']> = 'unknown', have: string[] = []) {
  const cache = new Set(have);
  const t = {
    cache, broken: new Set<string>(), fetched: [] as string[], persisted: 0, full: Infinity,
    env: {
      controlled: () => Promise.resolve(),
      cached: async () => [...cache],
      forget: async (urls) => urls.forEach((url) => cache.delete(url)),
      fetch: async (url) => {
        t.fetched.push(url);
        if (t.broken.has(url)) throw new Error('offline');
        if (cache.size < t.full) cache.add(url);
      },
      network: () => network,
      persist: () => void t.persisted++,
    } as PackEnv,
  };
  return { ...t, t, pack: createVoicePack(t.env) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('voicePack', () => {
  it('після старту докачує лише найчутніші; зайве зі старого маніфеста прибирає', async () => {
    const { pack, fetched, cache } = setup('unknown', ['pl/a', 'pl/old', 'uk/x']);
    pack.use(PACK);
    await vi.advanceTimersByTimeAsync(0);
    expect(pack.getState()).toEqual({ phase: 'idle', total: 4, ready: 1, bytes: 1000 });
    expect(fetched).toEqual([]); // перші секунди — для гри
    await vi.advanceTimersByTimeAsync(MIN);
    expect(fetched).toEqual(['pl/b']);
    expect([...cache]).toEqual(['pl/a', 'uk/x', 'pl/b']);
    expect(pack.getState().ready).toBe(2);
  });

  it('у Wi-Fi — усі, найчутніші першими; на економії трафіку — нічого', async () => {
    const wifi = setup('free');
    wifi.pack.use(PACK);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(wifi.fetched).toEqual(['pl/a', 'pl/b', 'pl/c', 'song']);
    const saver = setup('saver');
    saver.pack.use(PACK);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(saver.fetched).toEqual([]);
  });

  it('кнопка: докачує решту з поступом і просить не прибирати кеш', async () => {
    const { pack, t, fetched } = setup('saver', ['pl/a']);
    pack.use(PACK);
    await vi.advanceTimersByTimeAsync(0);
    const seen: string[] = [];
    pack.subscribe(() => seen.push(`${pack.getState().phase} ${pack.getState().ready}`));
    pack.downloadAll();
    pack.downloadAll(); // подвійний дотик
    await vi.advanceTimersByTimeAsync(MIN);
    expect(fetched.sort()).toEqual(['pl/b', 'pl/c', 'song']);
    expect(seen[0]).toBe('downloading 1');
    expect(pack.getState()).toMatchObject({ phase: 'idle', ready: 4 });
    expect(t.persisted).toBe(1);
  });

  it('мережа зникла чи бракує місця — failed; кнопка продовжує з того самого місця', async () => {
    const { pack, t, fetched } = setup('saver');
    pack.use(PACK);
    await vi.advanceTimersByTimeAsync(0);
    t.broken.add('song');
    pack.downloadAll();
    await vi.advanceTimersByTimeAsync(MIN);
    expect(pack.getState().phase).toBe('failed');
    t.broken.clear();
    fetched.length = 0;
    pack.downloadAll();
    await vi.advanceTimersByTimeAsync(MIN);
    expect(fetched).toEqual(['song']);
    expect(pack.getState()).toMatchObject({ phase: 'idle', ready: 4 });

    const small = setup('saver');
    small.pack.use(PACK);
    await vi.advanceTimersByTimeAsync(0);
    small.t.full = 2;
    small.pack.downloadAll();
    await vi.advanceTimersByTimeAsync(MIN);
    expect(small.pack.getState()).toMatchObject({ phase: 'failed', ready: 2 });
  });

  it('інша мова знімає докачування попередньої, а її записи лишаються в кеші', async () => {
    const { pack, fetched, cache } = setup('free');
    pack.use(PACK);
    await vi.advanceTimersByTimeAsync(8000 + 150);
    pack.use({ dir: 'uk/', urls: ['uk/x', 'uk/y'], core: 2, bytes: 5 });
    await vi.advanceTimersByTimeAsync(MIN);
    expect(fetched).toEqual(['pl/a', 'pl/b', 'uk/x', 'uk/y']);
    expect([...cache]).toEqual(['pl/a', 'pl/b', 'uk/x', 'uk/y']);
    expect(pack.getState()).toEqual({ phase: 'idle', total: 2, ready: 2, bytes: 5 });
  });

  it('service worker не працює — off, кнопка нічого не робить', async () => {
    const { env, fetched } = setup();
    const pack = createVoicePack({ ...env, controlled: () => new Promise(() => undefined) });
    pack.use(PACK);
    pack.downloadAll();
    await vi.advanceTimersByTimeAsync(MIN);
    expect(pack.getState().phase).toBe('off');
    expect(fetched).toEqual([]);
  });
});
