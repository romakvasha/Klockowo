// Яку цифру пишуть після завдання: чиста логіка між програмою рівнів, планом завдання (games/engine/levelPlan) і прогресом (store).
import type { GameDef, TaskBase } from '../games/engine/types';
import type { WriteHelp } from './help';
import type { Ink } from './ink';
import { isDigit, type Digit } from './strokes';

/** Писання в запланованому завданні: цифра й межа самостійності (TaskSpec.write). */
export interface PlannedWriting {
  digit: Digit;
  target: WriteHelp;
}

/** Дописана цифра — для збереження. */
export interface WrittenDigit {
  digit: Digit;
  /** Допомога на початку й та, з якою вийшло (після невдач її стає більше). */
  started: WriteHelp;
  done: WriteHelp;
  ink: Ink;
  /** Слід пальця дитини (strokes.pack); на готовій доріжці — порожньо. */
  lines: number[][];
  ms: number;
}

/** Ціна цифри: менша — краще писати саме її (store/writing.ts digitCost). */
export type DigitCost = (digit: Digit) => number;

/** Цифри, які можна написати після цього завдання: відповідь, а де вона не число — ті, що назве сама гра (GameDef.writes). */
export function writableDigits(def: GameDef, instance: TaskBase): readonly Digit[] {
  const numbers = def.writes ? def.writes(instance) : def.recordsAnswer === false ? [] : [def.answer(instance)];
  return numbers.filter(isDigit);
}

/** Найдешевша з цифр завдання (за рівної ціни — перша) або null, коли писати нічого: відповідь — 10 чи більше. */
export function pickDigit(def: GameDef, instance: TaskBase, cost: DigitCost): { digit: Digit; cost: number } | null {
  let best: { digit: Digit; cost: number } | null = null;
  for (const digit of writableDigits(def, instance)) {
    const price = cost(digit);
    if (!best || price < best.cost) best = { digit, cost: price };
  }
  return best;
}

/** Чи пише дитина саму відповідь замість вибору плитки: цю цифру вона вже пише без підказки, а завдання питає число з плиток. */
export function writesAnswer({ digit, help }: { digit: Digit; help: WriteHelp }, def: GameDef, instance: TaskBase): boolean {
  return help === 'alone' && (def.kindOf?.(instance) ?? def.kind) === 'choice' && def.recordsAnswer !== false && def.answer(instance) === digit;
}
