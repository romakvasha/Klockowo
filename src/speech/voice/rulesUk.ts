// Українські правила голосу: id — як у templatesUk.ts, логіка — як у rulesPl.ts. Сталі репліки замінити нічим: їх записано всі (V10j).
import { numberWords } from '../lang/uk/numbers';
import { UK_NOUNS } from '../lang/uk/nouns';
import { COUNT_GAP_MS, countRow, cut, group as g, same, short, type Part, type VoiceRules } from './rules';
import { UK_GENITIVE, UK_NUMBERS } from './templatesUk';

/** «одну рибку» → «одна рибка» (і «двадцять одну рибку»). */
const NOMINATIVE = new Map(Object.values(UK_NOUNS.OBJECTS).filter((noun) => noun.g === 'f').map((noun) => [noun.acc ?? noun.one, noun.one]));

const count = (words: string): string => numberWords(UK_NUMBERS.read(words));
const quantity = (number: string, noun: string): string =>
  number.endsWith('одну') ? `${number.replace(/одну$/, 'одна')} ${NOMINATIVE.get(noun) ?? noun}` : `${number} ${noun}`;

/** Паузи, які голос робить у цілих реченнях, мс (виміряно: docs/VOICE_V10.md). Перед «це» — тире, тож довша, ніж польською. */
const PAUSE = { list: 300, comma: 335, and: 20, equals: 220, verb: 20 };

/** «три й…», «чотири і…»: сполучник вирізаємо разом із наступним числом. На першому числі голос перед «додати» піднімається, а перед «й» — ні. */
const andOf = (sentence: string): string => (sentence.includes(' й ') ? 'й' : 'і');
const things = (number: string, noun: string): Part => [`…${number} ${noun}`, `${number} ${noun}`];

export const UK_RULES: VoiceRules = {
  number: (m) => [same(count(g(m, 1)))],
  numberList: (m) => {
    const numbers = m[0].split(', ').map(count);
    return [countRow(numbers, PAUSE.list), { grade: 'same', parts: numbers, gapMs: COUNT_GAP_MS }];
  },
  addSentence: (m) => [
    same(`${g(m, 1)} і ${g(m, 2)} — це ${g(m, 3)}`),
    same(`${g(m, 1)} й ${g(m, 2)} — це ${g(m, 3)}`),
    cut(`${g(m, 1)}… (додати)`, 0, `…додати ${g(m, 2)}…`, PAUSE.equals, `…це ${g(m, 3)}`),
    short(count(g(m, 3))),
  ],
  pairSum: (m) => [
    same(`${g(m, 1)} додати ${g(m, 2)} — це ${g(m, 3)}`),
    cut(`${g(m, 1)}… (${andOf(m[0])})`, PAUSE.and, `…${andOf(m[0])} ${g(m, 2)}…`, PAUSE.equals, `…це ${g(m, 3)}`),
    short(count(g(m, 3))),
  ],
  neighborAnswer: (m) => [cut(count(g(m, 1)), PAUSE.comma, `…на ${g(m, 2)} ${g(m, 3)}…`, PAUSE.equals, `…це ${g(m, 4)}`), short(count(g(m, 4)))],
  bridgeRest: (m) => [short(count(g(m, 2)))],
  placeValue: (m) => [cut(`${m[0].split(' — ')[0]}…`, PAUSE.equals, `…це ${g(m, 3)}`), short(count(g(m, 3)))],
  houseQuestion: (m) => [short(count(g(m, 1)), count(g(m, 2)))],
  sumQuestion: (m) => [short(count(g(m, 1)), count(g(m, 2)), 'скільки разом?')],
  storySetup: (m) => [short(quantity(g(m, 3), g(m, 4))), short(count(g(m, 3)))],
  storyArrival: (m) => [short(count(g(m, 2)))],
  storyQuestion: () => [same('скільки разом?')],
  storyCombine: (m) => [same(quantity(g(m, 1), g(m, 2)), quantity(g(m, 3), g(m, 4))), short(count(g(m, 1)), count(g(m, 3)))],
  twoGroups: (m) => [same(quantity(g(m, 1), g(m, 2)), quantity(g(m, 3), g(m, 4))), short(count(g(m, 1)), count(g(m, 3)))],
  quantity: (m) => [same(`тут ${g(m, 1)} ${g(m, 2)}`), short(count(g(m, 1)))],
  thereIs: (m) => [same(quantity(g(m, 2), g(m, 3))), short(count(g(m, 2)))],
  feedAnimal: (m) => [cut(`дай ${g(m, 1)}…`, PAUSE.verb, things(g(m, 2), g(m, 3))), short(quantity(g(m, 2), g(m, 3))), short(count(g(m, 2)))],
  animalHas: (m) => [cut(`${g(m, 1)} має…`, PAUSE.verb, count(g(m, 2))), short(count(g(m, 2)))],
  compareAnswer: (m) => [cut(`${g(m, 1)} має…`, PAUSE.verb, `…${g(m, 2)} ${g(m, 3)}`)],
  findNumber: (m) => [short(count(g(m, 1)))],
  writeDigit: (m) => [short(count(g(m, 1)))],
  buildNumber: (m) => [short(count(g(m, 1)))],
  neighborBase: (m) => [short(count(g(m, 1)))],
  rocketStart: (m) => [short(count(g(m, 1)))],
  frogStart: (m) => [short(count(g(m, 1)))],
  startFrom: (m) => [same(numberWords(UK_GENITIVE.read(g(m, 1))), 'а що далі?')],
  countAsk: (m) => [same(`скільки ${g(m, 1)} разом?`), short('скільки разом?')],
  howManyTogether: () => [same('скільки разом?')],
  packInstruction: (m) => [short(`${g(m, 1)} чекають на тебе`)],
};
