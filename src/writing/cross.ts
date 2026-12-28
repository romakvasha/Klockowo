// Дві клітинки поруч: дитина починає лінію на самій межі, а пише в сусідній — така лінія туди й переходить уся.

/** Де палець на екрані. */
export type Spot = Pick<PointerEvent, 'clientX' | 'clientY'>;

/** Частки ширини клітинки: наскільки глибоко лінія ще «на самій межі» і наскільки далеко від неї палець уже пише поруч. */
const EDGE = 0.15;
const AWAY = 0.12;

/** Палець вийшов убік, а в самій клітинці встиг побувати лише біля краю. */
export function crossed(trail: readonly Spot[], { left, right }: Pick<DOMRect, 'left' | 'right'>): boolean {
  const last = trail[trail.length - 1];
  if (!last) return false;
  const width = right - left;
  const toRight = last.clientX > right;
  if ((toRight ? last.clientX - right : left - last.clientX) < width * AWAY) return false;
  return trail.every(({ clientX }) => (toRight ? right - clientX : clientX - left) < width * EDGE);
}
