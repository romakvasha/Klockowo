// Тести повного переліку реплік (V10a) — спільні для мов; файл на мову (domain.<мова>.test.ts), щоб мови перевірялись паралельно.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clipKey, splitSentences, type ClipManifest } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { setLanguage } from '../../speech/language';
import { templateOf } from '../../speech/voice/templates';
import { allSentences, type SentenceMap } from './domain';
import { playJourneys } from './journey';
import { coverage } from './verify';

/** Повний перебір: усе, що гра справді каже, є в переліку, і кожне речення з числом чи предметом розпізнано як шаблон.
 *  `manifest` — записи мови «лише записи»: кожне речення мусить чимось звучати. */
export function domainSuite(lang: Lang, manifest?: string): void {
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

    it.runIf(manifest !== undefined)('кожне речення можна сказати записами — браузерний голос не потрібен', () => {
      const { clips } = JSON.parse(manifest ?? '') as ClipManifest;
      expect(coverage(lang, clips, all.keys()).unvoiced).toEqual([]);
    });
  });
}
