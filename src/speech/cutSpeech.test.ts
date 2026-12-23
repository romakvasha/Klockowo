// V10c2: речення з вирізок у черзі голосу — один звук програвача; не склалося — те саме речення цілими записами.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClipManifest } from './clips';
import { EN, PL, setup, type FakeClips } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const GAP = 100;
const CLIPS: ClipManifest = {
  clips: {
    brawo: 'brawo', super: 'super', osiem: 'n8',
    'pięć…': ['a', 0, 0.5], '…dodać trzy…': ['b', 0.4, 1], '…równa się osiem': ['c', 1.2, 2.2],
  },
};
const SUM = 'Pięć dodać trzy równa się osiem.';
const JOINED = 'a [0–0.5] + b [0.4–1] + c [1.2–2.2]';
const names = (urls: string[]) => urls.map((url) => url.replaceAll('audio/pl/', '').replaceAll('.mp3', ''));

async function ready(fake: Partial<FakeClips> = {}, recordedOnly = true) {
  const t = setup([EN, PL], { sentenceGapMs: GAP, recordedOnly: new Set(recordedOnly ? ['pl'] : []) }, { manifests: { pl: CLIPS }, ...fake });
  await flush();
  t.tts.unlock();
  return { ...t, played: () => names(t.audios.map(({ url }) => url)) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('речення з вирізок', () => {
  it('звучить одним звуком між цілими записами; готується наперед; Promise — коли договорено', async () => {
    const t = await ready();
    let result: string | undefined;
    void t.tts.speak(`Brawo! ${SUM} Super!`).then((r) => (result = r));
    await flush();
    expect(t.played()).toEqual(['brawo']);
    expect(names(t.prefetches)).toContain(JOINED);
    t.audios[0]?.end();
    await vi.advanceTimersByTimeAsync(GAP);
    expect(t.played()).toEqual(['brawo', JOINED]);
    t.audios[1]?.end();
    await vi.advanceTimersByTimeAsync(GAP);
    expect(result).toBeUndefined();
    t.audios[2]?.end();
    await flush();
    expect(t.played()).toEqual(['brawo', JOINED, 'super']);
    expect(result).toBe('spoken');
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'mp3', files: ['brawo', 'a.mp3 + b.mp3 + c', 'super'] });
  });

  it('фраза чекає в черзі — її речення з вирізок уже складається', async () => {
    const t = await ready();
    void t.tts.speak('Brawo!');
    await flush();
    void t.tts.speak(SUM);
    expect(names(t.prefetches)).toContain(JOINED);
  });

  it('шматок не завантажився → те саме речення одним цілим записом, далі — решта; шматки вдруге не чекаємо', async () => {
    const t = await ready({ broken: { b: 'clip-timeout' } });
    const p = t.tts.speak(`${SUM} Super! ${SUM}`);
    await flush();
    for (const i of [1, 2, 3]) {
      t.audios[i]?.end();
      await vi.advanceTimersByTimeAsync(GAP);
    }
    await expect(p).resolves.toBe('spoken');
    expect(t.played()).toEqual([JOINED, 'n8', 'super', 'n8']);
    expect(t.synth.real).toHaveLength(0);
    expect(t.tts.getDiagnostics().events[0]).toMatchObject({ source: 'mp3', reason: 'clip-timeout', result: 'spoken' });
    expect(t.tts.getDiagnostics().events[0]?.error).toContain('a.mp3 + b.mp3 + c.mp3');
  });

  it('мова, де браузерний голос ще є: шматок не завантажився → речення каже він', async () => {
    const t = await ready({ broken: { c: 'clip-error' } }, false);
    void t.tts.speak(`${SUM} Super!`);
    await flush();
    expect(t.played()).toEqual([JOINED]);
    expect(t.synth.real.map((u) => u.text)).toEqual([`${SUM} Super!`]);
  });

  it('темп і гучність — як у звичайного запису; нова фраза перебиває одразу', async () => {
    const t = await ready();
    t.tts.setRate(0.72);
    t.tts.setVolume(0.5);
    void t.tts.speak(SUM);
    await flush();
    expect(t.audios[0]?.volume).toBe(0.5);
    expect(t.audios[0]?.playbackRate).toBeCloseTo(0.8); // 0,72 від звичайного 0,9
    void t.tts.speak('Super!', { interrupt: true });
    await flush();
    expect(t.audios[0]?.paused).toBe(true);
    expect(t.played()).toEqual([JOINED, 'super']);
  });
});
