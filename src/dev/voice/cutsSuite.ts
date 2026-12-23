// Тести справжніх записів і вирізок (V10c2, V10j) — спільні для мов; файл на мову (cuts.<мова>.test.ts), щоб мови перевірялись паралельно:
// лічба, приклади, «сусіди» й пари звучать повними реченнями, а не самими числами.
// Впав — після зміни записів чи правил голосу зробіть вирізки наново: node tools/voice/cuts.mjs --lang <мова>.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clipKey, isCuts, type ClipManifest, type Clips } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { setLanguage } from '../../speech/language';
import { addSentence, neighborAnswer, pairSum } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { templateOf } from '../../speech/voice/templates';
import { keysOf, voiceSentence, waysOf } from '../../speech/voice/voicing';
import { isCutKey } from './cuts';
import { allSentences } from './domain';

/** Приклади, пари й «сусіди» — id однакові в усіх мовах. */
const SUMS: ReadonlySet<string> = new Set(['addSentence', 'pairSum', 'neighborAnswer']);

/** `recorded`, `cuts` — вміст voice/manifests/<мова>.json і <мова>.cuts.json. */
export function cutsSuite(lang: Lang, recorded: string, cuts: string): void {
  const parts: unknown = JSON.parse(cuts);
  const all: Clips = { ...(isCuts(parts) ? parts : {}), ...(JSON.parse(recorded) as ClipManifest).clips };
  const grade = (text: string) => voiceSentence(lang, all, text)?.grade ?? 'none';
  /** Речення, які звучать не повністю. */
  const shortened = (texts: readonly string[]) => texts.filter((text) => !['whole', 'same', 'cut'].includes(grade(text)));

  describe(`вирізки — ${lang}`, () => {
    let sentences: string[];
    beforeAll(async () => {
      setLanguage(lang);
      sentences = [...(await allSentences()).keys()];
    }, 60_000);
    afterAll(() => setLanguage('pl'));

    it('кожна вирізка — частина речення, яку правила справді просять', () => {
      expect(isCuts(parts)).toBe(true);
      const anywhere = upTo(20).map((n) => row(n, n, n)); // ряди в грі бувають будь-які: число може стояти на кожному місці
      const asked = new Set([...sentences, ...anywhere].flatMap((text) => waysOf(lang, clipKey(text)).flatMap((way) => way.parts.flatMap(keysOf))));
      expect(Object.keys(parts as object).filter((key) => !isCutKey(key) || !asked.has(key))).toEqual([]);
    });

    it('ряди чисел — одним реченням, а не число за числом', () => {
      const list = rows();
      expect(list.length).toBeGreaterThan(500);
      expect(list.filter((text) => !['whole', 'cut'].includes(grade(text))).length).toBeLessThan(list.length / 100);
    });

    it('приклади, пари й «сусіди» — повним реченням', () => {
      const list = sentences.filter((text) => SUMS.has(templateOf(lang, clipKey(text))?.id ?? '') && waysOf(lang, clipKey(text)).some((way) => way.grade === 'cut'));
      expect(list.length).toBeGreaterThan(1000);
      expect(shortened(list).length).toBeLessThan(list.length / 100);
      expect(shortened([addSentence(7, 8), addSentence(34, 5), pairSum(2, 18), neighborAnswer(34, 10)])).toEqual([]);
    });
  });
}

const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
const row = (...numbers: number[]) => numbers.map((n) => numberWords(n)).join(', ');

/** Усі ряди з двох і трьох чисел 0–10 та лічба по порядку до 20. */
function rows(): string[] {
  const pairs = upTo(10).flatMap((a) => upTo(10).filter((b) => b !== a).map((b) => [a, b] as const));
  return [
    ...pairs.map(([a, b]) => row(a, b)),
    ...pairs.flatMap(([a, b]) => upTo(10).filter((c) => c !== a && c !== b).map((c) => row(a, b, c))),
    ...upTo(18).map((n) => row(n, n + 1, n + 2)),
  ];
}
