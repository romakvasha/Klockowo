// V9b: справжня польська граматика у фразах з числом і предметом — для всіх чисел 0–100, усіх предметів і тваринок.
// Перевіряємо незалежним «оракулом» (правила POLISH_COPY §8, записані тут окремо від plural.ts), а не лише «немає цифр/undefined».
import { describe, expect, it } from 'vitest';
import { animalHas, feedAnimal, thereIs } from './lines';
import { ANIMAL_IDS, ANIMALS, OBJECTS, WORLD_OBJECT_IDS, type Noun, type ObjectId } from './nouns';
import { numberWords } from './numberWords';
import { STORY_OBJECTS, storyCombine, storyJoin } from './stories';

const ALL_OBJECTS = Object.values(WORLD_OBJECT_IDS).flat() as ObjectId[];
const NUMBERS = Array.from({ length: 101 }, (_, n) => n);

/** Оракул: форма іменника після числа (1 — однина; закінчення 2–4, крім 12–14 — few; решта — родовий множини). */
function oracleForm(n: number): 'one' | 'few' | 'many' {
  if (n === 1) return 'one';
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? 'few' : 'many';
}

/** Оракул: «число + предмет» у знахідному відмінку (після «ma», «daj», «widać»). */
function oracleAccusative(n: number, noun: Noun): string {
  if (n === 1) return noun.acc1;
  let words = numberWords(n); // рід важить лише для 1 і 2 — правимо нижче
  if (noun.g === 'f' && n % 10 === 2 && n % 100 !== 12) words = words.replace(/dwa$/, 'dwie');
  return `${words} ${noun[oracleForm(n)]}`;
}

describe('Kto ma więcej? — «Zajączek ma dwie marchewki.»', () => {
  it('приклади з аудиту', () => {
    expect(animalHas(ANIMALS.zajaczek, 2, OBJECTS.marchewka)).toBe('Zajączek ma dwie marchewki.');
    expect(animalHas(ANIMALS.mis, 1, OBJECTS.gruszka)).toBe('Miś ma jedną gruszkę.');
    expect(animalHas(ANIMALS.kotek, 1, OBJECTS.jablko)).toBe('Kotek ma jedno jabłko.');
    expect(animalHas(ANIMALS.sowa, 2, OBJECTS.truskawka)).toBe('Sowa ma dwie truskawki.');
    expect(animalHas(ANIMALS.lisek, 5, OBJECTS.jablko)).toBe('Lisek ma pięć jabłek.');
    expect(animalHas(ANIMALS.zabka, 22, OBJECTS.gruszka)).toBe('Żabka ma dwadzieścia dwie gruszki.');
    expect(animalHas(ANIMALS.jezyk, 1, OBJECTS.motyl)).toBe('Jeżyk ma jednego motyla.');
    expect(animalHas(ANIMALS.myszka, 21, OBJECTS.gruszka)).toBe('Myszka ma dwadzieścia jeden gruszek.');
    expect(animalHas(ANIMALS.myszka, 12, OBJECTS.gruszka)).toBe('Myszka ma dwanaście gruszek.');
    expect(animalHas(ANIMALS.lisek, 0, OBJECTS.jablko)).toBe('Lisek nie ma jabłek.');
  });

  it('усі тваринки × усі предмети × 0–100 — за оракулом; ніколи «ma dwa.» без предмета', () => {
    for (const a of ANIMAL_IDS) {
      const animal = ANIMALS[a];
      const who = animal.one.charAt(0).toLocaleUpperCase('pl') + animal.one.slice(1);
      for (const id of ALL_OBJECTS) {
        const noun = OBJECTS[id];
        for (const n of NUMBERS) {
          const expected = n === 0 ? `${who} nie ma ${noun.many}.` : `${who} ma ${oracleAccusative(n, noun)}.`;
          expect(animalHas(animal, n, noun)).toBe(expected);
        }
      }
    }
  });
});

