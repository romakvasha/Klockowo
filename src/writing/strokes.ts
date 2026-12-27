// Цифри як рухи руки: форма — та сама, що на плитках (assets/digits), порядок і напрям ліній — шкільні. Звірено за українським посібником
// (ред. Н. О. Янко, 2018) і польськими плакатами «z kierunkiem pisania»: 0, 1, 2, 3, 6, 8, 9 — одним рухом, 4, 5 і 7 — двома.
// Коробка цифри — 100×140 одиниць; у них рахує все писання (follow.ts, paint.ts), а піксель дошки знає лише WriteBoard.

export const DIGIT_BOX = { w: 100, h: 140 } as const;

export type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const DIGITS: readonly Digit[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export type Pt = readonly [x: number, y: number];
export type Line = readonly Pt[];

/** Місце на лінії й напрям руху в ньому. */
export interface Step {
  x: number;
  y: number;
  /** Кут руху, радіани. */
  a: number;
}

/** Відстань між сусідніми точками шляху, одиниць. */
export const STEP = 2;

const STROKES: Readonly<Record<Digit, readonly string[]>> = {
  0: ['M66 24 C54 14 38 18 28 36 C16 58 16 88 28 108 C38 126 60 126 72 108 C84 88 84 56 74 36 C70 29 68 26 66 24'],
  1: ['M26 54 L62 16 L62 124'],
  2: ['M22 42 C22 25 35 16 51 16 C68 16 80 27 80 43 C80 62 60 78 20 124 L82 124'],
  3: ['M24 28 C32 19 42 16 51 16 C67 16 78 26 78 40 C78 56 64 66 48 66 C66 66 82 77 82 94 C82 112 68 124 50 124 C38 124 27 119 20 110'],
  4: ['M32 16 L22 84 L84 84', 'M66 22 L66 124'],
  5: ['M32 16 L27 62 C36 56 44 54 52 54 C70 54 82 67 82 86 C82 108 68 124 49 124 C37 124 27 119 20 111', 'M32 16 L78 16'],
  6: ['M70 18 C42 26 20 52 20 86 C20 109 33 124 51 124 C69 124 82 110 82 92 C82 74 69 62 52 62 C37 62 24 71 21 84'],
  7: ['M20 16 L80 16 L42 124', 'M45 70 L77 70'],
  8: ['M72 28 C64 16 40 12 30 26 C18 44 34 58 50 66 C68 75 82 82 80 98 C78 116 64 124 50 124 C34 124 20 114 20 97 C20 80 36 74 50 66 C68 56 80 44 72 28'],
  9: ['M80 48 C80 30 68 16 50 16 C32 16 20 30 20 48 C20 66 32 78 50 78 C66 78 80 67 80 48 L80 124'],
};

export const isDigit = (n: unknown): n is Digit => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 9;

export const distance = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Крива Безьє й відрізки (лише абсолютні M, L, C) → ламана. */
function flatten(path: string): Pt[] {
  const tokens = path.match(/[MLC]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: Pt[] = [];
  let i = 0;
  let command = '';
  let x = 0;
  let y = 0;
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[MLC]/.test(tokens[i]!)) command = tokens[i++]!;
    if (command !== 'C') {
      x = next();
      y = next();
      out.push([x, y]);
      continue;
    }
    const [x1, y1, x2, y2, x3, y3] = [next(), next(), next(), next(), next(), next()];
    for (let k = 1; k <= 30; k++) {
      const u = k / 30;
      const w = 1 - u;
      const at = (p0: number, p1: number, p2: number, p3: number) => w ** 3 * p0 + 3 * w * w * u * p1 + 3 * w * u * u * p2 + u ** 3 * p3;
      out.push([at(x, x1, x2, x3), at(y, y1, y2, y3)]);
    }
    x = x3;
    y = y3;
  }
  return out;
}

/** Рівні кроки вздовж ламаної. Напрям беремо з відрізка ≈ 6 одиниць, щоб він не смикався на дрібних нерівностях руки. */
export function walk(line: Line, gap: number): Step[] {
  const out: Step[] = [];
  let need = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const length = Math.hypot(bx - ax, by - ay);
    while (length > 0 && need <= length) {
      out.push({ x: ax + ((bx - ax) * need) / length, y: ay + ((by - ay) * need) / length, a: Math.atan2(by - ay, bx - ax) });
      need += gap;
    }
    need -= length;
  }
  const first = line[0];
  if (out.length === 0 && first) out.push({ x: first[0], y: first[1], a: 0 });
  const reach = Math.max(1, Math.round(3 / gap));
  return out.map((step, i) => {
    const back = out[Math.max(0, i - reach)]!;
    const ahead = out[Math.min(out.length - 1, i + reach)]!;
    return back === ahead ? step : { x: step.x, y: step.y, a: Math.atan2(ahead.y - back.y, ahead.x - back.x) };
  });
}

/** Шлях кожної лінії цифри: точки через STEP одиниць, від початку руху до кінця. */
export const PATHS: Readonly<Record<Digit, readonly Line[]>> = Object.fromEntries(
  DIGITS.map((digit) => [digit, STROKES[digit].map((path): Line => walk(flatten(path), STEP).map(({ x, y }) => [x, y]))]),
) as unknown as Record<Digit, readonly Line[]>;

/** Довжина лінії, одиниць. */
export const lengthOf = (line: Line): number => line.reduce((sum, p, i) => (i === 0 ? 0 : sum + distance(line[i - 1]!, p)), 0);

const MAX_LINES = 8;
const MAX_POINTS = 90;

/** Написане для збереження: точки через 4 одиниці, цілі числа [x, y, x, y…] — близько 300 байтів на цифру. */
export function pack(lines: readonly Line[]): number[][] {
  return lines
    .filter((line) => line.length > 0)
    .slice(0, MAX_LINES)
    .map((line) => {
      const steps = walk(line, 4).slice(0, MAX_POINTS);
      const last = line[line.length - 1]!;
      return [...steps.flatMap(({ x, y }) => [Math.round(x), Math.round(y)]), Math.round(last[0]), Math.round(last[1])];
    });
}

export function unpack(packed: readonly (readonly number[])[]): Line[] {
  return packed.map((flat) => Array.from({ length: Math.floor(flat.length / 2) }, (_, i): Pt => [flat[2 * i]!, flat[2 * i + 1]!]));
}
