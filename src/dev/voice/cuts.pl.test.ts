// Справжні польські записи й вирізки (V10c2): лічба, приклади, «сусіди» й пари звучать повними реченнями, а не самими числами.
// Впав — після зміни записів чи правил голосу зробіть вирізки наново: node tools/voice/cuts.mjs --lang pl.
import { beforeAll, describe, expect, it } from 'vitest';
import { clipKey, isCuts, type Clips } from '../../speech/clips';
import { addSentence, neighborAnswer, pairSum } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import cutsJson from '../../speech/voice/manifests/pl.cuts.json?raw';
import recordedJson from '../../speech/voice/manifests/pl.json?raw';
import { keysOf, voiceSentence, waysOf } from '../../speech/voice/voicing';
import { isCutKey } from './cuts';
import { allSentences } from './domain';

const cuts: unknown = JSON.parse(cutsJson);
const { clips: recorded } = JSON.parse(recordedJson) as { clips: Clips };
const all: Clips = { ...(isCuts(cuts) ? cuts : {}), ...recorded };
const grade = (text: string) => voiceSentence('pl', all, text)?.grade;
/** Речення, які звучать не повністю. */
const shortened = (texts: Iterable<string>) => [...texts].filter((text) => !['whole', 'same', 'cut'].includes(grade(text) ?? ''));

describe('вирізки польською', () => {
  let sentences: string[];
  beforeAll(async () => {
    sentences = [...(await allSentences()).keys()];
  }, 60_000);

  it('кожна вирізка — частина речення, яку правила справді просять', () => {
    expect(isCuts(cuts)).toBe(true);
    const asked = new Set(sentences.concat(rows()).flatMap((text) => waysOf('pl', clipKey(text)).flatMap(({ parts }) => parts.flatMap(keysOf))));
    expect(Object.keys(cuts as object).filter((key) => !isCutKey(key) || !asked.has(key))).toEqual([]);
  });

  it('ряди чисел — одним реченням, а не число за числом', () => {
    const list = rows();
    expect(list.length).toBeGreaterThan(500);
    expect(list.filter((text) => !['whole', 'cut'].includes(grade(text) ?? '')).length).toBeLessThan(list.length / 100);
  });

  it('приклади, пари й «сусіди» — повним реченням', () => {
    const list = sentences.filter((text) => / dodać | i .+ to |, o (jeden|dziesięć) (więcej|mniej) to /.test(text) && waysOf('pl', clipKey(text)).some((way) => way.grade === 'cut'));
    expect(list.length).toBeGreaterThan(1000);
    expect(shortened(list).length).toBeLessThan(list.length / 100);
    for (const text of [addSentence(7, 8), addSentence(34, 5), pairSum(2, 18), neighborAnswer(34, 10)]) expect(shortened([text])).toEqual([]);
  });
});

/** Усі ряди з двох і трьох чисел 0–10 та лічба по порядку до 20. */
function rows(): string[] {
  const row = (...numbers: number[]) => numbers.map((n) => numberWords(n)).join(', ');
  const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
  const pairs = upTo(10).flatMap((a) => upTo(10).filter((b) => b !== a).map((b) => [a, b] as const));
  return [
    ...pairs.map(([a, b]) => row(a, b)),
    ...pairs.flatMap(([a, b]) => upTo(10).filter((c) => c !== a && c !== b).map((c) => row(a, b, c))),
    ...upTo(18).map((n) => row(n, n + 1, n + 2)),
  ];
}
