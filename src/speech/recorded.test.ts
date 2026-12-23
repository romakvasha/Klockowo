import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipKey, splitSentences, type ClipManifest } from './clips';
import { clipWatchdogMs } from './tts';
import { EN, PL, setup } from './ttsFakes';

const flush = () => vi.advanceTimersByTimeAsync(0);
const GAP = 100;

/** «Brawo!» і «Pięć jabłek.» записані, «Sześć gruszek.» — ні. */
const PL_CLIPS: ClipManifest = { clips: { brawo: 'b1', 'pięć jabłek': 'p5', siedem: 's7' } };

async function ready(manifest: ClipManifest = PL_CLIPS, voices = [EN, PL], refuse = false) {
  const t = setup(voices, { sentenceGapMs: GAP }, { manifests: { pl: manifest }, refuse });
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
  it('усе висловлювання записано → речення з файлів одне за одним, синтез мовчить; Promise — після останнього', async () => {
    const { synth, tts, audios } = await ready();
    tts.setVolume(0.7);
    let result: string | undefined;
    void tts.speak('Brawo! Pięć jabłek.').then((r) => (result = r));
    await flush();
    expect(audios.map((a) => a.url)).toEqual(['audio/pl/b1.mp3']);
    expect(audios[0]).toMatchObject({ played: true, volume: 0.7, playbackRate: 1 });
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
    expect(synth.real).toHaveLength(0);
    expect(tts.getState().speaking).toBe(false);
  });

  it('бракує одного речення → усе висловлювання каже браузерний голос (без змішування)', async () => {
    const { synth, tts, audios } = await ready();
    void tts.speak('Brawo! Sześć gruszek.');
    await flush();
    expect(audios).toHaveLength(0);
    expect(synth.real.map((u) => u.text)).toEqual(['Brawo! Sześć gruszek.']);
  });

  it('речення без власного запису каже правило мови наявними записами — із паузою, без браузерного голосу', async () => {
    const { synth, tts, audios } = await ready({ clips: { brawo: 'b1', trzy: 'n3', dwa: 'n2', jeden: 'n1' } });
    const p = tts.speak('Brawo! Trzy, dwa, jeden.');
    for (const [i, gap] of [GAP, 320, 320].entries()) {
      await flush();
      audios[i]?.end();
      await vi.advanceTimersByTimeAsync(gap - 1);
      expect(audios).toHaveLength(i + 1);
      await vi.advanceTimersByTimeAsync(1);
    }
    audios[3]?.end();
    await expect(p).resolves.toBe('spoken');
    expect(audios.map((a) => a.url)).toEqual(['b1', 'n3', 'n2', 'n1'].map((f) => `audio/pl/${f}.mp3`));
    expect(synth.real).toHaveLength(0);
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

  it('статус recorded: частина / усе; для мови без записів — none; маніфест мови вантажиться один раз', async () => {
    const { tts, loads } = await ready();
    expect(tts.getState().recorded).toBe('partial');
    tts.setLanguage('uk');
    expect(tts.getState().recorded).toBe('none');
    await flush();
    expect(tts.getState().recorded).toBe('none');
    tts.setLanguage('pl');
    expect(tts.getState().recorded).toBe('partial');
    expect(loads).toEqual(['pl', 'uk']);
    const full = await ready({ ...PL_CLIPS, complete: true });
    expect(full.tts.getState().recorded).toBe('complete');
  });

  it('офлайн: найчутніші записи мови гри докачуються після завантаження маніфеста і при поверненні до мови; мова без записів — ні', async () => {
    const { tts, warms } = await ready();
    expect(warms).toEqual(['pl']);
    tts.setLanguage('uk');
    await flush();
    expect(warms).toEqual(['pl']);
    tts.setLanguage('pl');
    expect(warms).toEqual(['pl', 'pl']);
  });

  it('записи однієї мови не грають іншою', async () => {
    const { synth, tts, audios } = await ready(PL_CLIPS, [EN, PL, { name: 'uk', lang: 'uk-UA', voiceURI: 'uk' }]);
    tts.setLanguage('uk');
    await vi.advanceTimersByTimeAsync(100);
    void tts.speak('siedem');
    await flush();
    expect(audios).toHaveLength(0);
    expect(synth.real.map((u) => u.text)).toEqual(['siedem']);
  });

  it('«Nagrany głos» вимкнено → лише браузерний голос', async () => {
    const { synth, tts, audios } = await ready();
    tts.setUseRecorded(false);
    void tts.speak('siedem');
    await flush();
    expect(audios).toHaveLength(0);
    expect(synth.real).toHaveLength(1);
  });

  it('файл не зіграв посеред висловлювання → решту (з цього речення) каже браузерний голос', async () => {
    const { synth, tts, audios } = await ready();
    const p = tts.speak('Brawo! Pięć jabłek.');
    await flush();
    audios[0]?.end();
    await vi.advanceTimersByTimeAsync(GAP);
    audios[1]?.onerror?.();
    expect(audios[1]?.paused).toBe(true);
    expect(synth.real.map((u) => u.text)).toEqual(['Pięć jabłek.']);
    synth.end();
    await expect(p).resolves.toBe('spoken');
  });

  it('play() відхилено (iOS без дотику) → браузерний голос, гра не зависає', async () => {
    const { synth, tts } = await ready(PL_CLIPS, [EN, PL], true);
    const p = tts.speak('siedem');
    await flush();
    expect(synth.real.map((u) => u.text)).toEqual(['siedem']);
    synth.end();
    await expect(p).resolves.toBe('spoken');
  });

  it('файл не вантажиться (play() не вирішується) → за 15 с браузерний голос', async () => {
    const t = setup([EN, PL], { sentenceGapMs: GAP }, { manifests: { pl: PL_CLIPS }, hang: true });
    await flush();
    t.tts.unlock();
    void t.tts.speak('siedem');
    await vi.advanceTimersByTimeAsync(14999);
    expect(t.synth.real).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.synth.real.map((u) => u.text)).toEqual(['siedem']);
  });

  it('запис уже грає: сторож — за тривалістю, довге речення не обривається на 15-й секунді', async () => {
    const t = setup([EN, PL], { sentenceGapMs: GAP }, { manifests: { pl: PL_CLIPS }, duration: 14 });
    await flush();
    t.tts.unlock();
    void t.tts.speak('siedem');
    await vi.advanceTimersByTimeAsync(17000);
    expect(t.synth.real).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000); // 14 с + 4 с запасу — подія end загубилась
    expect(t.synth.real.map((u) => u.text)).toEqual(['siedem']);
  });

  it('clipWatchdogMs: тривалість / темп + 4 с; невідома тривалість — 30 с', () => {
    expect(clipWatchdogMs(2, 1)).toBe(6000);
    expect(clipWatchdogMs(2, 0.5)).toBe(8000);
    expect(clipWatchdogMs(NaN, 1)).toBe(30000);
    expect(clipWatchdogMs(Infinity, 1)).toBe(30000);
    expect(clipWatchdogMs(undefined, 1)).toBe(30000);
  });

  it('фраза до завантаження маніфеста (повільна мережа телефона) чекає його й звучить записом, і та, що в черзі, теж', async () => {
    const t = setup([EN, PL], { sentenceGapMs: GAP }, { manifests: { pl: PL_CLIPS }, slow: true });
    t.tts.unlock();
    const p1 = t.tts.speak('siedem');
    void t.tts.speak('Brawo!');
    await vi.advanceTimersByTimeAsync(3000);
    expect(t.synth.real).toHaveLength(0);
    expect(t.audios).toHaveLength(0);
    t.loaded();
    await flush();
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3']);
    t.audios[0]?.end();
    await expect(p1).resolves.toBe('spoken');
    await flush();
    expect(t.audios.map((a) => a.url)).toEqual(['audio/pl/s7.mp3', 'audio/pl/b1.mp3']);
    expect(t.synth.real).toHaveLength(0);
  });

  it('маніфест не приходить → фраза чекає не довше 6 с, далі браузерний голос', async () => {
    const t = setup([EN, PL], { sentenceGapMs: GAP }, { manifests: { pl: PL_CLIPS }, slow: 'never' });
    t.tts.unlock();
    void t.tts.speak('siedem');
    await vi.advanceTimersByTimeAsync(5999);
    expect(t.synth.real).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.synth.real.map((u) => u.text)).toEqual(['siedem']);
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

  it('браузерного голосу мови немає: записане звучить, незаписане — «skipped»', async () => {
    const { tts, audios } = await ready(PL_CLIPS, [EN]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(tts.getState().status).toBe('no-voice');
    const p = tts.speak('siedem');
    await flush();
    audios[0]?.end();
    await expect(p).resolves.toBe('spoken');
    await expect(tts.speak('osiem')).resolves.toBe('skipped');
  });

  it('кожен дотик пробує «розблокувати» програвач записів (iOS): перша спроба могла не вдатися', async () => {
    const { tts, primes } = await ready();
    tts.unlock();
    expect(primes()).toBe(2);
  });
});
