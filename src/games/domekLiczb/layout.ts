// Розкладка «Domek liczb» (design-px): будиночок і двір — предмети цілого чи рамка-десятка. За дизайном двір під будиночком; на низькій дошці телефона
// разом вони стискалися б до 130 px, тож там двір стає праворуч і обоє займають усю дошку. Чиста геометрія.
import { HOUSE_H, HOUSE_W } from '../../components/math/houseSize';
import type { Rect } from '../engine/layoutObjects';
import { freeArea, placeContent, type Placed } from '../engine/placeContent';

/** Двір під будиночком. Разом із будиночком — композиція 440 × 432. */
export const YARD_GAP = 12;
export const YARD_H = 120;
export const DESIGN = { w: HOUSE_W, h: HOUSE_H + YARD_GAP + YARD_H } as const;
export const OBJECT_MAX = 56;
/** Від такого масштабу дизайн читається як задумано. */
const DESIGN_OK = 0.5;
/** Двір праворуч: проміжок і межі ширини. */
const SIDE_GAP = 20;
const SIDE_MIN = 200;
const SIDE_MAX = 330;

export interface HouseLayout {
  design: { w: number; h: number };
  yard: Rect;
  place: Placed;
}

export function houseLayout(area: { w: number; h: number }, reserved: readonly Rect[]): HouseLayout {
  const usual: HouseLayout = { design: DESIGN, yard: { x: 0, y: HOUSE_H + YARD_GAP, w: HOUSE_W, h: YARD_H }, place: placeContent(area, reserved, DESIGN) };
  if (usual.place.scale >= DESIGN_OK) return usual;
  const free = freeArea(area, reserved);
  // скільки ширини лишається двору, коли будиночок заввишки з дошку
  const rest = Math.floor((free.w * HOUSE_H) / Math.max(1, free.h)) - HOUSE_W - SIDE_GAP;
  const yard: Rect = { x: HOUSE_W + SIDE_GAP, y: 0, w: Math.min(SIDE_MAX, Math.max(SIDE_MIN, rest)), h: HOUSE_H };
  const design = { w: yard.x + yard.w, h: HOUSE_H };
  const place = placeContent(area, reserved, design);
  return place.scale > usual.place.scale ? { design, yard, place } : usual;
}

/** Сторона комірки рамки: одна рамка (до 10) чи дві (до 20) одна під одною мають влізти у двір. */
export function frameCell(whole: number, yard: { w: number; h: number } = { w: HOUSE_W, h: YARD_H }): number {
  const frames = whole > 10 ? 2 : 1;
  const rowsH = (yard.h - (frames - 1) * 8) / frames - 8;
  return Math.max(8, Math.min(52, Math.floor((yard.w - 6) / 5), Math.floor(rowsH / 2)));
}
