// Розкладка «Historyjki» (design-px): три кадри в ряд або стовпчиком. Велика дошка — за дизайном (альбом — ряд, портрет — стовпчик); на телефоні кадри
// стискалися до 40–60 px, тож там береться те розташування, де предмети більші, а кадри займають усю дошку. Чиста геометрія.
import { fitGrid } from '../../components/math/fitGrid';
import { layoutDigits, DIGIT_H } from '../../components/ui/digitLayout';
import type { Rect } from '../engine/layoutObjects';
import { freeArea, placeContent, type Placed } from '../engine/placeContent';
import type { SceneKind } from '../engine/types';

/** Поле всередині кадру й найбільша сторона предмета. */
export const PANEL_PAD = 12;
export const OBJECT_MAX = 56;
export const STORY_MAX_SCALE = 1.4;
/** Від такого масштабу дизайн читається як задумано. */
const DESIGN_OK = 0.7;

export interface StoryLayout {
  /** Кадри стовпчиком (стрілки вниз). */
  column: boolean;
  panel: { w: number; h: number };
  gap: number;
  design: { w: number; h: number };
}

const row = (h: number): StoryLayout => ({ column: false, panel: { w: 200, h }, gap: 32, design: { w: 3 * 200 + 2 * 32, h } });
const column = (w: number): StoryLayout => ({ column: true, panel: { w, h: 124 }, gap: 34, design: { w, h: 3 * 124 + 2 * 34 } });

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Сторона предмета на екрані, коли в кадрі їх десять. */
export const storyObjectSize = ({ panel }: StoryLayout, scale: number, count = 10): number =>
  fitGrid(count, panel.w - 2 * PANEL_PAD, panel.h - 2 * PANEL_PAD, 6, OBJECT_MAX).size * scale;

/** Кадри для області сцени й де вони стоять. */
export function storyLayout(kind: SceneKind, area: { w: number; h: number }, reserved: readonly Rect[]): { layout: StoryLayout; place: Placed } {
  const placed = (layout: StoryLayout) => ({ layout, place: placeContent(area, reserved, layout.design, { maxScale: STORY_MAX_SCALE }) });
  const usual = placed(kind === 'portrait' ? column(300) : row(200));
  if (usual.place.scale >= DESIGN_OK) return usual;
  const free = freeArea(area, reserved);
  // ряд: ширину задає дошка, тож кадри можуть бути вищі; стовпчик — навпаки, ширші
  const rowScale = Math.min(free.w / 664, free.h / 200);
  const columnScale = Math.min(free.w / 300, free.h / 440);
  const options = [placed(row(clamp(Math.floor(free.h / rowScale), 200, 290))), placed(column(clamp(Math.floor(free.w / columnScale), 300, 440)))];
  return options.reduce((best, o) => (storyObjectSize(o.layout, o.place.scale) > storyObjectSize(best.layout, best.place.scale) ? o : best));
}

/** Висота цифр прикладу «82 + 10 = 92» у третьому кадрі: щоб увесь приклад лишався на картці. */
export function equationDigit(panelW: number, numbers: readonly number[]): number {
  const digits = numbers.reduce((sum, n) => sum + layoutDigits(n).width / DIGIT_H, 0);
  const signs = 2 * 0.6 * EQUATION_SIGN;
  return Math.floor(Math.min(38, (panelW - 2 * PANEL_PAD - 4 * EQUATION_GAP) / (digits + signs)));
}
/** Знаки «+» і «=» відносно висоти цифр; проміжок між частинами прикладу, px. */
export const EQUATION_SIGN = 0.84;
export const EQUATION_GAP = 6;
