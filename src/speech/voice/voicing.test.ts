import { afterEach, describe, expect, it } from 'vitest';
import { clipKey } from '../clips';
import { setLanguage } from '../language';
import * as L from '../lines';
import { ANIMALS, OBJECTS } from '../nouns';
import { numberWords } from '../numberWords';
import { storyCombine, storyJoin } from '../stories';
import { templateOf } from './templates';
import { voiceSentence, voiceText } from './voicing';

/** Маніфест, де записано лише ці фрази; файл = ключ, щоб бачити, що зіграє. */
const recorded = (...phrases: string[]) => Object.fromEntries(phrases.map((p) => [clipKey(p), clipKey(p)]));
const NUMBERS = () => recorded(...Array.from({ length: 101 }, (_, n) => numberWords(n)));
const say = (lang: 'pl' | 'uk', clips: Record<string, string>, text: string) => {
  const v = voiceSentence(lang, clips, text);
  return v ? `${v.grade}: ${v.parts.map((p) => p.file).join(' | ')}` : null;
};

afterEach(() => setLanguage('pl'));

describe('правила голосу — польська', () => {
  const sum = L.addSentence(34, 5);

  it('цілий запис завжди перший', () => {
    expect(say('pl', { ...NUMBERS(), ...recorded(sum) }, sum)).toBe('whole: trzydzieści cztery dodać pięć równa się trzydzieści dziewięć');
  });

  it('приклад: іншими словами → шматки → сама відповідь', () => {
    const cuts = { '…dodać pięć': '…dodać pięć', '…równa się trzydzieści dziewięć': '…równa się trzydzieści dziewięć' };
    expect(say('pl', { ...NUMBERS(), ...cuts, ...recorded(L.pairSum(34, 5)) }, sum)).toBe('same: trzydzieści cztery i pięć to trzydzieści dziewięć');
    expect(say('pl', { ...NUMBERS(), ...cuts }, sum)).toBe('cut: trzydzieści cztery | …dodać pięć | …równa się trzydzieści dziewięć');
    expect(say('pl', NUMBERS(), sum)).toBe('short: trzydzieści dziewięć');
  });

  it('списки чисел — число за числом, рід лічильний', () => {
    expect(say('pl', NUMBERS(), 'Trzy, cztery, dwadzieścia dwie.')).toBe('same: trzy | cztery | dwadzieścia dwa');
    expect(voiceSentence('pl', NUMBERS(), 'Trzy, cztery.')?.parts.map((p) => p.gapMs)).toEqual([320, 0]);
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
      parts: [{ file: 'muszelki czekają na ciebie', gapMs: 220 }, { file: 'dotykaj po kolei', gapMs: 220 }, { file: 'pomożesz je policzyć?', gapMs: 0 }],
      missing: [],
    });
    expect(say('pl', mission, 'Policz rybki.')).toBe('same: rybki zgubiły drogę do domu');
  });

  it('підказки з тваринкою: шматок і предмети, інакше самі предмети чи число', () => {
    const line = L.animalHas(ANIMALS.mis, 5, OBJECTS.marchewka);
    expect(say('pl', { ...NUMBERS(), 'miś ma': 'miś ma', ...recorded('Pięć marchewek.') }, line)).toBe('cut: miś ma | pięć marchewek');
    expect(say('pl', { ...NUMBERS(), ...recorded('Pięć marchewek.') }, line)).toBe('short: pięć marchewek');
    expect(say('pl', NUMBERS(), line)).toBe('short: pięć');
  });

  it('стала репліка без запису — null і потрапляє в missing', () => {
    expect(say('pl', NUMBERS(), 'Brawo!')).toBeNull();
    expect(voiceText('pl', NUMBERS(), 'Brawo! Pięć i trzy to osiem.', 220)).toMatchObject({ missing: ['Brawo!'], parts: [{ file: 'osiem', gapMs: 0 }] });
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

  it('кожен шаблон рядків розпізнано під тим самим id, що й польською', () => {
    const samples = () => ({
      addSentence: L.addSentence(34, 5), pairSum: L.pairSum(3, 4), neighborAnswer: L.neighborAnswer(34, 10), placeValue: L.placeValue(47), houseQuestion: L.houseQuestion(8, 3),
      sumQuestion: L.sumQuestion(3, 2), findNumber: L.findNumber(47), buildNumber: L.buildNumber(21), startFrom: L.startFrom(3), howManyMissing: L.howManyMissing(10),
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
