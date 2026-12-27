// Розкладка сцени «Nakarm zwierzaka» (BRIEF §7 гра 5): тваринка з бульбашкою, що показує число, і запас їжі, з якого дитина кладе на тарілку.
// Широка область (≥ 1,35 : 1) — тваринка зліва, запас праворуч; висока — тваринка згори ліворуч, запас під нею; низька (телефон у браузері) — бульбашка над
// тваринкою стовпчиком ліворуч, запас праворуч на всю висоту. Тарілка стоїть у лотку (портал), не тут.
// Чиста геометрія: жоден елемент не перекриває інший, не виходить за область і не чіпає ділянки Kubika.
import type { Rect } from '../engine/layoutObjects';
import { itemSize, layoutObjects } from '../engine/layoutObjects';
import type { Rng } from '../engine/rng';

/** Бульбашка тваринки з числом. */
export interface WantPlace {
  bubble: Rect;
  /** Стоїть праворуч від тваринки (хвостик ліворуч), а не над нею (хвостик униз). */
  beside: boolean;
}

export interface FeedLayout extends WantPlace {
  animal: Rect;
  /** Лівий верхній кут кожного предмета запасу (за порядком id). */
  supply: { x: number; y: number }[];
  /** Сторона предмета запасу. */
  size: number;
}

export const BUBBLE_W = 150;
export const BUBBLE_H = 104;
const MARGIN = 12;
/** Між тваринкою й бульбашкою поряд — місце на хвостик. */
const TAIL = 18;
/** Низька сцена: нижче цієї висоти два ряди (тваринка, під нею запас) стають тісними. */
const LOW_H = 230;
const LOW_COL = 116;

const intersects = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Скільки предметів у запасі: на 3 більше, ніж треба дати, але не більше 12 (і не менше 4) — щоб правильна відповідь не була «усе». */
export function supplyCount(n: number): number {
  return Math.max(4, Math.min(12, n + 3));
}

/** Тваринка, її бульбашка й область запасу (усе, що лишилося). */
function feedFrame(area: { w: number; h: number }, reserved: readonly Rect[]): WantPlace & { animal: Rect; region: Rect } {
  const wide = area.w / area.h >= 1.35 && area.w >= 700; // вузька область (телефон в альбомі) — тваринка згори, запас знизу
  const topStrip = reserved.filter((r) => r.y === 0).reduce((m, r) => Math.max(m, r.h), 0); // ряд кісточок угорі сцени (телефон)

  if (wide) {
    const colW = Math.min(Math.round(area.w * 0.36), 360);
    const ah = Math.round(Math.min(area.h * 0.58, 220));
    const aw = Math.round((ah * 120) / 136);
    const kubik = reserved.find((r) => r.y > 0 && r.x === 0);
    const bottomLimit = kubik ? kubik.y - 8 : area.h - MARGIN;
    const ay = Math.max(topStrip + MARGIN + BUBBLE_H * 0.35, Math.min(bottomLimit - ah, Math.round((area.h - ah) / 2)));
    const animal = { x: Math.max(MARGIN, Math.round((colW - aw) / 2 - 20)), y: Math.round(ay), w: aw, h: ah };
    const bubble = { x: animal.x + Math.round(aw * 0.78), y: Math.max(topStrip + MARGIN, animal.y - Math.round(BUBBLE_H * 0.45)), w: BUBBLE_W, h: BUBBLE_H };
    return { animal, bubble, beside: false, region: { x: colW + MARGIN, y: topStrip + MARGIN, w: area.w - colW - 2 * MARGIN, h: area.h - topStrip - 2 * MARGIN } };
  }
  const free = area.h - topStrip;
  if (free < LOW_H && area.w >= 300) {
    const edge = 8;
    const bubble = { x: edge, y: topStrip + 6, w: LOW_COL, h: Math.round(Math.min(Math.max(free * 0.42, 76), 100)) };
    const ah = Math.min(130, area.h - 6 - (bubble.y + bubble.h + 10));
    const aw = Math.round((ah * 120) / 136);
    const animal = { x: edge + Math.round((LOW_COL - aw) / 2), y: area.h - 6 - ah, w: aw, h: ah };
    const left = edge + LOW_COL + 10;
    return { animal, bubble, beside: false, region: { x: left, y: topStrip + edge, w: area.w - left - edge, h: free - 2 * edge } };
  }
  // низька й вузька (телефон боком у браузері): тваринка менша, щоб їжа стояла трьома рядами, а не дрібними двома
  const bandH = Math.round(Math.min(area.h * (free < LOW_H + 10 ? 0.3 : 0.42), 180));
  const ah = bandH - 12;
  const aw = Math.round((ah * 120) / 136);
  const animal = { x: MARGIN, y: topStrip + 8, w: aw, h: ah };
  const bw = Math.min(BUBBLE_W, area.w - aw - TAIL - 2 * MARGIN);
  const bubble = { x: animal.x + aw + TAIL, y: topStrip + 14, w: bw, h: Math.min(BUBBLE_H, ah) };
  return { animal, bubble, beside: true, region: { x: MARGIN, y: topStrip + bandH + 8, w: area.w - 2 * MARGIN, h: area.h - topStrip - bandH - 8 - MARGIN } };
}

