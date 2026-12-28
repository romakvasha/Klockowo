// Модель проходження гри (V10b): кілька «дітей» грають день за днем справжньою логікою — стежка рівнів, черга повторень (curriculum/review),
// крок складності (adaptivity), помилки, підказки й показ «разом». Дає, що і як часто справді чує дитина, разом
// з повтореннями в чужих світах. Детермінована: ті самі параметри — ті самі числа. Лише для розробки.
import { missionObject } from '../../curriculum/flow';
import { adaptTask } from '../../curriculum/adaptSpec';
import { LEVELS } from '../../curriculum/levels';
import { addDays, chooseSwaps, levelSpecs } from '../../curriculum/review';
import type { Level, WorldKey } from '../../curriculum/types';
import { planTask, summarize } from '../../games/engine/levelPlan';
import { createRng, type Rng } from '../../games/engine/rng';
import type { AssistContext, GameDef, TaskBase } from '../../games/engine/types';
import { resolveGame } from '../../games/registry';
import { demoKindFor, demoSteps } from '../../screens/mission/ideaDemo';
import * as L from '../../speech/lines';
import { OBJECTS } from '../../speech/nouns';
import { numberWords } from '../../speech/numberWords';
import { emptyProgress, type ProfileProgress, type ShownTask, type TaskOutcome } from '../../store';
import { addRetry, completeLevel, recordAnswer, removeRetry } from '../../store/progress';
import { digitCost, recordWriting, type WritingProgress } from '../../store/writing';
import { INKS } from '../../writing/ink';
import type { Digit } from '../../writing/strokes';
import { howToWrite, whatToWrite, writtenPraise } from '../../writing/voice';
import { helpFor, writesAnswer, type PlannedWriting } from '../../writing/written';

/** Висловлювання (один tts.speak) → скільки разів почуте. */
export type Heard = Map<string, number>;

export interface JourneyOptions {
  children?: number;
  /** Частка завдань, розв'язаних з першого разу, — своя для кожної «дитини» по колу. */
  skill?: readonly number[];
}

const REPLAY = 0.15; // рівень, зіграний ще раз
const LISTEN = 0.08; // «Posłuchaj» — повтор інструкції
const HELP = 0.5; // після помилки дитина тисне «Pomóż mi»
const AFTER_HELP = 0.65; // і тоді відповідає правильно

const setAssist = (): void => undefined;
const wait = async (): Promise<void> => undefined;

async function playTask(def: GameDef, inst: TaskBase, index: number, p: number, rng: Rng, say: (text: string) => void): Promise<TaskOutcome> {
  const ctx: AssistContext = { say: async (text) => say(text), wait, setAssist };
  const answer = def.answer(inst);
  const tap = (value: number) => {
    if ((def.kindOf?.(inst) ?? def.kind) === 'choice') say(numberWords(value));
  };
  say(def.prompt(inst));
  if (def.intro) await def.intro(inst, ctx);
  if (rng.next() < LISTEN) say(def.prompt(inst));
  const praise = () => say(def.praise(inst, L.PRAISE[index % L.PRAISE.length] ?? L.PRAISE[0]));
  if (rng.next() < p) {
    tap(answer);
    praise();
    return 'first';
  }
  const others = def.tiles(inst).map((tile) => tile.value).filter((value) => value !== answer);
  const wrong = others[Math.floor(rng.next() * others.length)] ?? (answer > 0 ? answer - 1 : 1);
  tap(wrong);
  say(rng.next() < 0.5 ? L.FEEDBACK_LINES.almost : L.FEEDBACK_LINES.retry);
  let chance = p * 0.8;
  if (rng.next() < HELP) {
    for (let nth = 1; nth <= (rng.next() < 0.3 ? 2 : 1); nth++) {
      say(L.FEEDBACK_LINES.show);
      await def.hint(inst, ctx, { nth, response: wrong });
    }
    chance = Math.max(chance, AFTER_HELP);
  }
  if (rng.next() < chance) {
    tap(answer);
    praise();
    return 'retry';
  }
  say(L.FEEDBACK_LINES.together);
  await def.together(inst, ctx, { nth: 2, response: wrong });
  tap(answer);
  praise();
  return 'together';
}

