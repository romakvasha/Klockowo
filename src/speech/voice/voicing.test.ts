import { afterEach, describe, expect, it } from 'vitest';
import { clipKey, type Clips } from '../clips';
import { setLanguage } from '../language';
import * as L from '../lines';
import { ANIMALS, OBJECTS } from '../nouns';
import { numberWords } from '../numberWords';
import { storyCombine, storyJoin } from '../stories';
import { templateOf } from './templates';
import { soundOf, voiceSentence, voiceText } from './voicing';

/** Маніфест, де записано лише ці фрази; файл = ключ, щоб бачити, що зіграє. */
const recorded = (...phrases: string[]): Clips => Object.fromEntries(phrases.map((p) => [clipKey(p), clipKey(p)]));
/** Вирізки з цими ключами; файл — теж ключ. */
const cuts = (...keys: string[]): Clips => Object.fromEntries(keys.map((key) => [key, [key, 0.1, 0.7]]));
const NUMBERS = () => recorded(...Array.from({ length: 101 }, (_, n) => numberWords(n)));
/** « + » — шматки одного звуку, « | » — окремі записи. */
const say = (lang: 'pl' | 'uk', clips: Clips, text: string) => {
  const v = voiceSentence(lang, clips, text);
  return v ? `${v.grade}: ${v.parts.map((p) => p.pieces.map(({ file }) => file).join(' + ')).join(' | ')}` : null;
};
const gaps = (lang: 'pl' | 'uk', clips: Clips, text: string) => voiceSentence(lang, clips, text)?.parts.map((p) => p.pieces.map(({ gapMs }) => gapMs));

afterEach(() => setLanguage('pl'));

