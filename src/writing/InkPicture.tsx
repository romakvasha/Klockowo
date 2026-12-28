import { useEffect, useRef } from 'react';
import type { Ink } from './ink';
import { drawInk } from './paint';
import type { Line } from './strokes';

/** Сторона картинки, px: чітко й на екрані з потрійною щільністю; широка — для кількох цифр поруч. */
const SIDE = 240;
const WIDE = 390 / 240;
/** Поле навколо ліній, одиниць: «фарба» ширша за саму лінію. */
const EDGE = 10;

/** Намальоване — маленькою картинкою: зразок «фарби» на кнопці чи написане дитиною на дощечці. Вписується за розміром;
 *  `smallest` — менше за стільки одиниць не розтягуємо, щоб хвилька-зразок не стала на всю картинку; `side` — більша картинка для альбому. */
export function InkPicture({ ink, lines, smallest = 60, wide = false, side = SIDE, className }: { ink: Ink; lines: readonly Line[]; smallest?: number; wide?: boolean; side?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    const points = lines.flat();
    if (!el || !g || points.length === 0) return;
    el.width = wide ? side * WIDE : side;
    el.height = side;
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = Math.min(el.width / Math.max(smallest, right - left + 2 * EDGE), side / Math.max(smallest, bottom - top + 2 * EDGE));
    g.setTransform(scale, 0, 0, scale, el.width / 2 - ((left + right) / 2) * scale, side / 2 - ((top + bottom) / 2) * scale);
    for (const line of lines) drawInk(g, ink, line);
  }, [ink, lines, smallest, wide, side]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
