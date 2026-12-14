import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import type { Lang } from './langCode';
import { createManifestLoader, MAX_ATTEMPTS, RETRY_DELAYS_MS } from './manifestLoader';

const M1: ClipManifest = { clips: { brawo: 'b1' } };
const M2: ClipManifest = { clips: { brawo: 'b2', siedem: 's7' } };

/** Мережа, якою керує тест: кожен запит чекає resolve/reject. */
function network() {
  const calls: { lang: Lang; resolve: (m: ClipManifest | null) => void; reject: (e: Error) => void }[] = [];
  const load = (lang: Lang) => new Promise<ClipManifest | null>((resolve, reject) => calls.push({ lang, resolve, reject }));
  return { calls, load };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('manifestLoader', () => {
  it('один запит на мову: повторний ensure() не дублює запит, поки перший у дорозі', async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined });
    loader.ensure('pl');
    loader.ensure('pl');
    loader.wake(); // запит у дорозі — wake теж не дублює
    expect(net.calls).toHaveLength(1);
    expect(loader.pending('pl')).toBe(true);
    net.calls[0]?.resolve(M1);
    await flush();
    expect(loader.get('pl')).toBe(M1);
    expect(loader.pending('pl')).toBe(false);
    loader.ensure('pl');
    expect(net.calls).toHaveLength(1);
  });

  it('тимчасовий збій (503, офлайн) → повтори з наростаючою паузою; успіх — маніфест є', async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined });
    loader.ensure('pl');
    net.calls[0]?.reject(new Error('HTTP 503'));
    await flush();
    expect(loader.status('pl')).toMatchObject({ phase: 'retry', failures: 1, lastError: 'HTTP 503' });
    expect(loader.pending('pl')).toBe(true); // повтор за 1 с — фраза може почекати
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0] - 1);
    expect(net.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(net.calls).toHaveLength(2);
    net.calls[1]?.reject(new Error('offline'));
    await flush();
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1] - 1);
    expect(net.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(net.calls).toHaveLength(3);
    net.calls[2]?.resolve(M1);
    await flush();
    expect(loader.get('pl')).toBe(M1);
    expect(loader.status('pl')).toMatchObject({ phase: 'ready', failures: 0, source: 'network' });
  });

  it('довга пауза до повтору → не «чекати» (фраза не мовчить), а запит усе одно буде', async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined });
    loader.ensure('pl');
    for (let i = 0; i < 3; i++) {
      net.calls[i]?.reject(new Error('offline'));
      await flush();
      await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[i] ?? 0);
    }
    net.calls[3]?.reject(new Error('offline'));
    await flush();
    expect(loader.status('pl').phase).toBe('retry'); // наступна спроба за 8 с
    expect(loader.pending('pl')).toBe(false);
  });

  it(`після ${MAX_ATTEMPTS} збоїв поспіль — більше не стукає сам; wake() (мережа повернулась) пробує знову`, async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined });
    loader.ensure('pl');
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      net.calls[i]?.reject(new Error('offline'));
      await flush();
      await vi.advanceTimersByTimeAsync(60_000);
    }
    expect(net.calls).toHaveLength(MAX_ATTEMPTS);
    expect(loader.status('pl').phase).toBe('gave-up');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(net.calls).toHaveLength(MAX_ATTEMPTS); // без нескінченних запитів
    loader.wake();
    expect(net.calls).toHaveLength(MAX_ATTEMPTS + 1);
    net.calls.at(-1)?.resolve(M1);
    await flush();
    expect(loader.get('pl')).toBe(M1);
  });

  it('404 — записів мови немає: без повторів; wake() питає ще раз', async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined });
    loader.ensure('en');
    net.calls[0]?.resolve(null);
    await flush();
    expect(loader.status('en').phase).toBe('none');
    expect(loader.pending('en')).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(net.calls).toHaveLength(1);
    loader.wake();
    expect(net.calls).toHaveLength(2);
  });

  it('мови незалежні: відповідь однієї мови повідомляє лише про неї', async () => {
    const net = network();
    const changes: Lang[] = [];
    const loader = createManifestLoader({ load: net.load, onChange: (l) => changes.push(l) });
    loader.ensure('pl');
    loader.ensure('uk');
    changes.length = 0;
    net.calls.find((c) => c.lang === 'uk')?.resolve(M2);
    await flush();
    expect(changes).toEqual(['uk']);
    expect(loader.pending('pl')).toBe(true);
    expect(loader.get('pl')).toBeNull();
    expect(loader.get('uk')).toBe(M2);
  });

  it('копія з кешу — одразу; мережа потім замінює її новішим маніфестом', async () => {
    const net = network();
    const loader = createManifestLoader({ load: net.load, cached: () => Promise.resolve(M1), onChange: () => undefined });
    loader.ensure('pl');
    await flush();
    expect(loader.get('pl')).toBe(M1);
    expect(loader.pending('pl')).toBe(false);
    expect(loader.status('pl').source).toBe('cache');
    net.calls[0]?.resolve(M2);
    await flush();
    expect(loader.get('pl')).toBe(M2);
    expect(loader.status('pl').source).toBe('network');
  });

  it('мережа відповіла раніше за кеш — старий кеш її не перекриває', async () => {
    const net = network();
    let fromCache = (_: ClipManifest | null): void => undefined;
    const loader = createManifestLoader({
      load: net.load,
      cached: () => new Promise((r) => (fromCache = r)),
      onChange: () => undefined,
    });
    loader.ensure('pl');
    net.calls[0]?.resolve(M2);
    await flush();
    fromCache(M1);
    await flush();
    expect(loader.get('pl')).toBe(M2);
  });

  it('оновлення не вдалося — лишається останній вдалий маніфест', async () => {
    let now = 0;
    const net = network();
    const loader = createManifestLoader({ load: net.load, onChange: () => undefined, now: () => now });
    loader.ensure('pl');
    net.calls[0]?.resolve(M1);
    await flush();
    now += 2 * 60 * 60 * 1000; // минуло дві години — wake() оновлює
    loader.wake();
    expect(net.calls).toHaveLength(2);
    net.calls[1]?.reject(new Error('offline'));
    await flush();
    expect(loader.get('pl')).toBe(M1);
    expect(loader.status('pl').phase).toBe('ready');
  });
});