export function feedLayout(area: { w: number; h: number }, count: number, reserved: readonly Rect[], rng: Rng): FeedLayout {
  const { region, ...animalAndBubble } = feedFrame(area, reserved);
  const size = itemSize({ w: region.w, h: region.h });
  const { bubble } = animalAndBubble;
  // бульбашка широкої сцени може заходити на ділянку запасу: їжу під неї не кладемо
  const local = [...reserved, { x: bubble.x - 6, y: bubble.y - 6, w: bubble.w + 12, h: bubble.h + 12 }]
    .map((r) => ({ x: r.x - region.x, y: r.y - region.y, w: r.w, h: r.h }))
    .filter((r) => intersects(r, { x: 0, y: 0, w: region.w, h: region.h }));
  const placed = layoutObjects({ arrangement: 'scatter', count, area: { w: region.w, h: region.h }, size, rng, reserved: local, margin: 4 });
  return {
    ...animalAndBubble,
    supply: placed.items.map((p) => ({ x: Math.round(p.x + region.x), y: Math.round(p.y + region.y) })),
    size: placed.size,
  };
}

/** Режим boxes (W5): замість розсипаного запасу — два великі «джерела»: стос коробок по 10 і купка їжі поштучно (дотик = +10 чи +1).
 *  Так цілі дотику лишаються великими (BRIEF §12: від 64 px, на телефоні від 80) навіть у сцені 342 × 342, де 6 коробок і 12 предметів не вмістилися б. */
export interface BoxSourcesLayout extends WantPlace {
  animal: Rect;
  tens: Rect;
  ones: Rect;
}

export const SOURCE_MAX = 132;
const SOURCE_GAP = 24;

export function boxSourcesLayout(area: { w: number; h: number }, reserved: readonly Rect[]): BoxSourcesLayout {
  const { region, ...animalAndBubble } = feedFrame(area, reserved);
  const size = Math.max(0, Math.min(SOURCE_MAX, region.h - 8, Math.floor((region.w - SOURCE_GAP) / 2)));
  let x = region.x + Math.round((region.w - 2 * size - SOURCE_GAP) / 2);
  let y = region.y + Math.round((region.h - size) / 2);
  // ділянка Kubika (широкий вигляд з вузькою сценою): джерела піднімаються над нею, а як не вміщаються — відсуваються праворуч
  for (const r of reserved) {
    const pair = { x, y, w: 2 * size + SOURCE_GAP, h: size };
    if (!intersects(pair, r)) continue;
    if (r.y - size - 8 >= region.y) y = r.y - size - 8;
    else x = Math.min(region.x + region.w - pair.w, r.x + r.w + 8);
  }
  return { ...animalAndBubble, tens: { x, y, w: size, h: size }, ones: { x: x + size + SOURCE_GAP, y, w: size, h: size } };
}
