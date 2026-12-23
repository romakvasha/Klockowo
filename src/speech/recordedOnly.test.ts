// V10d: мова «лише записи» — браузерного голосу немає за жодних умов; перебивання; збої файлів.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import type { TtsConfig } from './tts';
import { EN, PL, setup, type FakeClips } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const GAP = 100;
const CLIPS: ClipManifest = {
  clips: {
    'policz rybki': 'policz', 'dotykaj po kolei': 'dotykaj', brawo: 'brawo', 'pięć dodać trzy równa się osiem': 'suma',
    jeden: 'n1', dwa: 'n2', trzy: 'n3', cztery: 'n4', osiem: 'n8',
  },
};
const PROMPT = 'Policz rybki. Dotykaj po kolei.';
const played = (t: { audios: { url: string }[] }) => t.audios.map((a) => a.url.replace(/^audio\/pl\/|\.mp3$/g, ''));

async function ready(fake: Partial<FakeClips> = {}, cfg: TtsConfig = {}) {
  const t = setup([EN, PL], { sentenceGapMs: GAP, recordedOnly: new Set(['pl']), ...cfg }, { manifests: { pl: CLIPS }, ...fake });
  await flush();
  t.tts.unlock();
  return t;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('мова «лише записи»', () => {
  it('стан: голос готовий і повний без жодного браузерного голосу; «Nagrany głos» вимкнути не можна', async () => {
    const t = setup([EN], { recordedOnly: new Set(['pl']) }, { manifests: { pl: CLIPS } });
    expect(t.tts.getState().status).toBe('loading'); // маніфест у дорозі
    await flush();
    expect(t.tts.getState()).toMatchObject({ status: 'ready', recorded: 'complete', voices: [] });
    t.tts.unlock();
    t.tts.setUseRecorded(false);
    void t.tts.speak('Brawo!');
    await flush();
    expect(played(t)).toEqual(['brawo']);
  });

  it('файл не завантажився → те саме речення іншими записами, далі — решта; браузерний голос мовчить', async () => {
    const t = await ready({ broken: { suma: 'clip-timeout' } });
    const p = t.tts.speak('Pięć dodać trzy równa się osiem. Brawo!');
    await flush();
    expect(played(t)).toEqual(['suma', 'n8']);
    t.audios[1]?.end();
    await vi.advanceTimersByTimeAsync(GAP);
    t.audios[2]?.end();
    await expect(p).resolves.toBe('spoken');
    expect(played(t)).toEqual(['suma', 'n8', 'brawo']);
    expect(t.synth.real).toHaveLength(0);
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'mp3', reason: 'clip-timeout', result: 'spoken' });
  });

  it('мережі немає зовсім: після трьох збоїв фраза мовчки закінчується, гра йде далі', async () => {
    const t = await ready({ broken: { brawo: 'clip-error', suma: 'clip-error', n8: 'clip-error', policz: 'clip-error' } });
    await expect(t.tts.speak('Brawo! Pięć dodać trzy równa się osiem. Policz rybki. Dotykaj po kolei.')).resolves.toBe('skipped');
    expect(played(t)).toEqual(['brawo', 'suma', 'n8']);
    expect(t.synth.real).toHaveLength(0);
    expect(t.tts.getState().speaking).toBe(false);
  });

  it('маніфест не прийшов → тиша, а не браузерний голос', async () => {
    const t = setup([EN, PL], { recordedOnly: new Set(['pl']) }, { manifests: { pl: CLIPS }, slow: 'never' });
    t.tts.unlock();
    const p = t.tts.speak('Brawo!');
    await vi.advanceTimersByTimeAsync(6000);
    await expect(p).resolves.toBe('skipped');
    expect(t.synth.real).toHaveLength(0);
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'silent', reason: 'manifest-wait' });
  });

  it('числа 1–10 розкодовано наперед після першого дотику', async () => {
    const t = await ready();
    expect(t.prefetches.map((u) => u.split('/').at(-1))).toEqual(['n1.mp3', 'n2.mp3', 'n3.mp3', 'n4.mp3', 'n8.mp3']);
  });
});

