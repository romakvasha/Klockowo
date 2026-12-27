// Крапки, з яких складено цифру («Połącz kropki po kolei»): одна розкладка на цифру. Де шлях вертається тим самим місцем (перехрестя вісімки, замкнений
// нуль), крапка одна на обидва проходи й лишається, доки її пройдуть востаннє, — інакше крапки там збивались би докупи.
import { DIGITS, PATHS, distance, type Digit, type Pt } from './strokes';

/** Коли шлях проходить крапку: номер лінії й точки на ній. */
export type Pass = readonly [stroke: number, at: number];

export interface GuideDot {
  readonly p: Pt;
  readonly passes: readonly Pass[];
}

/** Між сусідніми крапками — приблизно стільки точок шляху (16 одиниць: сонечко з номером не зачіпає сусідньої). */
const GAP = 8;
/** Ближче — це та сама крапка, одиниць. */
const NEAR = 9;

function layout(digit: Digit): GuideDot[] {
  const dots: { p: Pt; passes: Pass[] }[] = [];
  PATHS[digit].forEach((line, stroke) => {
    const last = line.length - 1;
    const parts = Math.max(2, Math.round(last / GAP));
    for (let n = 0; n <= parts; n++) {
      const at = Math.round((n * last) / parts);
      const p = line[at]!;
      const same = dots.find((dot) => distance(dot.p, p) < NEAR);
      if (same) same.passes.push([stroke, at]);
      else dots.push({ p, passes: [[stroke, at]] });
    }
  });
  return dots;
}

export const DOTS = Object.fromEntries(DIGITS.map((digit) => [digit, layout(digit)])) as unknown as Readonly<Record<Digit, readonly GuideDot[]>>;

/** Крапки, які ще попереду, коли пишеться лінія `stroke` і пройдено `at` її точок, і найближча з них — куди вести далі. */
export function dotsAhead(digit: Digit, stroke: number, at: number): { dots: Pt[]; next: Pt | null } {
  const dots: Pt[] = [];
  let next: Pt | null = null;
  let soonest = Number.POSITIVE_INFINITY;
  for (const { p, passes } of DOTS[digit]) {
    if (passes.some(([k, i]) => k > stroke || (k === stroke && (i > at || at === 0)))) dots.push(p);
    for (const [k, i] of passes) {
      if (k !== stroke || i <= at || i >= soonest) continue;
      soonest = i;
      next = p;
    }
  }
  return { dots, next };
}
