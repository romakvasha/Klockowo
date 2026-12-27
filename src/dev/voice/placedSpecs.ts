// Усі завдання програми в усіх місцях, де їх можуть грати: кроки складності −2…2 (adaptSpec), інша гра на найнижчому кроці (altSpec) і повторення
// (curriculum/review): завдання одного світу стоїть у слоті-повторенні рівня іншого світу й бере звідти предмети та межу чисел.
import { STEP_MAX, STEP_MIN } from '../../curriculum/adaptivity';
import { adaptSpec, altSpec } from '../../curriculum/adaptSpec';
import { LEVELS } from '../../curriculum/levels';
import type { TaskSpec, WorldKey } from '../../curriculum/types';
import { WORLD_KEYS, worldById } from '../../curriculum/worlds';

/** Завдання після адаптації й світ, у якому його грають. */
export interface PlacedSpec {
  spec: TaskSpec;
  world: WorldKey;
}

export function placedSpecs(): PlacedSpec[] {
  const sources = new Map<string, TaskSpec>();
  for (const level of LEVELS) {
    for (const task of level.tasks) {
      const spec: TaskSpec = { ...task, review: false, write: undefined };
      sources.set(JSON.stringify(spec), spec);
    }
  }
  const placed = new Map<string, PlacedSpec>();
  for (const world of WORLD_KEYS) {
    const { range } = worldById(world);
    for (const source of sources.values()) {
      for (let step = STEP_MIN; step <= STEP_MAX; step++) {
        const alt = step === STEP_MIN ? altSpec(source, world) : null;
        for (const base of alt ? [source, alt] : [source]) {
          const spec = adaptSpec(base, step, range);
          placed.set(`${world} ${JSON.stringify(spec)}`, { spec, world });
        }
      }
    }
  }
  return [...placed.values()];
}