describe('перебивання', () => {
  it('перше речення інструкції (keep) дозвучує: дотики не обривають його, далі — число останнього дотику', async () => {
    const t = await ready();
    const prompt = t.tts.speak(PROMPT, { interrupt: true, keep: true });
    await flush();
    const one = t.tts.speak('jeden', { interrupt: true });
    await expect(prompt).resolves.toBe('cancelled'); // сценарій інструкції обірвано одразу
    const two = t.tts.speak('dwa', { interrupt: true });
    await expect(one).resolves.toBe('cancelled');
    expect(t.audios[0]?.paused).toBe(false);
    expect(t.tts.getState().speaking).toBe(true);
    t.audios[0]?.end();
    await flush();
    expect(played(t)).toEqual(['policz', 'n2']); // друге речення інструкції вже не потрібне
    t.audios[1]?.end();
    await expect(two).resolves.toBe('spoken');
  });

  it('друге речення інструкції й пауза перед ним перебиваються одразу', async () => {
    const t = await ready();
    void t.tts.speak(PROMPT, { keep: true });
    await flush();
    t.audios[0]?.end();
    await flush(); // пауза
    void t.tts.speak('jeden', { interrupt: true });
    await flush();
    expect(played(t)).toEqual(['policz', 'n1']);
    void t.tts.speak(PROMPT, { interrupt: true, keep: true });
    await flush();
    expect(t.audios[1]?.paused).toBe(true);
  });

  it('«Posłuchaj» (та сама інструкція) починає спочатку, а не дозвучує стару', async () => {
    const t = await ready();
    void t.tts.speak(PROMPT, { keep: true });
    await flush();
    void t.tts.speak(PROMPT, { interrupt: true, keep: true });
    await flush();
    expect(t.audios[0]?.paused).toBe(true);
    expect(played(t)).toEqual(['policz', 'policz']);
  });

  it('останній склад договорюється: лишилося ≤ 250 мс — нова фраза чекає, більше — перебиває', async () => {
    const t = await ready();
    void t.tts.speak('jeden');
    await flush();
    t.audios[0]!.left = 240;
    void t.tts.speak('dwa', { interrupt: true });
    await flush();
    expect(t.audios[0]?.paused).toBe(false);
    expect(played(t)).toEqual(['n1']);
    t.audios[0]?.end();
    await flush();
    expect(played(t)).toEqual(['n1', 'n2']);
    t.audios[1]!.left = 400;
    void t.tts.speak('trzy', { interrupt: true });
    await flush();
    expect(t.audios[1]?.paused).toBe(true);
    expect(played(t)).toEqual(['n1', 'n2', 'n3']);
  });

  it('вихід з екрана (cancel) і згорнутий застосунок глушать усе одразу, навіть те, що дозвучувало', async () => {
    const t = await ready();
    void t.tts.speak(PROMPT, { keep: true });
    await flush();
    const next = t.tts.speak('jeden', { interrupt: true });
    t.tts.cancel();
    await expect(next).resolves.toBe('cancelled');
    expect(t.audios[0]?.paused).toBe(true);
    expect(t.tts.getState().speaking).toBe(false);

    const p = t.tts.speak(PROMPT, { keep: true });
    await flush();
    t.tts.setHidden(true);
    await expect(p).resolves.toBe('skipped');
    expect(t.audios[1]?.paused).toBe(true);
    expect(played(t)).toEqual(['policz', 'policz']);
  });

  it('між перебитою фразою і новою стан «говорить» не блимає: музика не скаче, рот Kubika не завмирає', async () => {
    const t = await ready();
    const seen: boolean[] = [];
    t.tts.subscribe(() => seen.push(t.tts.getState().speaking));
    void t.tts.speak('jeden');
    await flush();
    void t.tts.speak('dwa', { interrupt: true });
    await flush();
    t.audios[1]?.end();
    await flush();
    expect(seen).toEqual([true, false]);
  });

  it('тиша в кінці запису (<audio> її не обрізає) скорочує паузу', async () => {
    const t = await ready();
    void t.tts.speak(PROMPT);
    await flush();
    t.audios[0]?.end(70);
    await vi.advanceTimersByTimeAsync(GAP - 71);
    expect(t.audios).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(played(t)).toEqual(['policz', 'dotykaj']);
  });
});
