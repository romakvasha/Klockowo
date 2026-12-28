// Що пишуть після завдання: чиста логіка між програмою рівнів, планом завдання (games/engine/levelPlan) і прогресом (store).
// Число пишуть цифрами, по клітинці на кожну: одну (W1–W3) або дві, десятки й одиниці (з W4). Сотню не пишуть.
import type { GameDef, TaskBase } from '../games/engine/types';
import { chooseHelp, isNewStep, type WriteHelp, type WriteLevel } from './help';
import type { Ink } from './ink';
import { isDigit, type Digit, type Line } from './strokes';

/** Писання в запланованому завданні: цифри числа зліва направо й межа самостійності (TaskSpec.write). */
export interface PlannedWriting {
  digits: readonly Digit[];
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

/** Цифри числа, 0–99; null — такого числа тут не пишуть. */
export function digitsOf(n: number): readonly Digit[] | null {
  if (isDigit(n)) return [n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return n < 100 && isDigit(tens) && isDigit(ones) ? [tens, ones] : null;
}

export const numberOf = (digits: readonly Digit[]): number => digits.reduce((sum: number, digit) => sum * 10 + digit, 0);

/** Числа, які можна написати після цього завдання: відповідь, а де вона не число — ті, що назве сама гра (GameDef.writes). `tens` — і двоцифрові. */
export function writableNumbers(def: GameDef, instance: TaskBase, tens = false): readonly (readonly Digit[])[] {
  const numbers = def.writes ? def.writes(instance) : def.recordsAnswer === false ? [] : [def.answer(instance)];
  return numbers.map(digitsOf).filter((digits) => digits !== null && digits.length <= (tens ? 2 : 1)) as (readonly Digit[])[];
}

/** Там, де вже пишуть двоцифрові, одна цифра — лише коли двоцифрового завдання не знайшлося. */
const LONE_DIGIT = 1000;

/** Найдешевше з чисел завдання (за рівної ціни — перше) або null, коли писати нічого. Ціна числа — середня з його цифр. */
export function pickNumber(def: GameDef, instance: TaskBase, cost: DigitCost, tens = false): { digits: readonly Digit[]; cost: number } | null {
  let best: { digits: readonly Digit[]; cost: number } | null = null;
  for (const digits of writableNumbers(def, instance, tens)) {
    const price = digits.reduce((sum: number, digit) => sum + cost(digit), 0) / digits.length + (tens && digits.length < 2 ? LONE_DIGIT : 0);
    if (!best || price < best.cost) best = { digits, cost: price };
  }
  return best;
}

/** Допомога для числа — за тією з його цифр, яку дитина вміє найгірше; `demo` — котрусь так ще не писали: лапка спершу показує шлях. */
export function helpFor({ digits, target }: PlannedWriting, levelOf: (digit: Digit) => WriteLevel): { help: WriteHelp; demo: boolean } {
  const level = Math.min(...digits.map(levelOf)) as WriteLevel;
  const help = chooseHelp(level, target);
  return { help, demo: isNewStep(level, help) };
}

/** Чи пише дитина саму відповідь замість вибору плитки: ці цифри вона вже пише без підказки, а завдання питає число з плиток. */
export function writesAnswer({ digits, help }: { digits: readonly Digit[]; help: WriteHelp }, def: GameDef, instance: TaskBase): boolean {
  return help === 'alone' && (def.kindOf?.(instance) ?? def.kind) === 'choice' && def.recordsAnswer !== false && def.answer(instance) === numberOf(digits);
}

/** Проміжок між цифрами на дощечці, одиниць. */
const BETWEEN = 20;

/** Цифри, написані в окремих клітинках, — одним числом поруч: кожна наступна стає праворуч від попередньої. */
export function sideBySide(cells: readonly (readonly Line[])[]): readonly Line[] {
  let right: number | null = null;
  return cells.flatMap((lines): Line[] => {
    const xs = lines.flat().map(([x]) => x);
    if (xs.length === 0) return [];
    const shift = right === null ? 0 : right + BETWEEN - Math.min(...xs);
    right = Math.max(...xs) + shift;
    return lines.map((line): Line => line.map(([x, y]) => [x + shift, y] as const));
  });
}
