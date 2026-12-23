import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipKey, splitSentences, type ClipManifest } from './clips';
import { setup } from './ttsFakes';
import { COUNT_GAP_MS } from './voice/rules';

const flush = () => vi.advanceTimersByTimeAsync(0);
const GAP = 100;

/** «Brawo!» і «Pięć jabłek.» записані, «Sześć gruszek.» — ні. */
const PL_CLIPS: ClipManifest = { clips: { brawo: 'b1', 'pięć jabłek': 'p5', siedem: 's7' } };

async function ready(manifest: ClipManifest = PL_CLIPS) {
  const t = setup({ manifests: { pl: manifest } }, { sentenceGapMs: GAP });
  await flush(); // маніфест завантажився
  t.tts.unlock();
  return t;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('clips: речення й ключі', () => {
  it('висловлювання ділиться на речення за . ! ? …', () => {
    expect(splitSentences('Brawo! Pięć jabłek.')).toEqual(['Brawo!', 'Pięć jabłek.']);
    expect(splitSentences('Ile jest?  Policz razem… Dobrze.')).toEqual(['Ile jest?', 'Policz razem…', 'Dobrze.']);
    expect(splitSentences('siedem')).toEqual(['siedem']);
    expect(splitSentences('   ')).toEqual([]);
    expect(splitSentences('  Tak!Nie.  Dobrze  ')).toEqual(['Tak!Nie.', 'Dobrze']); // ділимо лише на пробілі після знака
  });

  it('ключ: без регістру й крапки чи знака оклику в кінці; знак питання лишається', () => {
    expect(clipKey('Siedem.')).toBe('siedem');
    expect(clipKey('siedem')).toBe('siedem');
    expect(clipKey('Brawo!')).toBe('brawo');
    expect(clipKey('Pięć  jabłek.')).toBe('pięć jabłek');
    expect(clipKey('Ile jest?')).toBe('ile jest?');
    expect(clipKey('Policz razem…')).toBe('policz razem');
  });
});

describe('tts: записаний голос', () => {
  it('речення висловлювання — файл за файлом, із паузою; Promise — після останнього', async () => {
    const { tts, audios } = await ready();
    tts.setVolume(0.7);
    let result: string | undefined;
    void tts.speak('Brawo! Pięć jabłek.').then((r) => (result = r));
    await flush();
    expect(audios.map((a) => a.url)).toEqual(['audio/pl/b1.mp3']);
    expect(audios[0]).toMatchObject({ volume: 0.7, playbackRate: 1 });
    expect(tts.getState().speaking).toBe(true);
    audios[0]?.end();
    await vi.advanceTimersByTimeAsync(GAP - 1);
    expect(audios).toHaveLength(1); // пауза між реченнями
    await vi.advanceTimersByTimeAsync(1);
    expect(audios.map((a) => a.url)).toEqual(['audio/pl/b1.mp3', 'audio/pl/p5.mp3']);
    expect(result).toBeUndefined();
    audios[1]?.end();
    await flush();
    expect(result).toBe('spoken');
    expect(tts.getState().speaking).toBe(false);
  });

  it('речення, яке сказати нічим (збірка такого не пускає: voice:verify), пропускається, решта звучить', async () => {
    const { tts, audios, played } = await ready();
    const p = tts.speak('Sześć gruszek. Brawo!');
    await flush();
    expect(played()).toEqual(['b1']);
    audios[0]?.end();
    await expect(p).resolves.toBe('spoken');
    await expect(tts.speak('Sześć gruszek.')).resolves.toBe('skipped');
  });

  it('речення без власного запису каже правило мови наявними записами — із паузою', async () => {
    const { tts, audios, played } = await ready({ clips: { brawo: 'b1', trzy: 'n3', dwa: 'n2', jeden: 'n1' } });
    const p = tts.speak('Brawo! Trzy, dwa, jeden.');
    for (const [i, gap] of [GAP, COUNT_GAP_MS, COUNT_GAP_MS].entries()) {
      await flush();
      audios[i]?.end();
      await vi.advanceTimersByTimeAsync(gap - 1);
      expect(audios).toHaveLength(i + 1);
      await vi.advanceTimersByTimeAsync(1);
    }
    audios[3]?.end();
    await expect(p).resolves.toBe('spoken');
    expect(played()).toEqual(['b1', 'n3', 'n2', 'n1']);
  });

  it('темп «Tempo mowy» і повільніші пари: звичайний 0,9 — запис як є', async () => {
    const { tts, audios } = await ready();
    tts.setRate(1.2);
    void tts.speak('siedem', { rate: 0.75 });
    await flush();
    expect(audios[0]?.playbackRate).toBeCloseTo(1);
    audios[0]?.end();
    tts.setRate(0.9);
    void tts.speak('siedem', { rate: 0.8 });
    await flush();
    expect(audios[1]?.playbackRate).toBeCloseTo(0.8);
  });

  it('статус: маніфест у дорозі — loading, є записи — ready, немає — no-voice; маніфест мови вантажиться один раз', async () => {
    const { tts, loads } = await ready();
    expect(tts.getState().status).toBe('ready');
    tts.setLanguage('uk');
    expect(tts.getState().status).toBe('loading');
    await flush();
    expect(tts.getState().status).toBe('no-voice');
    tts.setLanguage('pl');
    expect(tts.getState().status).toBe('ready');
    expect(loads).toEqual(['pl', 'uk']);
  });

  it('офлайн: найчутніші записи мови гри докачуються після завантаження маніфеста і при поверненні до мови; мова без записів — ні', async () => {
    const { tts, packs } = await ready();
    expect(packs).toEqual(['pl']);
    tts.setLanguage('uk');
    await flush();
    expect(packs).toEqual(['pl']);
    tts.setLanguage('pl');
    expect(packs).toEqual(['pl', 'pl']);
  });

  it('записи однієї мови не грають іншою', async () => {
    const { tts, audios } = await ready();
    tts.setLanguage('uk');
    await flush();
    await expect(tts.speak('siedem')).resolves.toBe('skipped');
    expect(audios).toHaveLength(0);
  });

  it('фраза до завантаження маніфеста (повільна мережа телефона) чекає його й звучить записом, і та, що в черзі, теж', async () => {
    const t = setup({ manifests: { pl: PL_CLIPS }, slow: true }, { sentenceGapMs: GAP });
    t.tts.unlock();
    const p1 = t.tts.speak('siedem');
    void t.tts.speak('Brawo!');
    await vi.advanceTimersByTimeAsync(3000);
    expect(t.audios).toHaveLength(0);
    t.loaded();
    await flush();
    expect(t.played()).toEqual(['s7']);
    t.audios[0]?.end();
    await expect(p1).resolves.toBe('spoken');
    await flush();
    expect(t.played()).toEqual(['s7', 'b1']);
  });

  it('cancel() під час речення чи паузи між реченнями: «cancelled», далі нічого не грає', async () => {
    const { tts, audios } = await ready();
    const p1 = tts.speak('siedem');
    await flush();
    tts.cancel();
    await expect(p1).resolves.toBe('cancelled');
    expect(audios[0]?.paused).toBe(true);

    await vi.advanceTimersByTimeAsync(100);
    const p2 = tts.speak('Brawo! Pięć jabłek.');
    await flush();
    audios[1]?.end();
    tts.cancel(); // у паузі між реченнями
    await expect(p2).resolves.toBe('cancelled');
    await vi.advanceTimersByTimeAsync(GAP * 2);
    expect(audios).toHaveLength(2);
  });

  it('вкладку сховано → запис замовкає, фраза «skipped»', async () => {
    const { tts, audios } = await ready();
    const p = tts.speak('siedem');
    await flush();
    tts.setHidden(true);
    await expect(p).resolves.toBe('skipped');
    expect(audios[0]?.paused).toBe(true);
  });

  it('кожен дотик пробує «розблокувати» програвач записів (iOS): перша спроба могла не вдатися', async () => {
    const { tts, primes } = await ready();
    tts.unlock();
    expect(primes()).toBe(2);
  });
});
