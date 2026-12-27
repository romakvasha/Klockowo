// Польські шаблони реплік, розпізнані з готового речення (каталог — docs/VOICE_V10.md). Порядок важливий: вужчі вирази раніше за ширші.
import { numberGenitive, plNumberWords } from '../numberWords';
import { numberForms, numberReader, sentence, type Template } from './numberReader';

export const PL_NUMBERS = numberReader(numberForms(plNumberWords, { jedną: 1, jednego: 1 }));
/** Родовий: «od pięciu», «do dziesięciu». */
export const PL_GENITIVE = numberReader(new Map(Array.from({ length: 101 }, (_, n) => [numberGenitive(n), n])));

const t = (id: string, pattern: string): Template => ({ id, re: sentence(pattern, { N: PL_NUMBERS.re, G: PL_GENITIVE.re }) });

export const PL_TEMPLATES: readonly Template[] = [
  t('number', '{N}'),
  { id: 'numberList', re: new RegExp(`^${PL_NUMBERS.re}(?:, ${PL_NUMBERS.re})+$`, 'u') },
  t('addSentence', '{N} dodać {N} równa się {N}'),
  t('pairSum', '{N} i {N} to {N}'),
  t('bridgeRest', 'i jeszcze {N} — {N}'),
  t('neighborAnswer', '{N}, o (jeden|dziesięć) (więcej|mniej) to {N}'),
  t('placeValue', '{N} dziesiąt(?:ka|ki|ek) i {N} jednoś(?:ć|ci) to {N}'),
  t('houseQuestion', '{N} to {N} i ile\\?'),
  t('sumQuestion', 'ile to jest {N} dodać {N}\\?'),
  t('storySetup', '(w stawie|na plaży|na skale|przy brzegu) (pływa|pływają|leży|leżą|siedzi|siedzą|stoi|stoją) {Q}'),
  t('storyArrival', '(przypływa|przypływają|fala przynosi|przypełza|przypełzają|podpływa|podpływają) jeszcze {N}'),
  t('storyQuestion', 'ile {W} jest teraz (w stawie|na plaży|na skale|przy brzegu)\\?'),
  t('storyCombine', 'na obrazku widać {Q} i {Q}'),
  t('feedAnimal', 'daj {W} {Q}'),
  t('thereIs', '(jest|są) {Q}'),
  t('thereIsNone', 'nie ma {W}'),
  t('animalHasNone', '{W} nie ma {W}'),
  t('whoHas', 'kto ma (więcej|mniej) {W}\\?'),
  t('compareAnswer', '{W} ma (więcej|mniej) {W}'),
  t('animalHas', '{W} ma {Q}'),
  t('findNumber', 'znajdź liczbę {N}'),
  t('writeDigit', 'a teraz napisz cyfrę {N}'),
  t('buildNumber', 'zbuduj liczbę {N}'),
  t('neighborBase', 'tu jest liczba {N}'),
  t('neighborAsk', 'która liczba jest o (jeden|dziesięć) (większa|mniejsza)\\?'),
  t('startFrom', 'zacznij od {G} i licz dalej'),
  t('howManyMissing', 'ile brakuje do {G}\\?'),
  t('rocketStart', 'rakieta jest na liczbie {N}'),
  t('rocketBy', 'leci o {N} dalej'),
  t('frogStart', 'żabka jest na liczbie {N}'),
  t('frogBy', 'skacze (?:raz|{N} razy)'),
  t('paintDigit', 'pomaluj liczby z {W} na końcu'),
  t('allWithDigit', 'wszystkie liczby z {W} na końcu'),
  t('howManyTogether', 'ile jest {W} razem\\?'),
  t('packInstruction', 'zapakuj {W} po dziesięć'),
  t('missionLine', '{W} czekają na ciebie'),
  t('countAsk', 'ile jest {W}\\?'),
  t('countTouch', 'policz (?!zwierzątka|resztę){W}'),
  t('twoGroups', '{Q} i {Q}'),
  t('quantity', '{Q}'),
];
