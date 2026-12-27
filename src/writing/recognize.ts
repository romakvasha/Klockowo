// Чи схоже написане на потрібну цифру. Крихітна мережа (net.ts) працює на самому пристрої: без інтернету, без звернень назовні й без збереження.
// Правило поблажливе: дитяча цифра крива, тож досить, щоб потрібна була серед здогадок. Коли видно іншу або нічого не розібрати, що робити далі,
// вирішує той, хто питає (WriteStep, AnswerPad): написане «помилкою» саме не стає.
import { NET, type Packed } from './net';
import { distance, lengthOf, type Digit, type Line, type Pt } from './strokes';

/** ok — це вона; mirror — вона, але дзеркальна; other — видно іншу цифру; unclear — не розібрати. */
export type Reading = 'ok' | 'mirror' | 'other' | 'unclear';

export interface Read {
  is: Reading;
  /** Яку цифру видно; null — не розібрати. */
  seen: Digit | null;
}

const GRID = 8;
const DIRS = 4;
const INPUTS = GRID * GRID * DIRS + 2;
/** Відповіді мережі: десять цифр, тоді дзеркальні (0 і 8 у дзеркалі такі самі), остання — «ні на що не схоже». */
const MIRRORED: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 9];
const OUTPUTS = 10 + MIRRORED.length + 1;
/** Потрібна цифра зараховується, коли мережа дає їй хоч стільки. */
const ENOUGH = 0.1;
const MIRROR_SURE = 0.4;
const OTHER_SURE = 0.6;
/** Лінії, коротші за цю частку всього написаного, — випадкові цятки. */
const SPECK = 0.03;
/** Напрям беремо з відрізків не коротших за цей (висота цифри — 1): тремтіння руки згладжується. */
const SMOOTH = 0.055;
/** Вужче — майже паличка: ширину не розтягуємо, інакше тремтіння одиниці стало б на пів дошки. */
const NARROW = 0.34;
/** Ширше за висоту в стільки разів — це рисочка, а не цифра. */
const FLAT = 2;

const unpack = ({ s, v }: Packed): Float32Array => Float32Array.from(atob(v), (c) => ((c.charCodeAt(0) << 24) >> 24) * s);
const net = { h: NET.h, w1: unpack(NET.w1), b1: unpack(NET.b1), w2: unpack(NET.w2), b2: unpack(NET.b2) };

/** Написане → сітка 8×8, у клітинці — скільки ліній якого напряму. Розмір і місце на дошці, порядок і напрям рухів не важать.
 *  null — цифри там бути не може: порожньо, цятка чи лежача рисочка. */
function features(drawn: readonly Line[]): Float32Array | null {
  const all = drawn.reduce((sum, line) => sum + lengthOf(line), 0);
  if (!(all > 0)) return null;
  const lines = drawn.filter((line) => lengthOf(line) > all * SPECK);
  const xs = lines.flat().map((p) => p[0]);
  const ys = lines.flat().map((p) => p[1]);
  const w = Math.max(Math.max(...xs) - Math.min(...xs), 1e-6);
  const h = Math.max(Math.max(...ys) - Math.min(...ys), 1e-6);
  const mid: Pt = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
  const shape = w / h;
  if (shape > FLAT) return null;
  const wide = shape < NARROW ? shape : Math.min(1.25, Math.sqrt(shape * 0.62));
  const fit = 1 / Math.max(1, wide);
  const out = new Float32Array(INPUTS);
  let total = 0;

  for (const line of lines) {
    const scaled = line.map(([x, y]): Pt => [((x - mid[0]) * wide * fit) / w, ((y - mid[1]) * fit) / h]);
    const path: Pt[] = [scaled[0]!];
    for (const p of scaled) if (distance(p, path[path.length - 1]!) >= SMOOTH) path.push(p);
    if (path.length < 2) path.push(scaled[scaled.length - 1]!);
    for (let i = 1; i < path.length; i++) total += addPiece(out, path[i - 1]!, path[i]!);
  }
  for (let i = 0; i < INPUTS - 2; i++) out[i] = Math.sqrt(out[i]!) * 2;
  out[INPUTS - 2] = shape < NARROW ? 1 : 0;
  out[INPUTS - 1] = Math.min(3, total) / 3;
  return out;
}

/** Розкладає відрізок по клітинках сітки (плавно, між чотирма сусідніми) і двох найближчих напрямах; повертає його довжину. */
function addPiece(out: Float32Array, a: Pt, b: Pt): number {
  const length = distance(a, b);
  if (length === 0) return 0;
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const turn = ((angle < 0 ? angle + Math.PI : angle) / Math.PI) * DIRS;
  const from = Math.floor(turn) % DIRS;
  const to = (from + 1) % DIRS;
  const between = turn - Math.floor(turn);
  const parts = Math.max(1, Math.ceil(length / 0.03));
  for (let j = 0; j < parts; j++) {
    const t = (j + 0.5) / parts;
    const x = ((a[0] + (b[0] - a[0]) * t) / 1.12 + 0.5) * GRID - 0.5;
    const y = ((a[1] + (b[1] - a[1]) * t) / 1.12 + 0.5) * GRID - 0.5;
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - cx, y - cy];
    for (const [gx, gy, share] of [[cx, cy, (1 - fx) * (1 - fy)], [cx + 1, cy, fx * (1 - fy)], [cx, cy + 1, (1 - fx) * fy], [cx + 1, cy + 1, fx * fy]] as const) {
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
      const cell = (gy * GRID + gx) * DIRS;
      out[cell + from]! += (length / parts) * share * (1 - between);
      out[cell + to]! += (length / parts) * share * between;
    }
  }
  return length;
}

/** Наскільки написане схоже на кожну з відповідей; разом 1. */
function likeness(x: Float32Array): number[] {
  const hidden = Array.from({ length: net.h }, (_, j) => {
    let sum = net.b1[j]!;
    for (let i = 0; i < INPUTS; i++) sum += net.w1[j * INPUTS + i]! * x[i]!;
    return sum > 0 ? sum : 0.05 * sum;
  });
  const raw = Array.from({ length: OUTPUTS }, (_, k) => hidden.reduce((sum, v, j) => sum + net.w2[k * net.h + j]! * v, net.b2[k]!));
  const top = Math.max(...raw);
  const grown = raw.map((v) => Math.exp(v - top));
  const sum = grown.reduce((a, b) => a + b, 0);
  return grown.map((v) => v / sum);
}

const UNCLEAR: Read = { is: 'unclear', seen: null };

/** Чи написано на дошці цифру `want`, а якщо ні — що там видно. */
export function readDigit(drawn: readonly Line[], want: Digit): Read {
  const x = features(drawn);
  if (!x) return UNCLEAR;
  const like = likeness(x);
  const at = MIRRORED.indexOf(want);
  const mirrored = at < 0 ? 0 : like[10 + at]!;
  if (like[want]! >= ENOUGH && like[want]! >= mirrored) return { is: 'ok', seen: want };
  if (mirrored >= MIRROR_SURE) return { is: 'mirror', seen: want };
  const best = like.indexOf(Math.max(...like));
  if (best === OUTPUTS - 1 || like[best]! < OTHER_SURE) return UNCLEAR;
  return { is: 'other', seen: best < 10 ? (best as Digit) : MIRRORED[best - 10]! };
}