describe('інші фрази з числом і предметом — 0–100, усі предмети', () => {
  it('«Daj misiowi dwie gruszki.» — знахідний', () => {
    for (const id of ALL_OBJECTS) {
      for (const n of NUMBERS.slice(1)) {
        expect(feedAnimal(ANIMALS.mis, n, OBJECTS[id])).toBe(`Daj misiowi ${oracleAccusative(n, OBJECTS[id])}.`);
      }
    }
  });

  it('«Jest/Są …!» — дієслово узгоджене з числом (є «Są» лише для 2–4, 22–24…)', () => {
    for (const id of ALL_OBJECTS) {
      const noun = OBJECTS[id];
      for (const n of NUMBERS.slice(1)) {
        const s = thereIs(n, noun);
        const form = oracleForm(n);
        expect(s.startsWith(form === 'few' ? 'Są ' : 'Jest ')).toBe(true);
        expect(s.endsWith(` ${noun[form]}!`)).toBe(true);
      }
      expect(thereIs(0, noun)).toBe(`Nie ma ${noun.many}.`);
    }
  });
});

describe('Historyjki', () => {
  it('«Na obrazku widać pięć rybek i jedną łódkę.» — знахідний, без «są pięć»', () => {
    expect(storyCombine('rybka', 'lodka', 5, 1)).toBe('Posłuchaj historyjki. Na obrazku widać pięć rybek i jedną łódkę. Ile jest razem?');
    for (const a of STORY_OBJECTS) {
      for (const b of STORY_OBJECTS) {
        if (a === b) continue;
        for (const x of NUMBERS.slice(1, 21)) {
          for (const y of NUMBERS.slice(1, 21)) {
            const s = storyCombine(a, b, x, y);
            expect(s).toBe(`Posłuchaj historyjki. Na obrazku widać ${oracleAccusative(x, OBJECTS[a])} i ${oracleAccusative(y, OBJECTS[b])}. Ile jest razem?`);
            expect(s).not.toMatch(/\bsą\b/);
          }
        }
      }
    }
  });

  it('«W stawie pływa pięć rybek. Przypływają jeszcze dwie.» — дієслово в однині для 1 і 5+, у множині для 2–4', () => {
    // [місце, «є тут» одн./мн., «приходять» одн./мн. (null — «Fala przynosi» + знахідний)]
    const scenes: Record<string, [string, string, string, string | null, string | null]> = {
      rybka: ['W stawie', 'pływa', 'pływają', 'Przypływa', 'Przypływają'],
      muszelka: ['Na plaży', 'leży', 'leżą', null, null],
      rozgwiazda: ['Na skale', 'siedzi', 'siedzą', 'Przypełza', 'Przypełzają'],
      lodka: ['Przy brzegu', 'stoi', 'stoją', 'Podpływa', 'Podpływają'],
    };
    for (const id of STORY_OBJECTS) {
      const [place, sg, pl, arriveSg, arrivePl] = scenes[id]!;
      const noun = OBJECTS[id];
      for (const a of NUMBERS.slice(1, 21)) {
        for (const b of NUMBERS.slice(1, 11)) {
          const { setup, arrival, question } = storyJoin(id, a, b);
          const fa = oracleForm(a);
          const count = fa === 'one' ? `jedna ${noun.one}` : `${numberWords(a, 'f')} ${noun[fa]}`;
          expect(setup).toBe(`${place} ${fa === 'few' ? pl : sg} ${count}.`);
          const bareB = numberWords(b, 'f');
          expect(arrival).toBe(
            arriveSg === null
              ? `Fala przynosi jeszcze ${b === 1 ? 'jedną' : bareB}.`
              : `${oracleForm(b) === 'few' ? arrivePl : arriveSg} jeszcze ${bareB}.`,
          );
          expect(question).toBe(`Ile ${noun.many} jest teraz ${place.charAt(0).toLowerCase()}${place.slice(1)}?`);
        }
      }
    }
    expect(storyJoin('muszelka', 3, 1).arrival).toBe('Fala przynosi jeszcze jedną.');
    expect(storyJoin('rybka', 5, 2).full).toBe('Posłuchaj historyjki. W stawie pływa pięć rybek. Przypływają jeszcze dwie. Ile rybek jest teraz w stawie?');
  });
});
