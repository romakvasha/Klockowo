// Розміри кошика (`Basket`) у дизайнових px: обідок угорі, поля й відступи. Окремо від компонента — для розкладок і тестів.

export const BASKET_RIM = 28;
const PAD_X = 14;
const PAD_TOP = 8;
const PAD_BOTTOM = 14;
/** Найбільша сторона предмета в кошику. */
export const BASKET_OBJECT_MAX = 64;

/** Область для предметів усередині кошика заданого розміру. */
export function basketInterior(width: number, height: number): { x: number; y: number; w: number; h: number } {
  return { x: PAD_X, y: BASKET_RIM + PAD_TOP, w: width - 2 * PAD_X, h: height - BASKET_RIM - PAD_TOP - PAD_BOTTOM };
}
