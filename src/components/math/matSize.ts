// Розміри мату «dziesiątki | jedności» і ліній блоків: чиста геометрія для PlaceValueMat і розкладок сцен.
// Повний мат — із написами розрядів; mini — для телефона, де написи не вміщаються: замість них смужка кольору розряду, поля й проміжки вужчі.

export interface MatMetrics {
  /** Проміжок між стовпчиками й кубиками. */
  gap: number;
  /** Поля колонки ліворуч і праворуч. */
  pad: number;
  /** Товщина рамки й лінії між розрядами. */
  line: number;
  /** Кегль напису розряду; 0 — напису нема. */
  label: number;
  /** Висота цифр розрядів. */
  digit: number;
}

export interface MatLook {
  cell: number;
  digits: boolean;
  mini: boolean;
}

const COLS = 3;
const MINI_HEAD = 8;
const DIGIT_GAP = 4;
/** Найширший напис розряду — «одиниці»: 3,92 кегля (Fredoka 700). */
const LABEL_EM = 3.95;

export function matMetrics(cell: number, mini = false): MatMetrics {
  if (mini) return { gap: Math.max(2, Math.round(cell * 0.3)), pad: Math.max(4, Math.round(cell * 0.55)), line: 2, label: 0, digit: 24 };
  return { gap: 6, pad: 12, line: 3, label: Math.min(18, Math.floor((COLS * cell + 31) / LABEL_EM)), digit: 40 };
}

/** Ширина колонок (з полями, без рамок): під дев'ять стовпчиків і сітку 3×3 кубиків — однакова для будь-якого числа, щоб ширина не підказувала. */
export function matColumns(cell: number, mini = false): { tens: number; ones: number } {
  const { gap, pad } = matMetrics(cell, mini);
  return { tens: 9 * cell + 8 * gap + 2 * pad, ones: COLS * cell + (COLS - 1) * gap + 2 * pad };
}

/** Розміри мату для розкладки сцени (design-px). */
export function placeValueMatSize(cell = 22, { mini = false, digits = true }: { mini?: boolean; digits?: boolean } = {}): { w: number; h: number } {
  const { pad, line, digit } = matMetrics(cell, mini);
  const { tens, ones } = matColumns(cell, mini);
  const w = tens + ones + 3 * line;
  if (!mini) return { w, h: 10 * cell + 44 + 24 + (digits ? 56 : 8) };
  return { w, h: 10 * cell + MINI_HEAD + 2 * pad + 2 * line + (digits ? digit + DIGIT_GAP : 0) };
}

const FULL_CELLS = [14, 12, 10] as const;
const MINI_MAX = 14;
/** З дрібнішими кубиками цифри під ними вже не варті місця: тоді краще більші кубики. */
const MINI_DIGITS_MIN = 7;
const MINI_MIN = 4;

/** Найбільший мат, що вміщується в ділянку: повний із цифрами; інакше малий із цифрами; інакше малий без них. `digits: false` — цифр не показувати взагалі. */
export function matFit(region: { w: number; h: number }, { digits: withDigits = true } = {}): MatLook {
  const fits = (look: MatLook) => {
    const size = placeValueMatSize(look.cell, look);
    return size.w <= region.w && size.h <= region.h;
  };
  for (const cell of FULL_CELLS) if (fits({ cell, digits: withDigits, mini: false })) return { cell, digits: withDigits, mini: false };
  for (let cell = MINI_MAX; withDigits && cell >= MINI_DIGITS_MIN; cell--) if (fits({ cell, digits: true, mini: true })) return { cell, digits: true, mini: true };
  for (let cell = MINI_MAX; cell > MINI_MIN; cell--) if (fits({ cell, digits: false, mini: true })) return { cell, digits: false, mini: true };
  return { cell: MINI_MIN, digits: false, mini: true };
}

/** Контур кубика й стовпчика: 3 px, а в дрібних блоків тонший — інакше рамка закриває колір розряду. */
export function blockLine(cell: number): number {
  return cell >= 18 ? 3 : Math.max(1, Math.round(cell * 0.3) / 2);
}
