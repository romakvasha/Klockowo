import { describe, expect, it } from 'vitest';
import { planTask } from '../games/engine/levelPlan';
import { resolveGame } from '../games/registry';
import { digitCost, emptyWriting, recordWriting } from '../store/writing';
import type { ShownTask } from '../store/types';
import type { WriteHelp } from '../writing/help';
import { INKS } from '../writing/ink';
import { DIGITS } from '../writing/strokes';
import { helpFor, writableNumbers, writesAnswer } from '../writing/written';
import { STEP_MAX, STEP_MIN } from './adaptivity';
import { adaptTask } from './adaptSpec';
import { LEVELS, levelById } from './levels';
import { levelSpecs } from './review';
import type { Level } from './types';

const EARLY = LEVELS.filter(({ world }) => world === 'w1' || world === 'w2');
const SUMS = LEVELS.filter(({ world }) => world === 'w3');
const TENS = LEVELS.filter(({ world }) => ['w4', 'w5', 'w6', 'w7'].includes(world));
const places = (level: Level) => level.tasks.flatMap((task, i) => (task.write ? [i] : []));

/** Рівень, як його грає GameScreen, з кроком складності `step`: що дитина напише, з якою допомогою, скільки разів замість плитки
 *  й скільки місць лишиться без цифри. */
function written(level: Level, seed: number, step: number, before = emptyWriting()) {
  const shown: ShownTask[] = [];
  const helps: WriteHelp[] = [];
  let answers = 0;
  let two = 0;
  let writing = before;
  let missed = 0;
  level.tasks.forEach((spec, index) => {
    const now = writing;
    const planned = planTask(level, seed, index, adaptTask(spec, { step, struggle: 0 }, 0, level.world), resolveGame, shown, (digit) => digitCost(now, digit));
    if (planned.shown) shown.push(planned.shown);
    if (spec.write && !planned.write) missed++;
    if (!planned.write || !planned.def) return;
    const { digits } = planned.write;
    const { help } = helpFor(planned.write, (digit) => writing.digits[digit]?.level ?? 0);
    helps.push(help);
    if (digits.length > 1) two++;
    if (writesAnswer({ digits, help }, planned.def, planned.instance)) answers++;
    for (const digit of digits) writing = recordWriting(writing, { digit, started: help, done: help, ink: INKS[0], lines: [], ms: 1 }, '2026-12-28');
  });
  return { missed, writing, helps, answers, two };
}

