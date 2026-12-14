// V9c: записаний голос не «застрягає» на браузерному після збою маніфеста, мови не заважають одна одній, діагностика пояснює причину.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import { EN, PL, setup } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const UK = { name: 'uk', lang: 'uk-UA', voiceURI: 'uk', localService: true };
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
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, failures: { pl: 1 } });
    t.tts.unlock();
    await flush();
    expect(t.tts.getState().recorded).toBe('none');
    await vi.advanceTimersByTimeAsync(1000); // повтор через 1 с
    expect(t.loads).toEqual(['pl', 'pl']);
    expect(t.tts.getState().recorded).toBe('partial');
    void t.tts.speak('siedem');
    await flush();
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3']);
    expect(t.synth.real).toHaveLength(0);
  });

  it('фраза під час короткої паузи до повтору чекає маніфест, а не вмикає браузерний голос', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, failures: { pl: 1 } });
    t.tts.unlock();
    await flush(); // перший запит — збій, повтор за 1 с
    void t.tts.speak('siedem');
    await flush();
    expect(t.synth.real).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3']);
    expect(t.synth.real).toHaveLength(0);
  });

  it('мережа повернулась (online) після вичерпаних повторів → маніфест завантажується знову', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, failures: { pl: 100 } });
    t.tts.unlock();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const tries = t.loads.length;
    expect(tries).toBe(8);
    void t.tts.speak('siedem');
    await flush();
    expect(t.synth.real.map((u) => u.text)).toEqual(['siedem']);
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'browser', reason: 'manifest-failed', error: 'HTTP 503' });
    t.synth.end();
    await flush();
    t.online();
    expect(t.loads.length).toBe(tries + 1);
  });

  it('повернення з фону (setHidden false) теж пробує маніфест знову', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, failures: { pl: 100 } });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const tries = t.loads.length;
    t.tts.setHidden(true);
    t.tts.setHidden(false);
    expect(t.loads.length).toBe(tries + 1);
  });

  it('копія маніфеста з кешу браузера: перша фраза звучить записом, не чекаючи повільної мережі', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, cached: { pl: PL_CLIPS }, slow: 'never' });
    t.tts.unlock();
    await flush();
    void t.tts.speak('siedem');
    await flush();
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3']);
  });
});

describe('tts: швидке перемикання мов PL → UK → PL', () => {
  it('маніфест української не «будить» польську фразу, що чекає польський маніфест', async () => {
    const t = setup([EN, PL, UK], {}, { manifests: { pl: PL_CLIPS, uk: UK_CLIPS }, slow: { pl: true, uk: true } });
    t.tts.unlock();
    t.tts.setLanguage('uk');
    t.tts.setLanguage('pl');
    void t.tts.speak('siedem');
    await flush();
    t.loaded('uk'); // українська прийшла першою
    await flush();
    expect(t.synth.real).toHaveLength(0); // польська фраза далі чекає свій маніфест
    expect(t.audios).toHaveLength(0);
    t.loaded('pl');
    await flush();
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3']);
    expect(t.synth.real).toHaveLength(0);
  });

  it('стара мова не змінює статус «Nagrany głos» поточної', async () => {
    const t = setup([EN, PL, UK], {}, { manifests: { uk: UK_CLIPS }, slow: { uk: true } });
    await flush();
    t.tts.setLanguage('uk');
    t.tts.setLanguage('pl');
    expect(t.tts.getState().recorded).toBe('none');
    t.loaded('uk');
    await flush();
    expect(t.tts.getState().recorded).toBe('none');
    expect(t.warms).toEqual([]);
  });
});

describe('tts: діагностика й попереднє завантаження', () => {
  it('записане висловлювання: джерело mp3, файли; наступні речення вантажаться наперед', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS } });
    await flush();
    t.tts.unlock();
    void t.tts.speak('Brawo! Pięć jabłek.');
    await flush();
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ text: 'Brawo! Pięć jabłek.', source: 'mp3', files: ['b1', 'p5'], lang: 'pl' });
    expect(t.prefetches).toEqual(['audio/pl/p5.mp3']);
    void t.tts.speak('siedem'); // у черзі — теж наперед
    expect(t.prefetches).toEqual(['audio/pl/p5.mp3', 'audio/pl/s7.mp3']);
  });

  it('незаписане речення: браузерний голос, причина й відсутні речення; лічильник відсутніх без повторів', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS } });
    await flush();
    t.tts.unlock();
    void t.tts.speak('Brawo! Sześć gruszek.');
    await flush();
    t.synth.end();
    await flush();
    void t.tts.speak('Sześć gruszek.');
    await flush();
    const d = t.tts.getDiagnostics();
    expect(d.events[1]).toMatchObject({ source: 'browser', reason: 'not-recorded', missing: ['Sześć gruszek.'], result: 'spoken' });
    expect(d.missing).toEqual(['Sześć gruszek.']);
    expect(d.manifest).toMatchObject({ phase: 'ready', clips: 3 });
  });

  it('play() відхилено (iOS без дотику) → причина clip-rejected; файл не вантажиться → clip-error', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, refuse: true });
    await flush();
    t.tts.unlock();
    void t.tts.speak('siedem');
    await flush();
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'browser', reason: 'clip-rejected' });
    const t2 = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS }, playError: 'NotSupportedError' });
    await flush();
    t2.tts.unlock();
    void t2.tts.speak('siedem');
    await flush();
    expect(t2.tts.getDiagnostics().events[0]).toMatchObject({ reason: 'clip-error' });
    expect(t2.tts.getDiagnostics().events[0]?.error).toContain('s7.mp3');
  });

  it('«Nagrany głos» вимкнено → причина recorded-off; два голоси одночасно не звучать', async () => {
    const t = setup([EN, PL], {}, { manifests: { pl: PL_CLIPS } });
    await flush();
    t.tts.unlock();
    t.tts.setUseRecorded(false);
    void t.tts.speak('siedem');
    await flush();
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'browser', reason: 'recorded-off' });
    expect(t.audios).toHaveLength(0);
  });
});
