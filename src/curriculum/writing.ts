// Де в рівнях дитина пише цифру (src/writing). Нових рівнів для цього немає: писання — продовження завдання. Дитина порахувала й відповіла —
// відкривається дошка «A teraz napisz cyfrę…». Відповідь на той час уже збережено, тож писання не змінює ні кісточок, ні адаптивності.
import type { WriteHelp } from '../writing/help';
import type { TaskSpec } from './types';

/** Позначає завдання з номерами `at`: після них пишуть цифру не самостійніше, ніж `help` (точну допомогу вибирає chooseHelp за прогресом).
 *  Останнє завдання рівня не чіпаємо: за ним одразу «Koniec poziomu». */
export function writeAfter(tasks: readonly TaskSpec[], at: readonly number[], help: WriteHelp): readonly TaskSpec[] {
  return tasks.map((task, i) => (at.includes(i) ? { ...task, write: help } : task));
}

/** Де пишуть у рівні W4–W7, якщо не сказано інакше: після другого й четвертого завдання. */
const TENS_AT: readonly number[] = [1, 3];

/** Те саме для W4–W7: двоцифрове число, десятки й одиниці, без підказки. Рівні, де на тих місцях немає числа-відповіді (порівняння,
 *  розфарбування), називають свої місця в `elsewhere` — за номером рівня. */
export function writeNumbers<L extends { tasks: readonly TaskSpec[] }>(levels: readonly L[], elsewhere: Readonly<Record<number, readonly number[]>> = {}): readonly L[] {
  return levels.map((level, i) => ({
    ...level,
    tasks: writeAfter(level.tasks, elsewhere[i + 1] ?? TENS_AT, 'alone').map((task) => (task.write ? { ...task, writeTens: true } : task)),
  }));
}
