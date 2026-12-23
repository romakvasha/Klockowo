// Повний перелік того, що гра може сказати поточною мовою (V10a): усі шаблони з усіма значеннями слотів, а не випадкова вибірка.
// На ньому тримаються каталог docs/VOICE_V10.md, кошторис (tools/voice/units.mjs) і перевірка повноти записів (tools/voice/verify.mjs).
// Лише для розробки: у збірку гри не потрапляє.
import type { GameId } from '../../curriculum/types';
import type { AssistContext, TaskBase } from '../../games/engine/types';
import { resolveGame } from '../../games/registry';
import { splitSentences } from '../../speech/clips';
import { ANIMALS, ANIMAL_IDS } from '../../speech/nouns';
import { PRAISE } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { instancesOf } from './gameDomains';
import { placedSpecs } from './placedSpecs';
import { screenLines } from './screenLines';

/** Де звучить речення: екран, гра з частиною завдання (інструкція, похвала, підказка, «разом») чи число (лічба, плитки, Plac Zabaw). */
export type Place = `екран: ${string}` | `${GameId}: ${'інструкція' | 'похвала' | 'вступ' | 'підказка' | 'разом' | 'дотик'}` | 'число';

/** Речення гри (як їх ділить програвач) → де вони звучать. */
export type SentenceMap = Map<string, Set<Place>>;

/** Ігри, чиї предмети — зі світу рівня (решта бере свої: їжу, тваринок, сцени). */
const WORLD_GAMES: ReadonlySet<GameId> = new Set<GameId>(['policzIDotknij', 'ileRazem', 'paczkiPoDziesiec']);

const wait = async (): Promise<void> => undefined;
const setAssist = (): void => undefined;

/** Усі речення поточною мовою. */
export async function allSentences(): Promise<SentenceMap> {
  const out: SentenceMap = new Map();
  await eachUtterance((text, place) => {
    for (const sentence of splitSentences(text)) {
      const places = out.get(sentence);
      if (places) places.add(place);
      else out.set(sentence, new Set([place]));
    }
  });
  return out;
}

/** Кожне висловлювання (один tts.speak) поточною мовою — раз для кожного місця. */
export async function eachUtterance(visit: (text: string, place: Place) => void): Promise<void> {
  /** Уже сказане в кожному місці: одне й те саме кажуть тисячі завдань. */
  const said = new Map<Place, Set<string>>();
  const add = (text: string, place: Place) => {
    let texts = said.get(place);
    if (!texts) said.set(place, (texts = new Set()));
    if (texts.has(text)) return;
    texts.add(text);
    visit(text, place);
  };

  for (let n = 0; n <= 100; n++) add(numberWords(n), 'число');
  for (const line of screenLines()) add(line.text, `екран: ${line.where}`);
  for (const id of ANIMAL_IDS) add(ANIMALS[id].one, 'ktoMaWiecej: дотик');

  const asked = new Set<string>();
  const helped = new Set<string>();
  const played = new Set<string>();
  for (const { spec, world } of placedSpecs()) {
    // світ важить лише для ігор із предметами світу; решті досить самого завдання
    const place = `${WORLD_GAMES.has(spec.game) ? world : ''} ${JSON.stringify({ ...spec, skill: null, options: null })}`;
    if (played.has(place)) continue;
    played.add(place);
    const def = resolveGame(spec.game);
    if (!def) throw new Error(`domain: гри ${spec.game} немає в реєстрі`);
    for (const { fields, assist } of instancesOf(spec, world)) {
      const inst = fields as unknown as TaskBase;
      const key = JSON.stringify(fields);
      if (!asked.has(key)) {
        asked.add(key);
        add(def.prompt(inst), `${spec.game}: інструкція`);
        add(def.praise(inst, PRAISE[0]), `${spec.game}: похвала`);
      }
      const helpKey = `${spec.game} ${assist}`;
      if (helped.has(helpKey)) continue;
      helped.add(helpKey);
      const ctx = (place: Place): AssistContext => ({ say: async (text) => add(text, place), wait, setAssist });
      if (def.intro) await def.intro(inst, ctx(`${spec.game}: вступ`));
      const answer = def.answer(inst);
      for (let nth = 1; nth <= 2; nth++) {
        for (const response of [null, 0, answer]) await def.hint(inst, ctx(`${spec.game}: підказка`), { nth, response });
      }
      await def.together(inst, ctx(`${spec.game}: разом`), { nth: 2, response: null });
    }
  }
}
