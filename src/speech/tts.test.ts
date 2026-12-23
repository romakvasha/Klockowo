// Черга голосу: фрази одна за одною, Promise після кінця, перебивання, згорнутий застосунок; мова без записів — мовчки й без зависань.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import { startScript } from './script';
import { setup } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const CLIPS: ClipManifest = { clips: { brawo: 'brawo', jeden: 'n1', dwa: 'n2', trzy: 'n3', trzynaście: 'n13' } };

/** Голос із записами після першого дотику. */
async function ready() {
  const t = setup({ manifests: { pl: CLIPS } });
  await flush(); // маніфест завантажився
  t.tts.unlock();
  return t;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('tts: розблокування', () => {
  it('до першого дотику — тиша: speak() одразу повертає «skipped»', async () => {
    const { tts, audios, primes } = setup({ manifests: { pl: CLIPS } });
    await flush();
    await expect(tts.speak('Brawo!')).resolves.toBe('skipped');
    expect(audios).toHaveLength(0);
    expect(tts.getState().unlocked).toBe(false);
    tts.unlock();
    expect(tts.getState().unlocked).toBe(true);
    expect(primes()).toBe(1);
    void tts.speak('Brawo!');
    await flush();
    expect(audios).toHaveLength(1);
  });
});

describe('tts: черга і Promise', () => {
  it('Promise вирішується лише після закінчення озвучення', async () => {
    const { tts, audios } = await ready();
    let result: string | undefined;
    const p = tts.speak('Brawo!').then((r) => (result = r));
    await flush();
    expect(result).toBeUndefined();
    expect(audios).toHaveLength(1);
    audios[0]?.end();
    await p;
    expect(result).toBe('spoken');
  });

  it('фрази йдуть по одній: друга стартує, коли закінчилась перша', async () => {
    const { tts, audios, played } = await ready();
    const order: string[] = [];
    void tts.speak('Jeden').then(() => order.push('a'));
    void tts.speak('Dwa').then(() => order.push('b'));
    await flush();
    expect(played()).toEqual(['n1']);
    audios[0]?.end();
    await flush();
    expect(played()).toEqual(['n1', 'n2']);
    expect(order).toEqual(['a']);
    audios[1]?.end();
    await flush();
    expect(order).toEqual(['a', 'b']);
  });

  it('speaking = true, поки є фраза, і false, коли черга спорожніла (для приглушення музики)', async () => {
    const { tts, audios } = await ready();
    const seen: boolean[] = [];
    tts.subscribe(() => seen.push(tts.getState().speaking));
    const p = tts.speak('Jeden');
    expect(tts.getState().speaking).toBe(true);
    await flush();
    audios[0]?.end();
    await p;
    expect(tts.getState().speaking).toBe(false);
    expect(seen).toEqual([true, false]);
  });

  it('getState() повертає той самий об’єкт, доки нічого не змінилось (useSyncExternalStore)', async () => {
    const { tts } = await ready();
    expect(tts.getState()).toBe(tts.getState());
    const before = tts.getState();
    tts.setRate(0.8);
    expect(tts.getState()).not.toBe(before);
  });

  it('порожній текст → «skipped», нічого не озвучується', async () => {
    const { tts, audios } = await ready();
    await expect(tts.speak('   ')).resolves.toBe('skipped');
    expect(audios).toHaveLength(0);
  });

  it('запис не зіграв, і замінити його нічим → «skipped», а черга не застрягає', async () => {
    const { tts, audios, played } = await ready();
    const a = tts.speak('Jeden');
    const b = tts.speak('Dwa');
    await flush();
    audios[0]?.fail();
    await expect(a).resolves.toBe('skipped');
    await flush();
    expect(played()).toEqual(['n1', 'n2']);
    audios[1]?.end();
    await expect(b).resolves.toBe('spoken');
  });
});

describe('tts: interrupt і cancel', () => {
  it('interrupt скасовує поточну фразу й чергу; нова стартує одразу', async () => {
    const { tts, audios, played } = await ready();
    const a = tts.speak('Jeden');
    const b = tts.speak('Dwa');
    await flush();
    const c = tts.speak('Trzy', { interrupt: true });
    await expect(a).resolves.toBe('cancelled');
    await expect(b).resolves.toBe('cancelled');
    await flush();
    expect(audios[0]?.paused).toBe(true);
    expect(played()).toEqual(['n1', 'n3']);
    audios[1]?.end();
    await expect(c).resolves.toBe('spoken');
  });

  it('cancel() вирішує все як «cancelled» і гасить speaking', async () => {
    const { tts, played } = await ready();
    const a = tts.speak('Jeden');
    const b = tts.speak('Dwa');
    await flush();
    tts.cancel();
    await expect(a).resolves.toBe('cancelled');
    await expect(b).resolves.toBe('cancelled');
    await flush();
    expect(tts.getState().speaking).toBe(false);
    expect(played()).toEqual(['n1']);
  });

  it('пізній кінець скасованого запису нічого не ламає', async () => {
    const { tts, audios, played } = await ready();
    const a = tts.speak('Jeden');
    await flush();
    tts.cancel();
    await a;
    const b = tts.speak('Dwa');
    audios[0]?.end(); // програвач усе ж повідомив про кінець
    await flush();
    expect(played()).toEqual(['n1', 'n2']);
    expect(tts.getState().speaking).toBe(true);
    audios[1]?.end();
    await expect(b).resolves.toBe('spoken');
  });
});

describe('tts: застосунок згорнуто (setHidden)', () => {
  it('голос замовкає, але фрази вирішуються як «skipped», а не «cancelled»', async () => {
    const { tts, audios } = await ready();
    const a = tts.speak('Jeden');
    const b = tts.speak('Dwa');
    await flush();
    tts.setHidden(true);
    await expect(a).resolves.toBe('skipped');
    await expect(b).resolves.toBe('skipped');
    expect(audios.map(({ paused }) => paused)).toEqual([true]);
    expect(tts.getState().speaking).toBe(false);
  });

  it('поки сховано, нові фрази не звучать; після повернення — знову звучать', async () => {
    const { tts, audios, played } = await ready();
    tts.setHidden(true);
    await expect(tts.speak('Jeden')).resolves.toBe('skipped');
    expect(audios).toHaveLength(0);
    tts.setHidden(false);
    const b = tts.speak('Dwa');
    await flush();
    expect(played()).toEqual(['n2']);
    audios[0]?.end();
    await expect(b).resolves.toBe('spoken');
  });

  it('сценарій (похвала → далі) доходить до кінця, якщо застосунок згорнули посеред фрази', async () => {
    const { tts } = await ready();
    const steps = praiseScript(tts.speak);
    await flush();
    expect(steps).toEqual([]);
    tts.setHidden(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(steps).toEqual(['after-praise', 'next-task']);
  });
});

describe('tts: сказати нічим', () => {
  it('мова без записів (англійська): голосу немає, кожна фраза одразу «skipped», сценарій доходить до кінця мовчки', async () => {
    const { tts, audios, loads } = await ready();
    tts.setLanguage('en');
    expect(tts.getState().status).toBe('loading');
    await flush();
    expect(tts.getState()).toMatchObject({ status: 'no-voice', speaking: false });
    await expect(Promise.all([tts.speak('Well done!'), tts.speak('Three fish.', { interrupt: true })])).resolves.toEqual(['skipped', 'skipped']);
    const steps = praiseScript(tts.speak);
    await vi.advanceTimersByTimeAsync(500);
    expect(steps).toEqual(['after-praise', 'next-task']);
    expect(audios).toHaveLength(0);
    expect(loads).toEqual(['pl', 'en']); // вдруге не питаємо
    expect(tts.getDiagnostics().events[0]).toMatchObject({ lang: 'en', source: 'silent', reason: 'no-recordings', result: 'skipped' });
    tts.setLanguage('pl');
    expect(tts.getState().status).toBe('ready');
  });

  it('середовище без Audio: «no-voice», фрази «skipped», помилок немає', async () => {
    const { tts } = setup(null);
    expect(tts.getState().status).toBe('no-voice');
    tts.unlock();
    await expect(tts.speak('Brawo!')).resolves.toBe('skipped');
    expect(tts.getState().speaking).toBe(false);
  });
});

describe('tts: темп і гучність', () => {
  it('темп = «Tempo mowy» × множник фрази (звичайний 0,9 — запис як є), гучність — «Mowa»', async () => {
    const { tts, audios } = await ready();
    tts.setRate(1.08);
    tts.setVolume(0.5);
    void tts.speak('Trzynaście', { rate: 0.75 });
    await flush();
    expect(audios[0]?.playbackRate).toBeCloseTo(0.9);
    expect(audios[0]?.volume).toBe(0.5);
  });

  it('значення обмежуються розумними межами', async () => {
    const { tts } = await ready();
    tts.setRate(9);
    expect(tts.getState().rate).toBe(1.5);
    tts.setRate(0);
    expect(tts.getState().rate).toBe(0.5);
    tts.setVolume(3);
    expect(tts.getState().volume).toBe(1);
    tts.setVolume(-1);
    expect(tts.getState().volume).toBe(0);
  });
});

describe('tts: цифри в тексті', () => {
  it('у режимі розробки попереджає, що числа озвучують словами', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { tts } = await ready();
    void tts.speak('2 gruszki');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

/** Кроки, які встиг пройти сценарій «похвала → пауза → наступне завдання». */
function praiseScript(speak: (text: string) => Promise<'spoken' | 'cancelled' | 'skipped'>): string[] {
  const steps: string[] = [];
  startScript({ speak: (text) => speak(text), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }, async ({ say, wait }) => {
    await say('Brawo! Trzy.');
    steps.push('after-praise');
    await wait(500);
    steps.push('next-task');
  });
  return steps;
}
