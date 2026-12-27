// Розкладка «Ile razem?» у px сцени. Велика дошка — композиція з дизайну: рівняння, під ним два кошики 230 × 230 з проміжком під «Wsyp!».
// На телефоні той проміжок вужчий за кнопку, і вона закривала предмети, які треба лічити, тож там кошики беруть усю ширину дошки, а кнопка стоїть
// між ними або рядом нижче — там, де предмети виходять більші. Чиста геометрія.
import { BASKET_OBJECT_MAX, basketInterior } from '../../components/math/basketSize';
import { fitGrid } from '../../components/math/fitGrid';
import type { Rect } from '../engine/layoutObjects';
import { placeContent } from '../engine/placeContent';

/** Дизайн (px): уся композиція, висота рівняння, верх кошиків, сторона кошика, ширина спільного кошика, висота цифр. */
const DESIGN = { w: 600, h: 344, equation: 84, basketsY: 104, basket: 230, merged: 320, digit: 64 } as const;
/** «Wsyp!» (BRIEF §12): 80 px, на низькій дошці — 64; разом із композицією не масштабується. */
export const POUR_SIZE = 80;
export const POUR_SIZE_LOW = 64;
const LOW_H = 230;
const EDGE = 10;
const GAP = 8;
/** Тінь під кошиком. */
const SHADOW = 4;
/** Ширина рівняння «10 + 10 = 20» у висотах цифри. */
const EQUATION_RATIO = 6.6;

export interface SumLayout {
  equation: Rect;
  /** Висота цифр рівняння. */
  digit: number;
  first: Rect;
  second: Rect;
  /** Спільний кошик після «Wsyp!»: кнопки вже немає, тож він займає і її місце. */
  merged: Rect;
  button: Rect;
}

/** У скільки разів зменшено кошик: обідок, рамка й поля лишаються пропорційними. */
export const basketScale = (r: { w: number; h: number }): number => Math.min(1, r.w / DESIGN.basket, r.h / DESIGN.basket);

/** Сторона предмета (px сцени), коли в кошику `count` предметів. */
export function basketObjectSize(r: { w: number; h: number }, count: number): number {
  const k = basketScale(r);
  const inner = basketInterior(r.w / k, r.h / k);
  return fitGrid(count, inner.w, inner.h, 6, BASKET_OBJECT_MAX).size * k;
}

function designLayout(place: { x: number; y: number; scale: number }): SumLayout {
  const s = place.scale;
  const rect = (x: number, y: number, w: number, h: number): Rect => ({ x: place.x + x * s, y: place.y + y * s, w: w * s, h: h * s });
  const { basket, basketsY } = DESIGN;
  return {
    equation: rect(0, 0, DESIGN.w, DESIGN.equation),
    digit: DESIGN.digit * s,
    first: rect(0, basketsY, basket, basket),
    second: rect(DESIGN.w - basket, basketsY, basket, basket),
    merged: rect((DESIGN.w - DESIGN.merged) / 2, basketsY, DESIGN.merged, basket),
    button: {
      x: place.x + (DESIGN.w / 2) * s - POUR_SIZE / 2, y: place.y + (basketsY + basket / 2) * s - POUR_SIZE / 2, w: POUR_SIZE, h: POUR_SIZE,
    },
  };
}

/** Кошик у ділянці w × h: не надто високий і не надто широкий. */
const tidy = (w: number, h: number): { w: number; h: number } => {
  const height = Math.min(h, w * 1.3);
  return { w: Math.floor(Math.min(w, height * 1.6)), h: Math.floor(height) };
};

function phoneLayout(area: { w: number; h: number }, top: number, count: number): SumLayout {
  const region: Rect = { x: EDGE, y: top + 6, w: area.w - 2 * EDGE, h: area.h - top - 6 - EDGE };
  const digit = Math.floor(Math.min(48, region.h * 0.2, region.w / EQUATION_RATIO));
  const equationH = digit + 6;
  const room = region.h - equationH - GAP - SHADOW;
  const pour = region.h < LOW_H ? POUR_SIZE_LOW : POUR_SIZE;

  const between = tidy((region.w - pour - 2 * GAP) / 2, room);
  const below = tidy((region.w - 2 * GAP) / 2, room - pour - GAP);
  const inRow = basketObjectSize(between, count) >= basketObjectSize(below, count);
  const basket = inRow ? between : below;
  const gap = inRow ? pour + 2 * GAP : 2 * GAP;
  const groupH = equationH + GAP + (inRow ? Math.max(basket.h, pour) : basket.h + SHADOW + GAP + pour);
  const y0 = region.y + Math.max(0, (region.h - SHADOW - groupH) / 2);
  const basketsY = y0 + equationH + GAP;
  const middle = area.w / 2;
  const mergedH = Math.min(region.y + region.h - SHADOW - basketsY, region.w / 1.2);
  const mergedW = Math.min(region.w, mergedH * 1.6);
  return {
    equation: { x: region.x, y: y0, w: region.w, h: equationH },
    digit,
    first: { x: middle - gap / 2 - basket.w, y: basketsY, ...basket },
    second: { x: middle + gap / 2, y: basketsY, ...basket },
    merged: { x: middle - mergedW / 2, y: basketsY, w: mergedW, h: mergedH },
    button: { x: middle - pour / 2, y: inRow ? basketsY + (basket.h - pour) / 2 : basketsY + basket.h + SHADOW + GAP, w: pour, h: pour },
  };
}

/** Де що стоїть, коли в більшому кошику `count` предметів. */
export function sumLayout(area: { w: number; h: number }, reserved: readonly Rect[], count: number): SumLayout {
  const place = placeContent(area, reserved, DESIGN);
  const gap = (DESIGN.w - 2 * DESIGN.basket) * place.scale;
  if (gap >= POUR_SIZE + 4) return designLayout(place);
  const top = reserved.filter((r) => r.y <= 0 && r.w >= area.w).reduce((m, r) => Math.max(m, r.y + r.h), 0);
  return phoneLayout(area, top, count);
}

/** Рівняння без кошиків (завдання лише з символами) — посередині дошки й більшими цифрами. */
export function loneEquation(area: { w: number; h: number }, reserved: readonly Rect[]): { equation: Rect; digit: number } {
  const top = reserved.filter((r) => r.y <= 0 && r.w >= area.w).reduce((m, r) => Math.max(m, r.y + r.h), 0);
  const digit = Math.floor(Math.min(DESIGN.digit, (area.w - 2 * EDGE) / EQUATION_RATIO, (area.h - top) * 0.4));
  const h = digit + 6;
  return { equation: { x: EDGE, y: top + (area.h - top - h) / 2, w: area.w - 2 * EDGE, h }, digit };
}
