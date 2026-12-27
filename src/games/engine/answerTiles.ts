// Три плитки-відповіді, серед яких місце правильної нічого не підказує. Плитки стоять за зростанням, тож коли хибні завжди «на 1 менше» і «на 1 більше»,
// правильна щоразу посередині, і дитина швидко навчилася б торкатися середньої. Тому спершу обираємо, скільки хибних буде меншими за відповідь (0, 1 чи 2 —
// однаково часто), а вже тоді — які саме: типові помилки першими.
import type { Rng } from './rng';

export interface TileOptions {
  min: number;
  max: number;
  /** Помилка, заради якої поставлено завдання (26 ↔ 62, «друга частина»): її плитка є завжди. */
  must?: number | null;
  /** Доповнювати найближчими числами, коли `lures` не вистачає (типово так); false — плитки лише з `lures`. */
  extra?: boolean;
}

const ascending = (a: number, b: number): number => a - b;

/** Дві різні помилки з кроками `near` і `far` у випадковий бік: «не ті десятки» і «не ті одиниці» тощо; далі — дзеркальні. */
export function slips(answer: number, near: number, far: number, rng: Rng): number[] {
  const side = rng.next() < 0.5 ? -1 : 1;
  return [answer + side * near, answer - side * far, answer - side * near, answer + side * far];
}

/** Найближчі числа по обидва боки (крок `step`), коли типових помилок не вистачає. */
export function nearby(answer: number, step = 1, count = 4): number[] {
  return Array.from({ length: count }, (_, i) => [answer - (i + 1) * step, answer + (i + 1) * step]).flat();
}

/** Відповідь і дві хибні плитки за зростанням. `lures` — можливі помилки, важливіші першими; те, що поза межами, відпадає. Коли з одного боку чисел нема
 *  (відповідь біля краю діапазону), хибні беруться з другого. */
export function answerTiles(answer: number, lures: readonly number[], { min, max, must = null, extra = true }: TileOptions, rng: Rng): number[] {
  const fits = (n: number) => n >= min && n <= max && n !== answer;
  const key = must !== null && fits(must) ? must : null;
  const pool = [...new Set([...(key === null ? [] : [key]), ...lures.filter(fits), ...(extra ? nearby(answer).filter(fits) : [])])];
  const below = pool.filter((n) => n < answer);
  const above = pool.filter((n) => n > answer);
  // з обов'язковою плиткою з одного боку друга стає на той самий бік удвічі частіше: тоді всі три місця знову рівні (боки обов'язкової — навпіл)
  const wanted = key === null ? [0, 1, 2] : key < answer ? [1, 2, 2] : [0, 0, 1];
  const possible = wanted.filter((k) => k <= below.length && 2 - k <= above.length);
  // біля краю діапазону (2 із чисел 1…10) — частіше посередині: на самому краю відповідь і так завжди крайня
  if (key === null && possible.length === 2) possible.push(1);
  const smaller = possible.length > 0 ? rng.pick(possible) : Math.min(2, below.length);
  return [...below.slice(0, smaller), answer, ...above.slice(0, 2 - smaller)].sort(ascending);
}
