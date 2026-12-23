import { describe, expect, it } from 'vitest';
import { clipKey, type Clips } from '../../speech/clips';
import { voiceSentence } from '../../speech/voice/voicing';
import { donors, isCutKey, neededCuts, partsIn, wordsOf } from './cuts';
import type { Heard } from './journey';
import { heardShares, withUnits } from './units';

const recorded = (...sentences: string[]): Clips => Object.fromEntries(sentences.map((s, i) => [clipKey(s), `f${i}`]));

describe('вирізки: що дає записане речення', () => {
  it('partsIn: приклад, пара, ряд і «сусіди» діляться на частини за правилами голосу', () => {
    const parts = (text: string, lang: 'pl' | 'uk' = 'pl') => partsIn(lang, clipKey(text));
    expect(parts('Siedem dodać osiem równa się piętnaście.')).toEqual(['siedem…', '…dodać osiem…', '…równa się piętnaście']);
    expect(parts('Trzydzieści cztery dodać pięć równa się trzydzieści dziewięć.')?.[0]).toBe('trzydzieści cztery… (dodać)');
    expect(parts('Trzydzieści cztery i pięć to trzydzieści dziewięć.')?.[0]).toBe('trzydzieści cztery… (i)');
    expect(parts('Trzy, cztery, pięć.')).toEqual(['trzy,…', '…cztery,…', '…pięć']);
    expect(parts('Trzydzieści cztery, o dziesięć więcej to czterdzieści cztery.')).toEqual(['trzydzieści cztery', '…o dziesięć więcej…', '…to czterdzieści cztery']);
    expect(parts('Daj misiowi osiem truskawek.')).toEqual(['daj misiowi…', '…osiem truskawek']);
    expect(parts('Brawo!')).toBeNull();
    expect(parts("Два й три — це п'ять.", 'uk')).toEqual(['два… (й)', '…й три…', "…це п'ять"]);
  });

  it('wordsOf: лише ті слова, які в частині чути', () => {
    expect(wordsOf('trzydzieści cztery… (dodać)')).toEqual(['trzydzieści', 'cztery']);
    expect(wordsOf('…cztery,…')).toEqual(['cztery']);
    expect(wordsOf("…це п'ять")).toEqual(['це', "п'ять"]);
    expect([isCutKey('…to pięć'), isCutKey('pięć')]).toEqual([true, false]);
  });
});

describe('вирізки: чого бракує', () => {
  const NONE: Heard = new Map();
  const NUMBERS = recorded('Siedem.', 'Osiem.', 'Dziewięć.');

  it('neededCuts: лише для речень без власного запису, разом із запасними; ряди — з почутого', () => {
    const clips = { ...NUMBERS, ...recorded('Dwa dodać dwa równa się cztery.') };
    const needed = neededCuts('pl', clips, ['Dwa dodać dwa równa się cztery.', 'Trzy i cztery to siedem.', 'Sześć, o jeden więcej to siedem.'], new Map([['Brawo! Osiem, dziewięć.', 3]]));
    expect([...needed.keys()]).toEqual([
      'trzy…', '…i cztery…', '…to siedem', '…o jeden więcej…',
      'osiem,…', '…dziewięć', '…osiem,…', '…osiem', 'dziewięć,…', '…dziewięć,…', // ряд буває й інший — тож кожне число на кожному місці
    ]);
    expect([...(needed.get('…to siedem') ?? [])]).toEqual(['pairSum', 'neighborAnswer']);
  });

  it('donors: найменше речень, що дають усе, чого бракує; з ними всі речення складаються', () => {
    const wanted = ['Trzy dodać cztery równa się siedem.', 'Trzy dodać pięć równa się osiem.', 'Cztery dodać trzy równa się siedem.'];
    const have: Clips = { 'cztery…': ['x', 0, 1], '…dodać trzy…': ['x', 1, 2] };
    const list = donors('pl', have, wanted, NONE);
    expect(list.map(({ text, cuts }) => [text, cuts])).toEqual([
      ['Trzy dodać pięć równa się osiem.', ['trzy…', '…dodać pięć…', '…równa się osiem']], // дають порівну — коротше речення дешевше
      ['Trzy dodać cztery równa się siedem.', ['…dodać cztery…', '…równa się siedem']],
    ]);
    const after = withUnits(have, list);
    expect(wanted.map((text) => voiceSentence('pl', after, text)?.grade)).toEqual(['whole', 'whole', 'cut']);
  });

  it('donors: речення з предметами не дописуємо — для них є пакет things', () => {
    expect(donors('pl', {}, ['Daj misiowi osiem truskawek.', 'Miś ma pięć jabłek.'], NONE)).toEqual([]);
  });

  it('heardShares рахує й те, що складеться з вирізок донора', () => {
    const heard: Heard = new Map([['Trzy dodać pięć równa się osiem.', 1], ['Osiem.', 3]]);
    const units = [{ key: 'x', text: 'X.', cuts: ['trzy…', '…dodać pięć…', '…równa się osiem'] }];
    expect(heardShares('pl', NUMBERS, heard)).toMatchObject({ whole: 75, short: 25, cut: 0 });
    expect(heardShares('pl', withUnits(NUMBERS, units), heard)).toMatchObject({ whole: 75, cut: 25 });
  });
});
