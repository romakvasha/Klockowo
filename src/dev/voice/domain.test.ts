import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import manifestPl from '../../../public/audio/pl/manifest.json?raw';
import { clipKey, splitSentences } from '../../speech/clips';
import { setLanguage } from '../../speech/language';
import { templateOf } from '../../speech/voice/templates';
import { voiceSentence } from '../../speech/voice/voicing';
import { allSentences, type SentenceMap } from './domain';
import { playJourneys } from './journey';

/** Повний перебір реплік (V10a): усе, що гра справді каже, є в переліку, і кожне речення з числом чи предметом розпізнано як шаблон. */
for (const lang of ['pl', 'uk'] as const) {
  describe(`повний перелік реплік — ${lang}`, () => {
    let all: SentenceMap;
    beforeAll(async () => {
      setLanguage(lang);
      all = await allSentences();
    }, 60_000);
    afterAll(() => setLanguage('pl'));

    it('модель гри не каже нічого поза переліком (списки чисел — окремо: число за числом)', async () => {
      const keys = new Set([...all.keys()].map(clipKey));
      const outside = new Set<string>();
      for (const text of (await playJourneys({ children: 3 })).keys()) {
        for (const sentence of splitSentences(text)) {
          const key = clipKey(sentence);
          if (!keys.has(key) && templateOf(lang, key)?.id !== 'numberList') outside.add(sentence);
        }
      }
      expect([...outside]).toEqual([]);
    }, 60_000);

    it('поза шаблонами — лише сталі репліки', () => {
      const fixed = [...new Set([...all.keys()].map(clipKey))].filter((key) => templateOf(lang, key) === null);
      expect(fixed.length).toBeGreaterThan(80);
      expect(fixed.length).toBeLessThan(110);
      expect(all.size).toBeGreaterThan(20_000);
    });

    // Українській ще бракує сталих реплік (V10j): тоді список тут має спорожніти, а мова — стати в один ряд із польською
    it.runIf(lang === 'pl')('кожне речення можна сказати записами — браузерний голос не потрібен', () => {
      const { clips } = JSON.parse(manifestPl) as { clips: Record<string, string> };
      expect([...all.keys()].filter((sentence) => voiceSentence(lang, clips, sentence) === null)).toEqual([]);
    });
  });
}
