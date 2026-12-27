// Українські шаблони реплік, розпізнані з готового речення (speech/lang/uk/templates.ts, stories.ts). Ті самі id, що й польські (templatesPl.ts).
import { numberGenitive, numberWords } from '../lang/uk/numbers';
import { numberForms, numberReader, sentence, type Template } from './numberReader';

/** Знахідний жіночого роду: «одну», «двадцять одну». */
const ACCUSATIVE = Object.fromEntries(
  Array.from({ length: 101 }, (_, n) => n).filter((n) => n % 10 === 1 && n !== 11).map((n) => [numberWords(n, 'f').replace(/одна$/, 'одну'), n]),
);

export const UK_NUMBERS = numberReader(numberForms(numberWords, ACCUSATIVE));
/** Родовий: «від п'яти», «до десяти». */
export const UK_GENITIVE = numberReader(new Map(Array.from({ length: 101 }, (_, n) => [numberGenitive(n), n])));

const t = (id: string, pattern: string): Template => ({ id, re: sentence(pattern, { N: UK_NUMBERS.re, G: UK_GENITIVE.re }) });

export const UK_TEMPLATES_BY_SENTENCE: readonly Template[] = [
  t('number', '{N}'),
  { id: 'numberList', re: new RegExp(`^${UK_NUMBERS.re}(?:, ${UK_NUMBERS.re})+$`, 'u') },
  t('addSentence', '{N} додати {N} — це {N}'),
  t('pairSum', '{N} [ій] {N} — це {N}'),
  t('bridgeRest', 'і ще {N} — {N}'),
  t('neighborAnswer', '{N}, на (один|десять) (більше|менше) — це {N}'),
  t('placeValue', '{N} десят(?:ок|ки|ків) [ій] {N} одиниц(?:я|і|ь) — це {N}'),
  t('houseQuestion', '{N} — це {N} [ій] скільки\\?'),
  t('sumQuestion', 'скільки буде {N} додати {N}\\?'),
  t('storySetup', '(у ставку|на пляжі|на камені|біля берега) (плаває|плавають|лежить|лежать|сидить|сидять|стоїть|стоять) {Q}'),
  t('storyArrival', '(припливає|припливають|хвиля приносить|приповзає|приповзають|підпливає|підпливають) ще {N}'),
  t('storyQuestion', 'скільки {W} тепер (у ставку|на пляжі|на камені|біля берега)\\?'),
  t('storyCombine', 'на малюнку {Q} [ій] {Q}'),
  t('feedAnimal', 'дай {W} {Q}'),
  t('thereIs', '(тут) {Q}'),
  t('thereIsNone', 'тут немає {W}'),
  t('compareAnswer', '{W} має (більше|менше) {W}'),
  t('animalHas', '{W} має {N}'),
  t('whoHas', 'у кого (більше|менше) {W}\\?'),
  t('findNumber', 'знайди число {N}'),
  t('writeDigit', 'а тепер напиши цифру {N}'),
  t('buildNumber', 'склади число {N}'),
  t('neighborBase', 'ось число {N}'),
  t('neighborAsk', 'яке число на (один|десять) (більше|менше)\\?'),
  t('startFrom', 'почни з {G} [ій] лічи далі'),
  t('howManyMissing', 'скільки бракує до {G}\\?'),
  t('rocketStart', 'ракета на числі {N}'),
  t('rocketBy', 'вона летить на {N} далі'),
  t('frogStart', 'жабка на числі {N}'),
  t('frogBy', 'вона стрибає {N} раз(?:и|ів)?'),
  t('paintDigit', 'розфарбуй числа, які закінчуються на {N}'),
  t('allWithDigit', 'усі числа, які закінчуються на {N}'),
  t('howManyTogether', 'скільки {W} разом\\?'),
  t('packInstruction', 'запакуй {W} по десять'),
  t('missionLine', '{W} чекають на тебе'),
  t('countAsk', 'скільки тут {W}\\?'),
  t('twoGroups', '{Q} [ій] {Q}'),
  t('quantity', '{Q}'),
];
