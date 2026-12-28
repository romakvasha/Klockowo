// План рівня (BRIEF §6, §7): із рівня, зерна забігу й уже показаного детерміновано виходить наступне завдання. Після «Mapa» зберігаються зерно, результати
// й показане (LevelRun), а завдання відновлюється тут же — рівень продовжується з того самого місця. Чиста логіка, без React і сховища.
import type { GameId, Level, LevelId, TaskSpec } from '../../curriculum/types';
import type { LevelSummary } from '../../store/progress';
import type { LevelRun, ShownTask, TaskOutcome } from '../../store/types';
import { pickNumber, type DigitCost, type PlannedWriting } from '../../writing/written';
import { createRng, hashSeed, type Rng } from './rng';
import type { GameDef, TaskBase } from './types';

/** Слотів-кісточок у рівні (BRIEF §7). */
export const TASKS_PER_LEVEL = 6;

/** Завдання, чию гру ще не реалізовано (до M9–M19): рушій показує заглушку й зараховує його одним дотиком. */
export interface PlaceholderTask extends TaskBase {
  placeholder: true;
}

export interface PlannedTask {
  /** Номер завдання в рівні, 0…5. */
  index: number;
  instance: TaskBase;
  /** Гра-модуль; null — гру ще не реалізовано. */
  def: GameDef | null;
  /** Слід завдання: коли його розв'язано, він додається до «вже показаного» для наступних (planTask). null — заглушка. */
  shown: ShownTask | null;
  /** Після відповіді дитина пише це число (TaskSpec.write); немає — не пише: такого числа тут не пишуть або місце без писання. */
  write?: PlannedWriting;
}

export type GameResolver = (game: GameId) => GameDef | undefined;

/** Потік випадковості завдання: залежить лише від рівня, зерна й номера — не від того, що відбувалося раніше. */
export function taskRng(levelId: LevelId, seed: number, index: number): Rng {
  return createRng(hashSeed(levelId, seed, index));
}

/** Скільки варіантів завдання переглянути, шукаючи таке, якого в рівні ще не було. */
const FRESH_TRIES = 40;

/** Одне завдання рівня. `shown` — що дитина справді вже бачила в ньому, за порядком (перепланувати попередні не можна: крок складності міг змінитися
 *  посеред рівня, і вийшли б інші числа). Те саме завдання (GameDef.key) не йде двічі поспіль і не повертається, доки не було інших;
 *  коли вибору немає — те, що траплялося найрідше. `cost` — ціна цифр для завдання, після якого пишуть (TaskSpec.write): серед однаково
 *  свіжих беремо те, чиї цифри писали найменше. */
export function planTask(
  level: Level, seed: number, index: number, spec: TaskSpec, resolve: GameResolver, shown: readonly ShownTask[], cost: DigitCost = () => 0,
): PlannedTask {
  const def = resolve(spec.game) ?? null;
  if (!def) {
    const instance: PlaceholderTask = { game: spec.game, skill: spec.skill, review: spec.review === true, placeholder: true };
    return { index, instance, def: null, shown: null };
  }
  const rng = taskRng(level.id, seed, index);
  const previous = shown.map((task) => task.answer);
  const last = shown[shown.length - 1]?.key;
  const draw = (attempt: number) => {
    const instance = def.generate(spec, { level, world: level.world, index, rng: attempt === 0 ? rng : rng.fork(attempt), previous });
    const key = `${def.id}:${def.key(instance)}`;
    // двічі поспіль — гірше за будь-яке інше повторення
    const repeats = shown.filter((task) => task.key === key).length + (key === last ? shown.length : 0);
    const number = spec.write ? pickNumber(def, instance, cost, spec.writeTens) : null;
    return { instance, key, repeats, number, price: spec.write ? (number?.cost ?? Number.POSITIVE_INFINITY) : 0 };
  };
  let best = draw(0);
  for (let attempt = 1; (best.repeats > 0 || best.price > 0) && attempt < FRESH_TRIES; attempt++) {
    const other = draw(attempt);
    if (other.repeats < best.repeats || (other.repeats === best.repeats && other.price < best.price)) best = other;
  }
  return {
    index, instance: best.instance, def, shown: { key: best.key, answer: def.answer(best.instance) },
    ...(spec.write && best.number ? { write: { digits: best.number.digits, target: spec.write } } : {}),
  };
}

export interface PlanOptions {
  /** Завдання в порядку гри (з черги повторень, curriculum/review); типово — завдання рівня. */
  specs?: readonly TaskSpec[];
  /** Зміна завдання перед генерацією: крок складності навички (curriculum/adaptSpec). */
  adapt?: (spec: TaskSpec, index: number) => TaskSpec;
}

/** Увесь рівень наперед, з незмінною складністю: dev-сторінки, тести, перелік фраз. Гра планує завдання по одному (planTask). */
export function planLevel(level: Level, seed: number, resolve: GameResolver, options: PlanOptions = {}): PlannedTask[] {
  const planned: PlannedTask[] = [];
  const shown: ShownTask[] = [];
  (options.specs ?? level.tasks).slice(0, TASKS_PER_LEVEL).forEach((source, index) => {
    const task = planTask(level, seed, index, options.adapt ? options.adapt(source, index) : source, resolve, shown);
    if (task.shown) shown.push(task.shown);
    planned.push(task);
  });
  return planned;
}

/** Підсумок рівня для прогресу: скільки завдань з першого разу й чи була допомога Kubika (значок «Nie poddajesz się!»). */
export function summarize(results: readonly TaskOutcome[]): LevelSummary {
  return { firstTry: results.filter((r) => r === 'first').length, togetherUsed: results.includes('together') };
}

/** З якого завдання продовжувати: перше, що ще не має результату. */
export function resumeIndex(run: Pick<LevelRun, 'results'> | undefined): number {
  return Math.min(run?.results.length ?? 0, TASKS_PER_LEVEL);
}

/** Рівень закінчено: усі 6 завдань мають результат. */
export function isLevelFinished(results: readonly TaskOutcome[], total: number = TASKS_PER_LEVEL): boolean {
  return results.length >= total;
}