describe('де в рівнях пишуть цифру', () => {
  it('у кожному рівні — раз чи двічі, ніколи після останнього завдання; у найпершому дошка чекає до третього', () => {
    for (const level of LEVELS) {
      const at = places(level);
      expect(at.length, level.id).toBeGreaterThanOrEqual(1);
      expect(at.length, level.id).toBeLessThanOrEqual(2);
      expect(at.every((i) => i < level.tasks.length - 1), level.id).toBe(true);
    }
    expect(places(levelById('w1-1'))).toEqual([2, 4]);
  });

  it('спершу по готовій формі, далі по крапках, тоді лише початок, а з Острова Додавання — без підказки; двоцифрові — з W4', () => {
    const helps = (level: Level) => [...new Set(level.tasks.flatMap(({ write }) => write ?? []))];
    const planned = { w1: ['road', 'dots'], w2: ['dots', 'start'], w3: ['alone', 'alone'] } as const;
    for (const level of [...EARLY, ...SUMS]) expect(helps(level), level.id).toEqual([planned[level.world as keyof typeof planned][level.index <= 6 ? 0 : 1]]);
    for (const level of TENS) expect(helps(level), level.id).toEqual(['alone']);
    for (const level of LEVELS) expect(level.tasks.filter(({ writeTens }) => writeTens).length, level.id).toBe(TENS.includes(level) ? places(level).length : 0);
  });

  it('у кожному місці є що писати — з будь-яким кроком складності; з W4 це майже завжди двоцифрове число', () => {
    let [two, all] = [0, 0];
    for (const level of LEVELS) {
      for (let step = STEP_MIN; step <= STEP_MAX; step++) {
        for (let seed = 1; seed <= 25; seed++) {
          const run = written(level, seed, step);
          expect(run.missed, `${level.id}, крок ${step}, зерно ${seed}`).toBe(0);
          if (TENS.includes(level)) [two, all] = [two + run.two, all + run.helps.length];
          else expect(run.two, level.id).toBe(0);
        }
      }
    }
    expect(two / all).toBeGreaterThan(0.85);
  });

  it('за Галявину Лічби дитина пише всі цифри 1–9, до кінця Саду Цифр — кожну з десяти щонайменше двічі', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let writing = emptyWriting();
      for (const level of EARLY) {
        writing = written(level, seed * 31 + level.index, 0, writing).writing;
        if (level.id === 'w1-12') expect(Object.keys(writing.digits).join(''), `W1, зерно ${seed}`).toBe('123456789');
      }
      expect(Math.min(...DIGITS.map((digit) => writing.digits[digit]?.times ?? 0)), `W2, зерно ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('хто пройшов Сад Цифр, на Острові Додавання пише відповіді сам; хто писати ще не пробував, починає з крапок', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let writing = emptyWriting();
      for (const level of EARLY) writing = written(level, seed * 31 + level.index, 0, writing).writing;
      let [answers, places3] = [0, 0];
      for (const level of SUMS) {
        const run = written(level, seed * 31 + level.index, 0, writing);
        writing = run.writing;
        answers += run.answers;
        places3 += run.helps.length;
      }
      expect(places3).toBe(SUMS.length * 2);
      expect(answers / places3, `зерно ${seed}`).toBeGreaterThan(0.6);
      expect(written(SUMS[0]!, seed, 0).helps, `новачок, зерно ${seed}`).toEqual(['dots', 'dots']);
    }
  });

  it('хто дійшов до двоцифрових чисел з усіма цифрами, далі майже завжди пише відповідь сам', () => {
    for (let seed = 1; seed <= 10; seed++) {
      let writing = emptyWriting();
      for (const level of [...EARLY, ...SUMS]) writing = written(level, seed * 31 + level.index, 0, writing).writing;
      const helps: WriteHelp[] = [];
      for (const level of TENS) {
        const run = written(level, seed * 31 + level.index, 0, writing);
        writing = run.writing;
        helps.push(...run.helps);
      }
      expect(helps.filter((help) => help === 'alone').length / helps.length, `зерно ${seed}`).toBeGreaterThan(0.9);
    }
  });

  it('завдання з черги повторень чужого писання в рівень не приносить', () => {
    const level = levelById('w2-4');
    const at = level.tasks.findIndex(({ review }) => review);
    const specs = levelSpecs(level, { swaps: [{ at, level: 'w1-8', index: 1, kind: 'retry' }], warmup: true });
    expect(levelById('w1-8').tasks[1]!.write).toBeDefined();
    expect(specs.find(({ kind }) => kind === 'retry')!.spec.write).toBeUndefined();
  });
});

describe('котру цифру писати', () => {
  it('відповідь; у «Cyfra i obrazek» — одна з пар; порівняння — нічого; двоцифрові — лише де це дозволено', () => {
    for (const level of LEVELS) {
      const shown: ShownTask[] = [];
      level.tasks.forEach((spec, index) => {
        const { def, instance } = planTask(level, 5, index, spec, resolveGame, shown);
        if (!def) return;
        const [one, both] = [writableNumbers(def, instance), writableNumbers(def, instance, true)];
        const answer = def.answer(instance);
        if (spec.game === 'ktoMaWiecej') expect(both).toEqual([]);
        else if (spec.game === 'cyfraIObrazek') expect(both.length, level.id).toBeGreaterThan(1);
        else if (def.recordsAnswer !== false) {
          expect(one).toEqual(answer <= 9 ? [[answer]] : []);
          expect(both).toEqual(answer <= 9 ? [[answer]] : answer > 99 ? [] : [[Math.floor(answer / 10), answer % 10]]);
        }
      });
    }
  });

  it('серед однаково свіжих завдань — те, чию цифру писали найменше; без писання план той самий, що й був', () => {
    const level = levelById('w1-8');
    const spec = level.tasks[1]!;
    const { write: _write, ...plain } = spec;
    for (let seed = 1; seed <= 40; seed++) {
      expect(planTask(level, seed, 1, spec, resolveGame, [], (digit) => (digit === 4 ? 0 : 1)).write?.digits).toEqual([4]);
      const without = planTask(level, seed, 1, plain, resolveGame, [], (digit) => digit);
      expect(without.write).toBeUndefined();
      expect(without.shown).toEqual(planTask(level, seed, 1, plain, resolveGame, []).shown);
    }
  });
});