/** Писання цифри (src/writing): відповідь від руки замість плитки або дошка після неї — що і як писати, похвала. */
function writeDigit(
  planned: PlannedWriting, def: GameDef, instance: TaskBase, progress: ProfileProgress, day: string, say: (text: string) => void,
): ProfileProgress {
  const { digits } = planned;
  const { help } = helpFor(planned, (digit) => progress.writing.digits[digit]?.level ?? 0);
  if (writesAnswer({ digits, help }, def, instance)) say(L.WRITE_LINES.answer);
  else for (const line of [...whatToWrite(digits), howToWrite(help) ?? '', writtenPraise(digits)]) say(line);
  if (digits.length > 1) say(L.WRITE_LINES.tens);
  const record = (writing: WritingProgress, digit: Digit) => recordWriting(writing, { digit, started: help, done: help, ink: INKS[0], lines: [], ms: 9000 }, day);
  return { ...progress, writing: digits.reduce(record, progress.writing) };
}

/** Усе, що почули «діти» за повне проходження програми, поточною мовою гри. */
export async function playJourneys({ children = 24, skill = [0.6, 0.75, 0.9] }: JourneyOptions = {}): Promise<Heard> {
  const heard: Heard = new Map();
  const say = (text: string) => {
    if (text) heard.set(text, (heard.get(text) ?? 0) + 1);
  };
  for (let child = 0; child < children; child++) {
    const rng = createRng(7919 * (child + 1));
    const p = skill[child % skill.length] ?? 0.75;
    let progress: ProfileProgress = emptyProgress();
    let day = '2026-01-05';
    let next = 0;
    let t = 0;
    const visited = new Set<WorldKey>();
    while (next < LEVELS.length) {
      const levelsToday = 2 + Math.floor(rng.next() * 3);
      say(L.START_LINES.whoPlays);
      for (let k = 0; k < levelsToday && next < LEVELS.length; k++) {
        const replay = next > 3 && rng.next() < REPLAY;
        const level = LEVELS[replay ? Math.floor(rng.next() * next) : next] as Level;
        if (!replay) next++;
        progress = await playLevel(level, progress, day, p, rng, () => (t += 60_000), visited, say);
      }
      say(L.SESSION_LINES.endOfDay);
      day = addDays(day, rng.next() < 0.7 ? 1 : 2);
    }
  }
  return heard;
}

async function playLevel(
  level: Level, start: ProfileProgress, day: string, p: number, rng: Rng, clock: () => number, visited: Set<WorldKey>, say: (text: string) => void,
): Promise<ProfileProgress> {
  let progress = start;
  const noun = OBJECTS[missionObject(level)];
  if (!visited.has(level.world)) say(L.WORLD_INTROS[level.world]);
  visited.add(level.world);
  say(L.missionLine(missionObject(level), noun));
  say(L.MISSION_LINES.slogan);
  if (level.newIdea) {
    say(L.MISSION_LINES.showIdea);
    for (const step of demoSteps(demoKindFor(level.skills, level.tasks), noun)) if (step.say) say(step.say);
  }
  const queue = chooseSwaps(level, progress, day, (spec) => resolveGame(spec.game) !== undefined);
  const specs = levelSpecs(level, queue);
  const seed = 1 + Math.floor(rng.next() * 1e9);
  const outcomes: TaskOutcome[] = [];
  const shown: ShownTask[] = [];
  for (const [index, queued] of specs.entries()) {
    const spec = adaptTask(queued.spec, progress.skills[queued.spec.skill], 0, level.world);
    const { writing } = progress;
    const planned = planTask(level, seed, index, spec, resolveGame, shown, (digit) => digitCost(writing, digit));
    if (!planned.def || !planned.shown) continue;
    shown.push(planned.shown);
    const outcome = await playTask(planned.def, planned.instance, index, p, rng, say);
    outcomes.push(outcome);
    progress = recordAnswer(progress, {
      t: clock(), day, skill: planned.instance.skill, game: planned.instance.game, level: level.id, firstTry: outcome === 'first',
      attempts: outcome === 'first' ? 1 : outcome === 'retry' ? 2 : 3, hints: 0, together: outcome === 'together', ms: 9000,
    });
    if (planned.write) progress = writeDigit(planned.write, planned.def, planned.instance, progress, day, say);
    if (outcome === 'together') progress = addRetry(progress, queued.ref, day);
    else if (queued.kind === 'retry') progress = removeRetry(progress, queued.ref);
  }
  say(L.LEVEL_LINES.missionDone);
  if (!progress.levels[level.id]) say(L.LEVEL_LINES.newSticker);
  return completeLevel(progress, level.id, summarize(outcomes), new Date(`${day}T12:00:00`));
}
