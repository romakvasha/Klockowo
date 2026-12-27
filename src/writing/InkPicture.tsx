import { useEffect, useRef } from 'react';
import type { Ink } from './ink';
import { drawInk } from './paint';
import type { Line } from './strokes';

/** Сторона картинки, px: чітко й на екрані з потрійною щільністю. */
const SIDE = 240;
/** Поле навколо ліній, одиниць: «фарба» ширша за саму лінію. */
const EDGE = 10;

/** Намальоване — маленькою квадратною картинкою: зразок «фарби» на кнопці чи цифра дитини на дощечці. Вписується за розміром;
 *  `smallest` — менше за стільки одиниць не розтягуємо, щоб хвилька-зразок не стала на всю картинку. */
export function InkPicture({ ink, lines, smallest = 60, className }: { ink: Ink; lines: readonly Line[]; smallest?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    const points = lines.flat();
    if (!el || !g || points.length === 0) return;
    el.width = el.height = SIDE;
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = SIDE / Math.max(smallest, right - left + 2 * EDGE, bottom - top + 2 * EDGE);
    g.setTransform(scale, 0, 0, scale, SIDE / 2 - ((left + right) / 2) * scale, SIDE / 2 - ((top + bottom) / 2) * scale);
    for (const line of lines) drawInk(g, ink, line);
  }, [ink, lines, smallest]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
