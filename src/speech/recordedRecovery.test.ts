// V9c: голос не замовкає назавжди після збою маніфеста, мови не заважають одна одній, діагностика пояснює причину.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import { setup } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const PL_CLIPS: ClipManifest = { clips: { brawo: 'b1', 'pięć jabłek': 'p5', siedem: 's7' } };
const UK_CLIPS: ClipManifest = { clips: { сім: 'u7' } };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('tts: маніфест після збою', () => {
  it('маніфест не завантажився (503) → повтор; наступні фрази знову звучать записом без перезавантаження сторінки', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS }, failures: { pl: 1 } });
    t.tts.unlock();
    await flush();
    expect(t.tts.getState().status).toBe('loading');
    await vi.advanceTimersByTimeAsync(1000); // повтор через 1 с
    expect(t.loads).toEqual(['pl', 'pl']);
    expect(t.tts.getState().status).toBe('ready');
    void t.tts.speak('siedem');
    await flush();
    expect(t.played()).toEqual(['s7']);
  });

  it('фраза під час короткої паузи до повтору чекає маніфест, а не пропускається', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS }, failures: { pl: 1 } });
    t.tts.unlock();
    await flush(); // перший запит — збій, повтор за 1 с
    let result: string | undefined;
    void t.tts.speak('siedem').then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.played()).toEqual(['s7']);
    expect(result).toBeUndefined();
  });

  it('мережа повернулась (online) після вичерпаних повторів → маніфест завантажується знову', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS }, failures: { pl: 100 } });
    t.tts.unlock();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const tries = t.loads.length;
    expect(tries).toBe(8);
    expect(t.tts.getState().status).toBe('no-voice');
    await expect(t.tts.speak('siedem')).resolves.toBe('skipped');
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'silent', reason: 'manifest-failed', error: 'HTTP 503' });
    t.online();
    expect(t.loads.length).toBe(tries + 1);
  });

  it('повернення з фону (setHidden false) теж пробує маніфест знову', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS }, failures: { pl: 100 } });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const tries = t.loads.length;
    t.tts.setHidden(true);
    t.tts.setHidden(false);
    expect(t.loads.length).toBe(tries + 1);
  });
});

describe('tts: швидке перемикання мов PL → UK → PL', () => {
  it('маніфест української не «будить» польську фразу, що чекає польський маніфест', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS, uk: UK_CLIPS }, slow: { pl: true, uk: true } });
    t.tts.unlock();
    t.tts.setLanguage('uk');
    t.tts.setLanguage('pl');
    let result: string | undefined;
    void t.tts.speak('siedem').then((r) => (result = r));
    await flush();
    t.loaded('uk'); // українська прийшла першою
    await flush();
    expect(result).toBeUndefined(); // польська фраза далі чекає свій маніфест
    expect(t.audios).toHaveLength(0);
    t.loaded('pl');
    await flush();
    expect(t.played()).toEqual(['s7']);
  });

  it('стара мова не змінює статус поточної', async () => {
    const t = setup({ manifests: { uk: UK_CLIPS }, slow: { uk: true } });
    await flush();
    t.tts.setLanguage('uk');
    t.tts.setLanguage('pl');
    expect(t.tts.getState().status).toBe('no-voice');
    t.loaded('uk');
    await flush();
    expect(t.tts.getState().status).toBe('no-voice');
    expect(t.packs).toEqual([]);
  });
});

describe('tts: діагностика й попереднє завантаження', () => {
  it('записане висловлювання: джерело mp3, файли; наступні речення вантажаться наперед', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS } });
    await flush();
    t.tts.unlock();
    void t.tts.speak('Brawo! Pięć jabłek.');
    await flush();
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ text: 'Brawo! Pięć jabłek.', source: 'mp3', files: ['b1', 'p5'], lang: 'pl' });
    expect(t.prefetches).toContain('audio/pl/p5.mp3');
    void t.tts.speak('Brawo!'); // у черзі — теж наперед
    expect(t.prefetches).toContain('audio/pl/b1.mp3');
  });

  it('незаписане речення: причина й відсутні речення; лічильник відсутніх без повторів', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS } });
    await flush();
    t.tts.unlock();
    void t.tts.speak('Brawo! Sześć gruszek.');
    await flush();
    t.audios[0]?.end();
    await flush();
    void t.tts.speak('Sześć gruszek.');
    await flush();
    const d = t.tts.getDiagnostics();
    expect(d.events[1]).toMatchObject({ source: 'mp3', files: ['b1'], reason: 'not-recorded', missing: ['Sześć gruszek.'], result: 'spoken' });
    expect(d.events[0]).toMatchObject({ source: 'silent', reason: 'not-recorded', missing: ['Sześć gruszek.'], result: 'skipped' });
    expect(d.missing).toEqual(['Sześć gruszek.']);
    expect(d.manifest).toMatchObject({ phase: 'ready', clips: 3 });
  });

  it('запис не зіграв → причина й файл у діагностиці; замінити нічим — фраза пропускається', async () => {
    for (const reason of ['clip-rejected', 'clip-error', 'clip-timeout'] as const) {
      const t = setup({ manifests: { pl: PL_CLIPS }, broken: { s7: reason } });
      await flush();
      t.tts.unlock();
      await expect(t.tts.speak('siedem')).resolves.toBe('skipped');
      expect(t.tts.getDiagnostics().events[0]).toMatchObject({ files: ['s7'], reason, result: 'skipped' });
      expect(t.tts.getDiagnostics().events[0]?.error).toContain('s7.mp3');
    }
  });
});
