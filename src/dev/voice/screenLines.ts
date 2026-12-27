// Репліки екранів (не ігор): Start, цуценята, місії й показ нової ідеї, кінець рівня, світи, перерва, альбом, Plac Zabaw, пробна фраза Strefy rodzica.
// Частина повного перебору (domain.ts); recording.ts докачує їх серед перших.
import { LEVELS } from '../../curriculum/levels';
import { missionObject } from '../../curriculum/flow';
import { WORLD_KEYS } from '../../curriculum/worlds';
import { demoKindFor, demoSteps } from '../../screens/mission/ideaDemo';
import { stickerName } from '../../screens/StickerAlbum';
import { getLanguage } from '../../speech/language';
import { LANG_NATIVE_NAMES } from '../../speech/langCode';
import * as L from '../../speech/lines';
import { ANIMAL_IDS, OBJECTS } from '../../speech/nouns';

export interface ScreenLine {
  text: string;
  /** Приблизно, скільки разів прозвучить за кілька тижнів гри. */
  weight: number;
  /** Екран, де звучить. */
  where: string;
}

const VEHICLES = ['balon', 'zaglowka', 'pociag', 'rakieta'] as const;

type Slot = Parameters<typeof stickerName>[0];

/** Усі репліки екранів поточною мовою. Демонстрація нової ідеї й запрошення місії — рівно ті, що є в рівнях (вид демонстрації × предмет рівня). */
export function screenLines(): ScreenLine[] {
  const out: ScreenLine[] = [];
  const add = (where: string, text: string, weight: number) => out.push({ where, text, weight });
  const table = (where: string, lines: Readonly<Record<string, string>>, weight: number) => {
    for (const text of Object.values(lines)) add(where, text, weight);
  };
  table('Start', L.START_LINES, 5);
  table('Wprowadzenie', { slogan: L.MISSION_LINES.slogan, showIdea: L.MISSION_LINES.showIdea }, 5);
  table('Gra — відгук', L.FEEDBACK_LINES, 5);
  table('Koniec poziomu', L.LEVEL_LINES, 5);
  table('Ścieżka świata', L.WORLD_INTROS, 5);
  table('Sesja', L.SESSION_LINES, 5);
  table('Błąd', L.ERROR_LINES, 5);
  for (const praise of L.PRAISE) add('Gra — похвала', praise, 5);
  for (const pup of L.PUPS) add('Wybór pieska', pup.line, 2);
  table('Plac Zabaw', { review: L.PLAYGROUND.review, paint: L.PLAYGROUND.paint, count: L.PLAYGROUND.count }, 2);
  table('Писання цифр', L.WRITE_LINES, 5);
  for (const praise of L.DIGIT_PRAISE) add('Писання цифр — похвала', praise, 5);
  for (let digit = 0; digit <= 9; digit++) add('Писання цифр', L.writeDigit(digit), 5);
  add('Kto ma więcej? — кнопка', L.BUTTONS.same, 2);
  add('Start — мова', LANG_NATIVE_NAMES[getLanguage()], 1);

  const stickers: Slot[] = [
    ...ANIMAL_IDS.map((animal) => ({ kind: 'animal', animal, owned: true, star: false }) as Slot),
    ...VEHICLES.map((vehicle) => ({ kind: 'vehicle', vehicle, owned: true }) as Slot),
    ...WORLD_KEYS.map((world) => ({ kind: 'building', world, owned: true }) as Slot),
  ];
  for (const slot of stickers) add('Naklejki', stickerName(slot), 1);

  const seen = new Set<string>();
  for (const level of LEVELS) {
    const object = missionObject(level);
    const noun = OBJECTS[object];
    if (!seen.has(object)) add('Wprowadzenie', L.missionLine(object, noun), 3);
    seen.add(object);
    if (!level.newIdea) continue;
    for (const step of demoSteps(demoKindFor(level.skills, level.tasks), noun)) if (step.say) add('Wprowadzenie — показ', step.say, 1);
  }
  return out;
}
