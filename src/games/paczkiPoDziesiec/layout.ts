// Геометрія сцени «Paczki po dziesięć» (loose, packed) у px сцени. Чисті функції.
//  • композиція з дизайну (660×330): розсипані предмети ліворуч, «Zapakuj» посередині, коробки 3×3 чи мат розрядів праворуч;
//  • на малій дошці (телефон) вона дає предмети по 14 px, тож там — стовпцем: предмети зверху на всю ширину, під ними «Zapakuj» і коробки,
//    а коли все спаковано — великі коробки й залишок. Мат розрядів тоді займає всю дошку.
import { fitGrid, gridCell } from '../../components/math/fitGrid';
import { placeValueMatSize } from '../../components/math/PlaceValueMat';
import type { Point, Rect } from '../engine/layoutObjects';
import { placeContent } from '../engine/placeContent';

/** Композиція з дизайну: розсипані предмети — ліворуч, коробки по 10 (3×3) чи мат розрядів — праворуч; кнопка «Zapakuj» — між ними (80 px, не масштабується). */
export const PACK_DESIGN = { w: 660, h: 330 } as const;
export const LOOSE_ZONE = { w: 290, h: 300 } as const;
export const RIGHT_X = 330;
export const BOX = 100;
export const BOX_GAP = 10;
export const PACK_BUTTON = 80;
/** Центр «Zapakuj» — на 20 design-px лівіше від правої зони. */
export const PACK_BUTTON_X = RIGHT_X - 20;
/** Клітинка мату розрядів, design-px. */
export const CELL = 17;
export const MAX_SCALE = 1.4;
/** Найбільший розсипаний предмет, px (у композиції з дизайну — design-px). */
const MAX_ITEM = 52;

/** Ширина зони розсипаних предметів при масштабі сцени: кнопка не масштабується, тож на малому екрані предмети відступають від її лівого краю (+8 px). */
export const looseWidth = (scale: number): number => Math.min(LOOSE_ZONE.w, Math.floor(PACK_BUTTON_X - (PACK_BUTTON / 2 + 8) / scale));

/** Позиція i-ї коробки в сітці 3×3 правої зони (design-px). */
export const boxPosition = (i: number): Point => ({ x: RIGHT_X + (i % 3) * (BOX + BOX_GAP), y: Math.floor(i / 3) * (BOX + BOX_GAP) });

export interface PackLayoutInput {
  area: { w: number; h: number };
  reserved: readonly Rect[];
  /** Режим loose: дитина пакує сама — для «Zapakuj» завжди лишається місце, доки є що пакувати. */
  packing: boolean;
  /** Скільки зараз коробок і розсипаних предметів; `tens` — скільки коробок буде врешті. */
  boxes: number;
  loose: number;
  tens: number;
}

export interface PackLayout {
  items: Rect[];
  boxes: Rect[];
  /** Центр «Zapakuj». */
  button: Point;
  mat: Point & { scale: number };
  /** Стовпчикова композиція: мат займає всю дошку, предмети й коробки під ним не показуємо. */
  stacked: boolean;
}

const cells = (count: number, zone: Rect, gap: number, max: number): Rect[] => {
  const fit = fitGrid(count, zone.w, zone.h, gap, max);
  return Array.from({ length: count }, (_, i) => {
    const c = gridCell(fit, i, count, zone.w, zone.h);
    return { x: zone.x + c.x, y: zone.y + c.y, w: fit.size, h: fit.size };
  });
};

