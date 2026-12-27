// «Policz i dotknij» (BRIEF §7 гра 1, PEDAGOGY §2 п.1): 3–20 предметів на сцені й вибір із 3 плиток-відповідей.
// Генератор детермінований: кількість, відповіді-плитки й варіації вигляду залежать лише від TaskSpec і потоку rng завдання.
import { missionObject } from '../../curriculum/flow';
import type { AnswerStyle, Arrangement, CountTask, TaskSpec } from '../../curriculum/types';
import { worldById } from '../../curriculum/worlds';
import type { ObjectId } from '../../speech/nouns';
import { answerTiles, slips } from '../engine/answerTiles';
import type { Rng } from '../engine/rng';
import type { GenContext, TaskBase } from '../engine/types';

export interface CountInstance extends TaskBase {
  game: 'policzIDotknij';
  object: ObjectId;
  count: number;
  arrangement: Arrangement;
  look: 'distinct' | 'similar';
  answers: AnswerStyle;
  /** Три значення плиток за зростанням; серед них `count`. */
  options: readonly number[];
  /** Зерно розкладки й дрібних відмінностей предметів. */
  seed: number;
}

/** Число з діапазону завдання; не те саме, що в попереднього завдання рівня, якщо в діапазоні є вибір. */
export function pickCount(range: readonly [number, number], previous: readonly number[], rng: Rng): number {
  const [min, max] = range;
  const last = previous[previous.length - 1];
  if (min === max) return min;
  const pool: number[] = [];
  for (let n = min; n <= max; n++) if (n !== last) pool.push(n);
  return rng.pick(pool);
}

/** Дві хибні відповіді: одна поряд (±1 — типова помилка лічби), друга зазвичай на два від правильної; у межах [1, ceiling].
 *  Результат разом із `count` — три різні числа за зростанням. */
export function pickOptions(count: number, ceiling: number, rng: Rng): number[] {
  return answerTiles(count, slips(count, 1, 2, rng), { min: 1, max: ceiling }, rng);
}

export function generateCount(spec: CountTask, ctx: GenContext): CountInstance {
  const world = worldById(ctx.world);
  const count = pickCount(spec.count, ctx.previous, ctx.rng);
  // плитки не виходять за верхню межу чисел світу (W1 — десять), навіть коли рівень вчить лише малі числа: 3 серед 2, 3, 5 тощо
  const ceiling = Math.max(world.range[1], count);
  return {
    game: 'policzIDotknij',
    skill: spec.skill,
    review: spec.review === true,
    object: missionObject(ctx.level),
    count,
    arrangement: spec.arrangement,
    look: spec.look,
    answers: spec.answers,
    options: pickOptions(count, ceiling, ctx.rng),
    seed: ctx.rng.int(0, 2 ** 31 - 1),
  };
}

/** Заготівля для реєстру: TaskSpec завжди CountTask, коли гра — policzIDotknij. */
export function generateFromSpec(spec: TaskSpec, ctx: GenContext): CountInstance {
  if (spec.game !== 'policzIDotknij') throw new Error(`policzIDotknij cannot generate ${spec.game}`);
  return generateCount(spec, ctx);
}
