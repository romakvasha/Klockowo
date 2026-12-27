import { describe, expect, it } from 'vitest';
import type { MatchInstance } from '../games/cyfraIObrazek/generate';
import { planTask } from '../games/engine/levelPlan';
import type { GameDef, TaskBase } from '../games/engine/types';
import { SAME, type CompareInstance } from '../games/ktoMaWiecej/generate';
import { MAX_TENS_ON_PLATE } from '../games/nakarmZwierzaka/boxPlate';
import type { FeedInstance } from '../games/nakarmZwierzaka/generate';
import { PACK_MAX } from '../games/paczkiPoDziesiec/generate';
import { resolveGame } from '../games/registry';
import type { ChartInstance } from '../games/tajemniczaTablica/generate';
import { frameCells, missing, type TenInstance } from '../games/zrobDziesiatke/generate';
import { STEP_MIN } from './adaptivity';
import { adaptTask, type SkillLevel } from './adaptSpec';
import { LEVELS } from './levels';

const FRAME = 10; // слоти рамки-десятки на тарілці

/** Чого бракує, щоб дати правильну відповідь; null — усе є. */
function blocker(def: GameDef, instance: TaskBase): string | null {
  const answer = def.answer(instance);
  if (!def.check(instance, answer).ok) return `відповідь ${answer} не приймається`;
  if ((def.kindOf?.(instance) ?? def.kind) === 'choice') {
    const values = def.tiles(instance).map((tile) => tile.value);
    if (new Set(values).size !== values.length) return `однакові плитки: ${values.join()}`;
    return values.length >= 2 && values.includes(answer) ? null : `серед плиток ${values.join()} нема ${answer}`;
  }
  switch (instance.game) {
    case 'nakarmZwierzaka': {
      const { n, supply, boxes } = instance as FeedInstance;
      if (boxes) return Math.floor(n / 10) <= MAX_TENS_ON_PLATE ? null : `${n}: коробок на тарілку не вміститься стільки`;
      return n <= Math.min(supply, FRAME) ? null : `треба дати ${n}, а в запасі ${supply}`;
    }
    case 'zrobDziesiatke': {
      const ten = instance as TenInstance;
      return missing(ten) >= 1 && ten.known + missing(ten) <= frameCells(ten) ? null : `${ten.known} і ще ${missing(ten)} не вміщається в рамку`;
    }
    case 'paczkiPoDziesiec': return answer >= 1 && answer <= PACK_MAX ? null : `число ${answer} не зібрати`;
    case 'ktoMaWiecej': return answer !== SAME || (instance as CompareInstance).equalPossible ? null : 'порівну, а кнопки «Tyle samo» нема';
    case 'cyfraIObrazek': {
      const { sets, digits } = instance as MatchInstance;
      return sets.every((set) => digits.filter((d) => d === set.count).length === 1) ? null : `набори й цифри не сходяться: ${digits.join()}`;
    }
    case 'tajemniczaTablica': {
      const { mode, target, max, leaves, paintSet } = instance as ChartInstance;
      if (mode === 'paint') return paintSet.length > 0 && paintSet.every((n) => n <= max) ? null : 'нема що розфарбовувати';
      return target >= 1 && target <= max && !leaves.includes(target) ? null : `числа ${target} не видно`;
    }
    default: return `гра ${instance.game} не описана в цьому тесті`;
  }
}

/** 2026-12-27: коли в навичці «десять і ще n» дитині не йшлося, гра просила дати 16 яблук, а в запасі було 12. */
describe('кожне завдання можна виконати', () => {
  const variants: SkillLevel[] = [-2, -1, 0, 1, 2].map((step) => ({ step, struggle: 0 }));
  variants.push({ step: STEP_MIN, struggle: 1 }); // «інша гра»

  it.each(LEVELS.map((level) => [level.id, level] as const))('%s', (_, level) => {
    for (const skill of variants) {
      for (const spec of new Set(level.tasks)) {
        const adapted = adaptTask(spec, skill, 0, level.world);
        for (let seed = 1; seed <= 40; seed++) {
          const { def, instance } = planTask(level, seed, 0, adapted, resolveGame, []);
          expect(blocker(def!, instance as TaskBase), `крок ${skill.step}, труднощі ${skill.struggle}: ${JSON.stringify(adapted)}`).toBeNull();
        }
      }
    }
  });
});
