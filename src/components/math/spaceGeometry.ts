// Геометрія прямої 0–100 з позначками десятків («Skoki żabki» з ракетою, W7; BRIEF §10 «прямі 0–20 і 0–100 з позначками десятків»). Чиста: число → x у design-px.
// Широкий екран показує всю пряму; на вузькому 100 одиниць стислися б до 3 px на одиницю з нечитабельними цифрами, тож там видно відрізок прямої, де летить
// ракета (від десятка до десятка), а самі цифри й ракета лишаються великими.
import { DIGIT_H, layoutDigits } from '../ui/digitLayout';

/** Поле ліворуч і праворуч від крайніх позначок. */
export const SPACE_PAD = 36;
export const SPACE_LINE_Y = 124;
export const SPACE_H = 226;
/** Ракета: розмір у design-px (91×148 у дизайні × 0,6). */
export const ROCKET_W = 55;
export const ROCKET_H = 89;
/** Висота цифр: десятки під лінією; старт і посадка на табличці. */
export const LABEL_H = 24;
export const MARK_H = 26;
export const LABEL_Y = SPACE_LINE_Y + 32;
export const MARK_Y = SPACE_LINE_Y + 64;

export const SPACE_MAX_SCALE = 1.3;
/** Одиниця прямої, design-px: щонайменше — щоб підписи сусідніх десятків (90 і 100) не торкались; щонайбільше — щоб пряма лишалась прямою. */
const MIN_UNIT = 4.4;
const MAX_UNIT = 16;
/** Від такої ширини (px екрана) видно всю пряму 0–100. */
const FULL_LINE_W = 520;
/** Найкоротший відрізок на вузькому екрані. */
const MIN_SPAN = 30;
/** Позначки одиниць малюються, коли між ними на екрані не менше px. */
const FINE_PX = 4;

export interface SpaceView {
  /** Перше й останнє число, які видно (десятки). */
  from: number;
  to: number;
  /** Скільки design-px на одиницю. */
  unit: number;
  width: number;
  height: number;
  /** Чи видно позначки одиниць. */
  fine: boolean;
}

/** Який відрізок прямої видно: від десятка перед стартом до десятка після посадки, з десятком запасу навколо, коли є місце, і не коротший за 30. */
export function spaceWindow(freeW: number, start: number, target: number): { from: number; to: number } {
  if (freeW >= FULL_LINE_W) return { from: 0, to: 100 };
  let from = Math.floor(start / 10) * 10;
  let to = Math.ceil(target / 10) * 10;
  // десяток запасу після посадки й перед стартом: видно, що пряма триває
  if (to < 100 && to === target) to += 10;
  if (from > 0 && from === start) from -= 10;
  for (let right = true; to - from < MIN_SPAN; right = !right) {
    if (right && to < 100) to += 10;
    else if (from > 0) from -= 10;
    else to += 10;
  }
  return { from, to };
}

/** Вигляд прямої для вільної ділянки `free` (px екрана). */
export function spaceView(free: { w: number; h: number }, start: number, target: number): SpaceView {
  const { from, to } = spaceWindow(free.w, start, target);
  const span = to - from;
  const scale = Math.max(0.1, Math.min(SPACE_MAX_SCALE, free.h / SPACE_H, free.w / (2 * SPACE_PAD + span * MIN_UNIT)));
  const unit = Math.min(MAX_UNIT, (free.w / scale - 2 * SPACE_PAD) / span);
  return { from, to, unit, width: 2 * SPACE_PAD + span * unit, height: SPACE_H, fine: unit * scale >= FINE_PX };
}

/** Де на прямій стоїть число n: x центра позначки. */
export function lineX(view: SpaceView, n: number): number {
  if (!Number.isFinite(n) || n < view.from || n > view.to) throw new RangeError(`lineX: ${view.from}–${view.to} expected, got ${n}`);
  return SPACE_PAD + (n - view.from) * view.unit;
}

export interface Tick {
  n: number;
  /** Висота позначки: десяток 26, п'ятірка 16, одиниця 9. */
  h: number;
  /** Підписана цифрою (десятки). */
  labelled: boolean;
}

/** Позначки видимого відрізка: підписані десятки, довші п'ятірки, короткі одиниці (коли для них є місце). */
export function ticks(view: SpaceView): Tick[] {
  return Array.from({ length: view.to - view.from + 1 }, (_, i) => view.from + i)
    .map((n): Tick => ({ n, h: n % 10 === 0 ? 26 : n % 5 === 0 ? 16 : 9, labelled: n % 10 === 0 }))
    .filter((t) => view.fine || t.n % 5 === 0);
}

/** Куди стає ракета на числі n: центр низу — на самій лінії (x = lineX(n)), корпус угору. */
export function rocketAnchor(view: SpaceView, n: number): { x: number; y: number } {
  return { x: lineX(view, n), y: SPACE_LINE_Y - 6 };
}

/** Ширина таблички з числом (цифри, поля 8 px і рамка). */
export const markWidth = (n: number): number => Math.ceil((layoutDigits(n).width / DIGIT_H) * MARK_H) + 21;

/** Центри табличок старту й посадки: під своїми позначками, а коли числа поруч (92 і 94) — розсунуті, щоб обидві було видно. */
export function markPlaces(view: SpaceView, marks: readonly number[]): { n: number; x: number }[] {
  const places = [...marks].sort((a, b) => a - b).map((n) => ({ n, x: lineX(view, n) }));
  const [a, b] = places;
  if (a && b) {
    const need = (markWidth(a.n) + markWidth(b.n)) / 2 + 6;
    const lack = need - (b.x - a.x);
    if (lack > 0) {
      a.x -= lack / 2;
      b.x += lack / 2;
    }
  }
  // не за краєм: зсуваємо обидві разом
  const left = Math.min(0, ...places.map((p) => p.x - markWidth(p.n) / 2));
  const right = Math.max(view.width, ...places.map((p) => p.x + markWidth(p.n) / 2)) - view.width;
  return places.map((p) => ({ n: p.n, x: p.x - left - right }));
}
