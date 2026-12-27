import { describe, expect, it } from 'vitest';
import { TASKS_PER_LEVEL, planTask } from '../games/engine/levelPlan';
import { createRng } from '../games/engine/rng';
import { resolveGame } from '../games/registry';
import type { ShownTask } from '../store/types';
import { STEP_MAX, STEP_MIN, type Struggle } from './adaptivity';
import { adaptTask, type SkillLevel } from './adaptSpec';
import { LEVELS, levelById } from './levels';
import type { Level } from './types';

/** Рівень, як його грає GameScreen: завдання планується, коли до нього дійшла черга, зі своїм кроком складності — той змінюється посеред рівня. */
function play(level: Level, seed: number, skillAt: (index: number) => SkillLevel): ShownTask[] {
  const shown: ShownTask[] = [];
  level.tasks.forEach((spec, index) => {
    const task = planTask(level, seed, index, adaptTask(spec, skillAt(index), 0, level.world), resolveGame, shown);
    if (task.shown) shown.push(task.shown);
  });
  return shown;
}
const steps = (...list: number[]) => (index: number): SkillLevel => ({ step: list[index] ?? 0, struggle: 0 });
const inRow = (shown: readonly ShownTask[]) => shown.filter((task, i) => task.key === shown[i - 1]?.key);
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Власник, 2026-12-27: у рівні 2 світу 1 «policz biedronki» прийшло як 7, 2, 2, 7 — після зміни кроку складності гра порівнювала нове число не з тим, що показала. */
describe('однакові завдання в рівні', () => {
  it('жоден рівень не дає того самого завдання двічі поспіль, хоч би як змінювалась складність', () => {
    for (const level of LEVELS) {
      for (const seed of seeds(30)) {
        const rng = createRng(seed);
        const skillAt = (): SkillLevel => {
          const step = rng.int(STEP_MIN, STEP_MAX);
          return { step, struggle: (step === STEP_MIN ? rng.int(0, 1) : 0) as Struggle };
        };
        const shown = play(level, seed, skillAt);
        expect(shown, level.id).toHaveLength(TASKS_PER_LEVEL);
        expect(inRow(shown), `${level.id} #${seed}: ${shown.map((task) => task.key).join(' ')}`).toEqual([]);
      }
    }
  });

  it('рівень 2 світу 1 без помилок (крок росте між 4-м і 5-м завданням): шість різних чисел', () => {
    for (const seed of seeds(500)) {
      const numbers = play(levelById('w1-2'), seed, steps(1, 1, 1, 1, 2, 2)).map((task) => task.answer);
      expect(new Set(numbers).size, numbers.join(' ')).toBe(TASKS_PER_LEVEL);
    }
  });

  it('рівень 1 світу 1 має лише числа 1–3: кожне рівно двічі й не поспіль', () => {
    for (const seed of seeds(200)) {
      const numbers = play(levelById('w1-1'), seed, steps()).map((task) => task.answer);
      expect([...numbers].sort(), numbers.join(' ')).toEqual([1, 1, 2, 2, 3, 3]);
      expect(numbers.some((n, i) => n === numbers[i - 1])).toBe(false);
    }
  });

  it('«Tajemnicza tablica»: розфарбовувати щоразу іншу цифру', () => {
    for (const id of ['w6-7', 'w6-8'] as const) {
      for (const seed of seeds(100)) {
        const painted = play(levelById(id), seed, steps()).map((task) => task.key).filter((key) => key.startsWith('tajemniczaTablica:_'));
        expect(painted.length, id).toBeGreaterThan(1);
        expect(new Set(painted).size, painted.join(' ')).toBe(painted.length);
      }
    }
  });

  it('кожне завдання програми на кожному кроці складності має щонайменше три різні варіанти', () => {
    const variants: SkillLevel[] = [-2, -1, 0, 1, 2].map((step) => ({ step, struggle: 0 }));
    variants.push({ step: STEP_MIN, struggle: 1 });
    for (const level of LEVELS) {
      for (const skill of variants) {
        for (const spec of new Set(level.tasks)) {
          const adapted = adaptTask(spec, skill, 0, level.world);
          const keys = new Set(seeds(40).map((seed) => planTask(level, seed, 0, adapted, resolveGame, []).shown?.key));
          expect(keys.size, `${level.id} крок ${skill.step}: ${JSON.stringify(adapted)}`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
});