function classic({ area, reserved, boxes, loose }: PackLayoutInput): PackLayout {
  const { x, y, scale } = placeContent(area, reserved, PACK_DESIGN, { maxScale: MAX_SCALE });
  const mat = placeValueMatSize(CELL);
  return {
    items: cells(loose, { x, y, w: looseWidth(scale) * scale, h: LOOSE_ZONE.h * scale }, 8 * scale, Math.floor(MAX_ITEM * scale)),
    boxes: Array.from({ length: boxes }, (_, i) => {
      const p = boxPosition(i);
      return { x: x + p.x * scale, y: y + p.y * scale, w: BOX * scale, h: BOX * scale };
    }),
    button: { x: Math.round(x + PACK_BUTTON_X * scale), y: Math.round(y + (PACK_DESIGN.h / 2) * scale) },
    mat: { x: x + (RIGHT_X + (PACK_DESIGN.w - RIGHT_X - mat.w) / 2) * scale, y: y + ((PACK_DESIGN.h - mat.h) / 2) * scale, scale },
    stacked: false,
  };
}

const PAD = 10;
/** Смуга під «Zapakuj»: кнопка 80 px і пупирець над нею. */
const BAND = PACK_BUTTON + 12;
/** Нижча вільна зона — «Zapakuj» і коробки не під предметами, а праворуч від них. */
const LOW = 180;

/** Вільна частина дошки: без смуги кісточок угорі (телефон в альбомі) і полів. */
function freeZone({ area, reserved }: Pick<PackLayoutInput, 'area' | 'reserved'>): Rect {
  const top = Math.max(0, ...reserved.filter((r) => r.y === 0 && r.w >= area.w).map((r) => r.h));
  return { x: PAD, y: top + PAD, w: area.w - 2 * PAD, h: area.h - top - 2 * PAD };
}

function stackedLayout(input: PackLayoutInput): PackLayout {
  const { packing, boxes, loose, tens } = input;
  const zone = freeZone(input);
  const mat = placeValueMatSize(CELL);
  const matScale = Math.min(1, zone.w / mat.w, zone.h / mat.h);
  const low = zone.h < LOW; // iPhone SE у браузері: смуга під кнопку з'їла б усю дошку, тож усе в рядок — предмети, «Zapakuj», коробки
  const boxesW = Math.round(zone.w * 0.3);
  const shared = {
    button: low
      ? { x: zone.x + zone.w - boxesW - PAD - PACK_BUTTON / 2, y: zone.y + zone.h / 2 }
      : { x: zone.x + PACK_BUTTON / 2, y: zone.y + zone.h - PACK_BUTTON / 2 },
    mat: { x: zone.x + (zone.w - mat.w * matScale) / 2, y: zone.y + (zone.h - mat.h * matScale) / 2, scale: matScale },
    stacked: true,
  };
  if (packing && loose >= 10) {
    const left = PACK_BUTTON + PAD;
    const pile: Rect = low ? { ...zone, w: zone.w - boxesW - PAD - left } : { ...zone, h: zone.h - BAND - PAD };
    const band: Rect = low
      ? { ...zone, x: zone.x + zone.w - boxesW, w: boxesW }
      : { x: zone.x + left, y: zone.y + zone.h - BAND, w: zone.w - left, h: BAND };
    // місце — одразу під усі коробки, щоб уже складені не зсувались
    return { ...shared, items: cells(loose, pile, 4, MAX_ITEM), boxes: cells(tens, band, 6, BOX).slice(0, boxes) };
  }
  const singles = loose === 0 ? 0 : boxes === 0 ? zone.h : Math.round(Math.min(110, Math.max(48, zone.h * 0.36)));
  const rest = zone.h - singles - (singles > 0 ? PAD : 0);
  return {
    ...shared,
    items: cells(loose, { ...zone, h: singles }, 8, MAX_ITEM),
    boxes: cells(boxes, { ...zone, y: zone.y + zone.h - rest, h: rest }, 8, BOX),
  };
}

/** Композиція за розміром дошки: з дизайну, доки її масштаб ≥ 0,75 (менше — «Zapakuj», яка не масштабується, закривала б коробки).
 *  Вибір не залежить від того, скільки вже спаковано. */
export function packLayout(input: PackLayoutInput): PackLayout {
  const { scale } = placeContent(input.area, input.reserved, PACK_DESIGN, { maxScale: MAX_SCALE });
  return scale < 0.75 ? stackedLayout(input) : classic(input);
}