describe('правила голосу — польська', () => {
  const sum = L.addSentence(34, 5);

  it('цілий запис завжди перший', () => {
    expect(say('pl', { ...NUMBERS(), ...recorded(sum) }, sum)).toBe('whole: trzydzieści cztery dodać pięć równa się trzydzieści dziewięć');
  });

  it('приклад: іншими словами → вирізки одним звуком → сама відповідь', () => {
    const tail = cuts('…dodać pięć…', '…równa się trzydzieści dziewięć');
    const all = { ...NUMBERS(), ...tail, ...cuts('trzydzieści cztery… (dodać)') };
    expect(say('pl', { ...all, ...recorded(L.pairSum(34, 5)) }, sum)).toBe('same: trzydzieści cztery i pięć to trzydzieści dziewięć');
    expect(say('pl', all, sum)).toBe('cut: trzydzieści cztery… (dodać) + …dodać pięć… + …równa się trzydzieści dziewięć');
    expect(gaps('pl', all, sum)).toEqual([[0, 110, 0]]);
    expect(say('pl', { ...NUMBERS(), ...tail }, sum)).toBe('cut: trzydzieści cztery + …dodać pięć… + …równa się trzydzieści dziewięć');
    expect(say('pl', { ...NUMBERS(), ...cuts('…dodać pięć…') }, sum)).toBe('short: trzydzieści dziewięć');
  });

  it('малі приклади й пари: перше число спільне; без нього коротше — відповідь', () => {
    const all = { ...NUMBERS(), ...cuts('siedem…', '…dodać osiem…', '…równa się piętnaście', '…i osiem…', '…to piętnaście') };
    expect(say('pl', all, L.addSentence(7, 8))).toBe('cut: siedem… + …dodać osiem… + …równa się piętnaście');
    expect(say('pl', all, L.pairSum(7, 8))).toBe('cut: siedem… + …i osiem… + …to piętnaście');
    const { 'siedem…': _, ...rest } = all;
    expect(say('pl', rest, L.addSentence(7, 8))).toBe('short: piętnaście');
  });

  it('ряд чисел — одним реченням із вирізок (рід лічильний), без вирізок — число за числом', () => {
    const row = 'Trzy, cztery, dwadzieścia dwie.';
    const all = { ...NUMBERS(), ...cuts('trzy,…', '…cztery,…', 'cztery,…', '…dwadzieścia dwa') };
    expect(say('pl', all, row)).toBe('cut: trzy,… + …cztery,… + …dwadzieścia dwa');
    expect(gaps('pl', all, row)).toEqual([[200, 200, 0]]);
    expect(say('pl', { ...NUMBERS(), ...cuts('trzy,…', 'cztery,…') }, row)).toBe('cut: trzy,… + cztery,… + dwadzieścia dwa');
    expect(say('pl', NUMBERS(), row)).toBe('same: trzy | cztery | dwadzieścia dwa');
    expect(voiceSentence('pl', NUMBERS(), 'Trzy, cztery.')?.parts.map((p) => p.gapMs)).toEqual([320, 0]);
  });

  it('«сусіди»: число окремим записом, решта — вирізки, після коми — пауза', () => {
    const all = { ...NUMBERS(), ...cuts('…o dziesięć więcej…', '…to czterdzieści cztery') };
    expect(say('pl', all, L.neighborAnswer(34, 10))).toBe('cut: trzydzieści cztery + …o dziesięć więcej… + …to czterdzieści cztery');
    expect(gaps('pl', all, L.neighborAnswer(34, 10))).toEqual([[330, 120, 0]]);
  });

  it('soundOf: запис — адресою, речення з вирізок — шматками з межами', () => {
    const sound = (clips: Clips, text: string) => voiceSentence('pl', clips, text)?.parts.map((part) => soundOf(part, (file) => `${file}.mp3`));
    expect(sound(recorded('Brawo!'), 'Brawo!')).toEqual(['brawo.mp3']);
    expect(sound({ ...NUMBERS(), ...cuts('trzy,…') }, 'Trzy, cztery.')).toEqual([[{ url: 'trzy,….mp3', cut: [0.1, 0.7], gapMs: 200 }, { url: 'cztery.mp3', gapMs: 0 }]]);
  });

  it('предмети: знахідний «jedną rybkę» окремим реченням стає «jedna rybka»', () => {
    const things = recorded(L.quantityLine(1, OBJECTS.rybka), L.quantityLine(3, OBJECTS.lodka));
    const [, picture] = [...storyCombine('rybka', 'lodka', 1, 3).split('. ')];
    expect(say('pl', { ...NUMBERS(), ...things }, `${picture}.`)).toBe('same: jedna rybka | trzy łódki');
    expect(say('pl', NUMBERS(), `${picture}.`)).toBe('short: jeden | trzy');
  });

  it('«Jest / Są» — за граматикою числа', () => {
    const line = (n: number) => L.quantityLine(n, OBJECTS.jablko);
    for (const n of [2, 5, 22, 25]) expect(say('pl', recorded(L.thereIs(n, OBJECTS.jablko)), line(n))).toBe(`same: ${clipKey(L.thereIs(n, OBJECTS.jablko))}`);
  });

  it('повторення в чужому світі: «Policz rybki» — запрошенням місії', () => {
    const mission = recorded('Rybki zgubiły drogę do domu!', 'Muszelki czekają na ciebie!', 'Pomożesz je policzyć?', 'Dotykaj po kolei.');
    expect(voiceText('pl', mission, L.countTouch(OBJECTS.muszelka), 220)).toMatchObject({
      parts: [
        { pieces: [{ file: 'muszelki czekają na ciebie' }], gapMs: 220 },
        { pieces: [{ file: 'dotykaj po kolei' }], gapMs: 220 },
        { pieces: [{ file: 'pomożesz je policzyć?' }], gapMs: 0 },
      ],
      missing: [],
    });
    expect(say('pl', mission, 'Policz rybki.')).toBe('same: rybki zgubiły drogę do domu');
  });

  it('підказки з тваринкою: шматок і предмети, інакше самі предмети чи число', () => {
    const line = L.animalHas(ANIMALS.mis, 5, OBJECTS.marchewka);
    const has = { ...NUMBERS(), ...cuts('miś ma…'), ...recorded('Pięć marchewek.') };
    expect(say('pl', { ...has, ...cuts('…pięć marchewek') }, line)).toBe('cut: miś ma… + …pięć marchewek');
    expect(say('pl', has, line)).toBe('cut: miś ma… + pięć marchewek');
    expect(say('pl', { ...NUMBERS(), ...recorded('Pięć marchewek.') }, line)).toBe('short: pięć marchewek');
    expect(say('pl', NUMBERS(), line)).toBe('short: pięć');
  });

  it('стала репліка без запису — null і потрапляє в missing', () => {
    expect(say('pl', NUMBERS(), 'Brawo!')).toBeNull();
    expect(voiceText('pl', NUMBERS(), 'Brawo! Pięć i trzy to osiem.', 220)).toMatchObject({ missing: ['Brawo!'], parts: [{ pieces: [{ file: 'osiem' }], gapMs: 0 }] });
  });
});

