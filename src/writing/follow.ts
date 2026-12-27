// Ведення пальцем «по формі» (готова доріжка) і «по крапках». Помилки тут немає: лапка йде лише вперед і лише поруч із пальцем, а палець
// збоку — вона просто чекає. Дотики вздовж доріжки замість ведення теж працюють: кожен пересуває лапку на крок (альтернатива перетягуванню).
import { PATHS, distance, type Digit, type Line, type Pt } from './strokes';

export type Guide = 'road' | 'dots';

/** Палець має лягти не далі від лапки, щоб її «взяти». */
const GRAB = 32;
/** На скільки точок шляху вперед може стрибнути лапка за один рух: петлі вісімки так не перескочити. */
const AHEAD = 13;
/** Далі від шляху — лапка чекає. По крапках лінія своя, тож тримаємось ближче, інакше цифра вийшла б кривою. */
const SIDE: Readonly<Record<Guide, number>> = { road: 27, dots: 20 };
/** Лінія дописана, коли до її кінця лишилось стільки точок. */
const TAIL = 5;
/** Довгий рух між двома подіями браузера проходимо такими кроками, одиниць. */
const STRIDE = 4;

export interface Trace {
  readonly digit: Digit;
  readonly guide: Guide;
  /** Яка лінія пишеться (дорівнює кількості ліній, коли цифру дописано) і де на ній лапка — номер точки PATHS. */
  stroke: number;
  at: number;
  /** Палець тримає лапку. */
  holding: boolean;
  /** Палець зійшов зі шляху: лапка чекає. */
  off: boolean;
  /** Слід пальця дитини — лише по крапках (на доріжці заповнюється сама доріжка). */
  lines: Pt[][];
  done: boolean;
}

/** Що сталося від руху: на скільки точок пройшла лапка, чи дописано лінію й чи дописано цифру. */
export interface Progress {
  steps: number;
  stroke: boolean;
  done: boolean;
}

export function startTrace(digit: Digit, guide: Guide): Trace {
  return { digit, guide, stroke: 0, at: 0, holding: false, off: false, lines: [], done: false };
}

export const traceLines = (trace: Trace): readonly Line[] => PATHS[trace.digit];

/** Один дрібний крок пальця. */
function step(trace: Trace, finger: Pt): { moved: number; ended: boolean } {
  const line = PATHS[trace.digit][trace.stroke];
  const still = { moved: 0, ended: false };
  if (!line) return still;
  if (!trace.holding) {
    if (distance(line[trace.at]!, finger) > GRAB) return still;
    trace.holding = true;
  }
  let best = trace.at;
  let near = distance(line[best]!, finger);
  for (let i = trace.at + 1; i <= Math.min(line.length - 1, trace.at + AHEAD); i++) {
    const gap = distance(line[i]!, finger);
    if (gap < near) {
      near = gap;
      best = i;
    }
  }
  trace.off = near > SIDE[trace.guide];
  if (trace.off) return still;
  const moved = best - trace.at;
  trace.at = best;
  if (best < line.length - TAIL) return { moved, ended: false };
  trace.at = 0;
  trace.stroke += 1;
  trace.holding = false;
  trace.done = trace.stroke >= PATHS[trace.digit].length;
  return { moved, ended: true };
}

/** Палець торкнувся дошки. */
export function traceDown(trace: Trace, finger: Pt): Progress {
  trace.holding = false;
  return traceMove(trace, finger, finger);
}

/** Палець пройшов від `from` до `to`. Після кінця лінії лапка переходить на початок наступної; за неї треба взятися наново. */
export function traceMove(trace: Trace, from: Pt, to: Pt): Progress {
  const out: Progress = { steps: 0, stroke: false, done: false };
  const parts = Math.max(1, Math.ceil(distance(from, to) / STRIDE));
  const drawing = trace.guide === 'dots';
  for (let i = 1; i <= parts && !trace.done; i++) {
    const finger: Pt = [from[0] + ((to[0] - from[0]) * i) / parts, from[1] + ((to[1] - from[1]) * i) / parts];
    const { moved, ended } = step(trace, finger);
    out.steps += moved;
    out.stroke ||= ended;
    if (!drawing || !(trace.holding || ended)) continue;
    // слід не рветься, коли палець на мить зійшов збоку: він належить лінії, яку зараз пишуть
    const own = ended ? trace.stroke - 1 : trace.stroke;
    if (trace.off) continue;
    (trace.lines[own] ??= []).push(finger);
  }
  out.done = trace.done;
  return out;
}

/** Палець відпущено. */
export function traceUp(trace: Trace): void {
  trace.holding = false;
  trace.off = false;
}

/** Пройдена частина цифри, 0…1: від неї росте висота «бульку». */
export function traceShare(trace: Trace): number {
  const lines = PATHS[trace.digit];
  const all = lines.reduce((sum, line) => sum + line.length, 0);
  const passed = lines.slice(0, trace.stroke).reduce((sum, line) => sum + line.length, 0);
  return Math.min(1, (passed + trace.at) / all);
}
