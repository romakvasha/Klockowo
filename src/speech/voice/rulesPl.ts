// Польські правила голосу: id — як у templatesPl.ts. Зліва направо — від найкращого способу; останній завжди з чисел, а вони записані всі (0–100).
// Вирізки («…dodać pięć…») готує tools/voice/cuts.mjs з цілих записаних речень; якоїсь немає — спосіб просто пропускається.
import { PL_NOUNS } from '../nouns';
import { plNumberWords } from '../numberWords';
import { COUNT_GAP_MS, countRow, cut, group as g, same, short, type Part, type VoiceRules } from './rules';
import { PL_GENITIVE, PL_NUMBERS } from './templatesPl';

const NOUNS = Object.values(PL_NOUNS.OBJECTS);
/** «jedną rybkę» → «jedna rybka»: окремим реченням кількість звучить у називному. */
const NOMINATIVE = new Map(NOUNS.map((noun) => [noun.acc1, `${plNumberWords(1, noun.g)} ${noun.one}`]));

/** Число так, як його рахують: «dwie» → «dwa», «jedną» → «jeden». */
const count = (words: string): string => plNumberWords(PL_NUMBERS.read(words));
const quantity = (number: string, noun: string): string => NOMINATIVE.get(`${number} ${noun}`) ?? `${number} ${noun}`;
const isAre = (number: string, noun: string): string => (NOUNS.some((x) => x.few === noun) && PL_NUMBERS.read(number) !== 1 ? 'są' : 'jest');

/** Запрошення «X czekają na ciebie!» замість «Policz X.» / «Zapakuj X…»: записане для всіх предметів, крім двох зі своїм текстом місії. */
const INVITE: Readonly<Record<string, string>> = { kaczuszki: 'kaczuszki się zgubiły', rybki: 'rybki zgubiły drogę do domu' };
const invite = (few: string): string => INVITE[few] ?? `${few} czekają na ciebie`;

/** Паузи, які голос робить у цілих реченнях, мс (виміряно: docs/VOICE_V10.md). */
const PAUSE = { list: 200, comma: 330, and: 15, equals: 110, to: 120, verb: 60 };

/** Число на початку прикладу чи пари: до десяти голос на ньому піднімається завжди, а більше — лише перед «i». */
const isSmall = (words: string): boolean => PL_NUMBERS.read(words) <= 10;
const addend = (words: string): Part => (isSmall(words) ? `${words}…` : [`${words}… (dodać)`, words]);
const paired = (words: string): Part => (isSmall(words) ? `${words}…` : `${words}… (i)`);
/** Предмети в кінці речення: «…pięć jabłek» з іншого речення, а немає — окремий запис. */
const things = (number: string, noun: string): Part => [`…${number} ${noun}`, `${number} ${noun}`];

export const PL_RULES: VoiceRules = {
  number: (m) => [same(count(g(m, 1)))],
  numberList: (m) => {
    const numbers = m[0].split(', ').map(count);
    return [countRow(numbers, PAUSE.list), { grade: 'same', parts: numbers, gapMs: COUNT_GAP_MS }];
  },
  addSentence: (m) => [
    same(`${g(m, 1)} i ${g(m, 2)} to ${g(m, 3)}`),
    cut(addend(g(m, 1)), 0, `…dodać ${g(m, 2)}…`, PAUSE.equals, `…równa się ${g(m, 3)}`),
    short(count(g(m, 3))),
  ],
  pairSum: (m) => [
    same(`${g(m, 1)} dodać ${g(m, 2)} równa się ${g(m, 3)}`),
    cut(paired(g(m, 1)), PAUSE.and, `…i ${g(m, 2)}…`, PAUSE.to, `…to ${g(m, 3)}`),
    short(count(g(m, 3))),
  ],
  neighborAnswer: (m) => [cut(count(g(m, 1)), PAUSE.comma, `…o ${g(m, 2)} ${g(m, 3)}…`, PAUSE.to, `…to ${g(m, 4)}`), short(count(g(m, 4)))],
  bridgeRest: (m) => [short(count(g(m, 2)))],
  placeValue: (m) => [cut(`${m[0].split(' to ')[0]}…`, PAUSE.to, `…to ${g(m, 3)}`), short(count(g(m, 3)))],
  houseQuestion: (m) => [short(count(g(m, 1)), count(g(m, 2)))],
  sumQuestion: (m) => [short(count(g(m, 1)), count(g(m, 2)), 'ile razem?')],
  storySetup: (m) => [short(quantity(g(m, 3), g(m, 4))), short(count(g(m, 3)))],
  // човники теж «припливають»; решту дієслів одне одним не замінити
  storyArrival: (m) => [
    ...(g(m, 1).startsWith('podpływa') ? [same(`${g(m, 1).replace('podpływa', 'przypływa')} jeszcze ${g(m, 2)}`)] : []),
    short(count(g(m, 2))),
  ],
  storyCombine: (m) => [same(quantity(g(m, 1), g(m, 2)), quantity(g(m, 3), g(m, 4))), short(count(g(m, 1)), count(g(m, 3)))],
  twoGroups: (m) => [same(quantity(g(m, 1), g(m, 2)), quantity(g(m, 3), g(m, 4))), short(count(g(m, 1)), count(g(m, 3)))],
  quantity: (m) => [same(`${isAre(g(m, 1), g(m, 2))} ${g(m, 1)} ${g(m, 2)}`), short(count(g(m, 1)))],
  thereIs: (m) => [same(quantity(g(m, 2), g(m, 3))), short(count(g(m, 2)))],
  feedAnimal: (m) => [cut(`daj ${g(m, 1)}…`, PAUSE.verb, things(g(m, 2), g(m, 3))), short(quantity(g(m, 2), g(m, 3))), short(count(g(m, 2)))],
  animalHas: (m) => [cut(`${g(m, 1)} ma…`, PAUSE.verb, things(g(m, 2), g(m, 3))), short(quantity(g(m, 2), g(m, 3))), short(count(g(m, 2)))],
  compareAnswer: (m) => [cut(`${g(m, 1)} ma…`, PAUSE.verb, `…${g(m, 2)} ${g(m, 3)}`)],
  animalHasNone: () => [short('tu nic nie ma')],
  findNumber: (m) => [short(count(g(m, 1)))],
  writeDigit: (m) => [short(count(g(m, 1)))],
  buildNumber: (m) => [short(count(g(m, 1)))],
  neighborBase: (m) => [short(count(g(m, 1)))],
  rocketStart: (m) => [short(count(g(m, 1)))],
  frogStart: (m) => [short(count(g(m, 1)))],
  startFrom: (m) => [same(plNumberWords(PL_GENITIVE.read(g(m, 1))), 'i co dalej?')],
  countTouch: (m) => [same(invite(g(m, 1)))],
  countAsk: (m) => [same(`ile jest ${g(m, 1)} razem?`), same('pomożesz je policzyć?')],
  howManyTogether: () => [same('ile razem?')],
  packInstruction: (m) => [short(invite(g(m, 1)))],
};