describe('правила голосу — українська', () => {
  it('ті самі правила зі своїми словами', () => {
    setLanguage('uk');
    const clips = { ...NUMBERS(), ...recorded("П'ять рибок.", 'Одна рибка.', 'Скільки разом?', 'А що далі?') };
    expect(say('uk', clips, L.addSentence(34, 5))).toBe("short: тридцять дев'ять");
    expect(say('uk', { ...clips, ...recorded(L.pairSum(2, 3)) }, L.addSentence(2, 3))).toBe("same: два й три — це п'ять");
    expect(say('uk', clips, L.twoGroups(5, 1, OBJECTS.rybka).split('. ')[0] ?? '')).toBe("same: п'ять рибок | одна рибка");
    expect(say('uk', clips, L.startFrom(23))).toBe('same: двадцять три | а що далі?');
    expect(say('uk', clips, storyJoin('lodka', 2, 1).arrival)).toBe('short: один');
  });

  it('вирізки: «й» чи «і» — з наступним числом, перед «це» — довша пауза', () => {
    setLanguage('uk');
    const all = { ...NUMBERS(), ...cuts('два… (додати)', '…додати три…', 'два… (й)', '…й три…', "…це п'ять") };
    expect(say('uk', all, L.addSentence(2, 3))).toBe("cut: два… (додати) + …додати три… + …це п'ять");
    expect(say('uk', all, L.pairSum(2, 3))).toBe("cut: два… (й) + …й три… + …це п'ять");
    expect(gaps('uk', all, L.pairSum(2, 3))).toEqual([[20, 220, 0]]);
  });

  it('кожен шаблон рядків розпізнано під тим самим id, що й польською', () => {
    const samples = () => ({
      addSentence: L.addSentence(34, 5), pairSum: L.pairSum(3, 4), neighborAnswer: L.neighborAnswer(34, 10), placeValue: L.placeValue(47), houseQuestion: L.houseQuestion(8, 3),
      sumQuestion: L.sumQuestion(3, 2), findNumber: L.findNumber(47), writeDigit: L.writeDigit(7), buildNumber: L.buildNumber(21), startFrom: L.startFrom(3), howManyMissing: L.howManyMissing(10),
      thereIs: L.thereIs(3, OBJECTS.rozgwiazda), quantity: L.quantityLine(5, OBJECTS.rozgwiazda), feedAnimal: L.feedAnimal(ANIMALS.sowa, 1, OBJECTS.gruszka),
      animalHas: L.animalHas(ANIMALS.sowa, 4, OBJECTS.gruszka), whoHas: L.whoHasLess(OBJECTS.jablko), paintDigit: L.paintDigit(5), allWithDigit: L.allWithDigit(5),
      packInstruction: L.packInstruction(OBJECTS.jagoda), howManyTogether: L.howManyTogether(OBJECTS.jagoda), missionLine: L.missionLine('motyl', OBJECTS.motyl).split('! ')[0] ?? '',
    });
    for (const lang of ['pl', 'uk'] as const) {
      setLanguage(lang);
      for (const [id, text] of Object.entries(samples())) expect(`${id} ${templateOf(lang, clipKey(text))?.id}`).toBe(`${id} ${id}`);
    }
  });
});
