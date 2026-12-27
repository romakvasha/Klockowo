// Де в рівнях дитина пише цифру (src/writing). Нових рівнів для цього немає: писання — продовження завдання. Дитина порахувала й відповіла —
// відкривається дошка «A teraz napisz cyfrę…». Відповідь на той час уже збережено, тож писання не змінює ні кісточок, ні адаптивності.
import type { WriteHelp } from '../writing/help';
import type { TaskSpec } from './types';

/** Позначає завдання з номерами `at`: після них пишуть цифру не самостійніше, ніж `help` (точну допомогу вибирає chooseHelp за прогресом).
 *  Останнє завдання рівня не чіпаємо: за ним одразу «Koniec poziomu». */
export function writeAfter(tasks: readonly TaskSpec[], at: readonly number[], help: WriteHelp): readonly TaskSpec[] {
  return tasks.map((task, i) => (at.includes(i) ? { ...task, write: help } : task));
}
