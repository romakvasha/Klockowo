// Розкладка сцени «Kto ma więcej?» (BRIEF §7 гра 6): дві картки поруч (тваринка зверху, купка предметів знизу); коли предмети «стають парами»
// (підказка, правильна відповідь), вони шикуються вздовж проміжку між картками — пара навпроти пари, кожен предмет лишається в картці свого господаря,
// зайвим пари навпроти нема. Чиста геометрія без React: жоден предмет не виходить за картку й не чіпає ділянки Kubika (reserved) у купках.
import { matFit, type MatLook } from '../../components/math/matSize';
import { layoutObjects, type Point, type Rect } from '../engine/layoutObjects';
import type { Rng } from '../engine/rng';

/** Купки понад 20 предметів (W6, двоцифрові числа) показують стовпчиками й кубиками («3 десятки і 4 одиниці»), а не окремими предметами: так порівнюють спершу десятки. */
export const BLOCKS_ABOVE = 20;

export interface CompareLayout {
  /** Картки-кнопки ліворуч і праворуч. */
  cards: readonly [Rect, Rect];
  /** Тваринки на картках. */
  animals: readonly [Rect, Rect];
  /** Купкова частина картки (там стоять предмети чи, у режимі digits, цифра). */
  regions: readonly [Rect, Rect];
  /** Де саме лежить купка: центрована, не ширша за ≈ 1,7 висоти, щоб предмети не розбігалися по широкій картці. */
  pileAreas: readonly [Rect, Rect];
  /** Лівий верхній кут кожного предмета в купці (координати сцени). */
  piles: readonly [Point[], Point[]];
  /** Сторона предмета в кожній купці. */
  sizes: readonly [number, number];
  /** Положення тих самих предметів, коли вони стоять парами (координати сцени): i-й предмет одного — навпроти i-го предмета другого. */
  paired: readonly [Point[], Point[]];
  pairSize: number;
  /** Понад 20 предметів: який мат розрядів вміщується в купкову частину картки (однаковий на обох); інакше null. Купок і пар тоді нема. */
  mat: MatLook | null;
}

const MARGIN = 12;
const CARD_GAP = 24;
const PAD = 8;
const PAIR_GAP = 6;
/** Скільки предметів у лінії вздовж проміжку: п'ятірками легше порівнювати, тож інша кількість — лише коли предмети виходять помітно більшими. */
const PAIR_LINE = 5;
/** Картки одна під одною: на верхній правий кут картки стає значок «спробуй ще» (StateBadge), тож предмети туди не ставимо. */
const BADGE = 22;

const intersects = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Предмети парами: лінії вздовж проміжку між картками (`stacked`: картки одна під одною — лінії горизонтальні; поруч — вертикальні), перша лінія кожного —
 *  біля проміжку, далі назовні, дзеркально. Тож i-й предмет A стоїть навпроти i-го предмета B, а зайві — в кінці, у своїй картці й без пари. */
export function pairBlock(regions: readonly [Rect, Rect], counts: readonly [number, number], maxSize: number, stacked: boolean): { size: number; a: Point[]; b: Point[] } {
  const most = Math.max(...counts);
  if (most === 0) return { size: maxSize, a: [], b: [] };
  const [along, across] = stacked ? [regions[0].w - BADGE, regions[0].h] : [regions[0].h, regions[0].w];
  const sizeFor = (line: number): number => {
    const lines = Math.ceil(most / line);
    return Math.floor(Math.min(maxSize, (along - (line - 1) * PAIR_GAP) / line, (across - (lines - 1) * PAIR_GAP) / lines));
  };
  const usual = Math.min(PAIR_LINE, most);
  const best = Array.from({ length: most }, (_, i) => i + 1).reduce((a, b) => (sizeFor(b) > sizeFor(a) ? b : a), usual);
  const line = sizeFor(best) > sizeFor(usual) * 1.15 ? best : usual;
  const size = sizeFor(line);
  const step = size + PAIR_GAP;
  const from = ((stacked ? regions[0].x : regions[0].y) + (along - (line * step - PAIR_GAP)) / 2);
  const at = (i: number, side: 0 | 1): Point => {
    const inLine = Math.round(from + (i % line) * step);
    const depth = Math.floor(i / line) * step;
    const r = regions[side];
    const out = Math.round(side === 0 ? (stacked ? r.y + r.h : r.x + r.w) - size - depth : (stacked ? r.y : r.x) + depth);
    return stacked ? { x: inLine, y: out } : { x: out, y: inLine };
  };
  const place = (side: 0 | 1): Point[] => Array.from({ length: counts[side] }, (_, i) => at(i, side));
  return { size, a: place(0), b: place(1) };
}

interface CardFrame {
  cards: [Rect, Rect];
  animals: [Rect, Rect];
  regions: [Rect, Rect];
}

/** Поля карток: звичайні; тісні — для матів розрядів на телефоні, де кожен піксель іде кубикам. */
interface Spacing {
  margin: number;
  gap: number;
  pad: number;
  /** Тваринка: частка висоти картки (поруч), найменша й найбільша висота. */
  animal: { part: number; min: number; max: number };
}
const NORMAL: Spacing = { margin: MARGIN, gap: CARD_GAP, pad: PAD, animal: { part: 0.36, min: 0, max: 128 } };
const TIGHT: Spacing = { margin: 8, gap: 16, pad: 6, animal: { part: 0.25, min: 36, max: 110 } };

/** Дві картки: одна під одною (тваринка ліворуч, купка праворуч) або поруч (тваринка зверху, купка знизу). */
function cardFrame(area: { w: number; h: number }, topStrip: number, stacked: boolean, { margin, gap, pad, animal }: Spacing): CardFrame {
  const cardY = topStrip + margin;
  const totalH = Math.max(120, area.h - cardY - margin);
  if (stacked) {
    const cardH = Math.floor((totalH - gap / 2) / 2);
    const cardW = area.w - 2 * margin;
    const cards: [Rect, Rect] = [
      { x: margin, y: cardY, w: cardW, h: cardH },
      { x: margin, y: cardY + cardH + gap / 2, w: cardW, h: cardH },
    ];
    const animalH = Math.min(cardH - 2 * pad, 104);
    const animalW = Math.round((animalH * 120) / 136);
    const animals = cards.map((c): Rect => ({ x: c.x + pad, y: Math.round(c.y + (c.h - animalH) / 2), w: animalW, h: animalH })) as [Rect, Rect];
    const regions = cards.map((c, i): Rect => {
      const left = animals[i]!.x + animalW + pad;
      return { x: left, y: c.y + pad, w: c.x + c.w - pad - left, h: c.h - 2 * pad };
    }) as [Rect, Rect];
    return { cards, animals, regions };
  }
  const cardW = Math.floor((area.w - 2 * margin - gap) / 2);
  const cards: [Rect, Rect] = [
    { x: margin, y: cardY, w: cardW, h: totalH },
    { x: margin + cardW + gap, y: cardY, w: cardW, h: totalH },
  ];
  const animalH = Math.round(Math.min(Math.max(totalH * animal.part, animal.min), animal.max));
  const animalW = Math.round((animalH * 120) / 136);
  const animals = cards.map((c): Rect => ({ x: Math.round(c.x + (c.w - animalW) / 2), y: c.y + pad, w: animalW, h: animalH })) as [Rect, Rect];
  const regions = cards.map((c): Rect => {
    const top = c.y + pad + animalH + pad;
    return { x: c.x + pad, y: top, w: c.w - 2 * pad, h: Math.max(40, c.y + c.h - pad - top) };
  }) as [Rect, Rect];
  return { cards, animals, regions };
}

/** Картки для матів розрядів: звичайні, коли вміщується мат із написами; інакше тісні — поруч чи одна під одною, де кубики виходять більші. */
function matFrame(area: { w: number; h: number }, topStrip: number, stacked: boolean): CardFrame & { mat: MatLook } {
  const usual = cardFrame(area, topStrip, stacked, NORMAL);
  const full = matFit(usual.regions[0]);
  if (!full.mini) return { ...usual, mat: full };
  const options = [stacked, !stacked].map((s) => {
    const frame = cardFrame(area, topStrip, s, TIGHT);
    return { ...frame, mat: matFit(frame.regions[0]) };
  });
  const score = (m: MatLook) => m.cell + (m.digits ? 2 : 0);
  return options.reduce((best, o) => (score(o.mat) > score(best.mat) ? o : best));
}

/** Розкладка сцени. `sizeFactor` — підступ: множник розміру предметів кожної купки (більші предмети на меншій купці). */
export function compareLayout(
  area: { w: number; h: number },
  reserved: readonly Rect[],
  counts: readonly [number, number],
  sizeFactor: readonly [number, number],
  rng: Rng,
): CompareLayout {
  const isStrip = (r: Rect) => r.y === 0 && r.w >= area.w;
  const topStrip = reserved.filter(isStrip).reduce((m, r) => Math.max(m, r.h), 0);
  // вузька сцена (портрет телефона): картки одна під одною, тваринка ліворуч, купка праворуч; інакше — поруч, тваринка зверху
  const stacked = area.w < 520 && area.h > area.w * 0.7;
  if (Math.max(...counts) > BLOCKS_ABOVE) {
    const frame = matFrame(area, topStrip, stacked);
    return { ...frame, pileAreas: frame.regions, piles: [[], []], sizes: [0, 0], paired: [[], []], pairSize: 0 };
  }
  const { cards, animals, regions } = cardFrame(area, topStrip, stacked, NORMAL);

  const pileAreas = regions.map((r): Rect => {
    const w = Math.min(r.w, Math.max(220, Math.round(r.h * 1.7)));
    return { x: Math.round(r.x + (r.w - w) / 2), y: r.y, w, h: r.h };
  }) as [Rect, Rect];

  // предмет: бажана сторона від меншого розміру купкової області; купка більших предметів (підступ) визначає розмір, менші — від нього
  const base = Math.max(40, Math.min(76, Math.round(Math.min(pileAreas[0].w, pileAreas[0].h) / 3.6)));
  /** Купка заданого розміру; layoutObjects у тісному кутку біля Kubika може віддати предмети, що перекриваються, — тоді зменшуємо розмір, поки все не стане на місце. */
  const place = (side: 0 | 1, wanted: number) => {
    const region = pileAreas[side];
    const corner = { x: regions[side].x + regions[side].w - BADGE, y: regions[side].y, w: BADGE, h: BADGE };
    const local = [...reserved, ...(stacked ? [corner] : [])]
      .filter((r) => !isStrip(r))
      .map((r) => ({ x: r.x - region.x, y: r.y - region.y, w: r.w, h: r.h }))
      .filter((r) => intersects(r, { x: 0, y: 0, w: region.w, h: region.h }));
    let size = wanted;
    for (let attempt = 0; ; attempt++) {
      const laid = layoutObjects({ arrangement: 'scatter', count: counts[side], area: { w: region.w, h: region.h }, size, rng: rng.fork(`pile${side}-${attempt}`), reserved: local, margin: 4, minSize: 24 });
      const boxes = laid.items.map((p): Rect => ({ x: p.x, y: p.y, w: laid.size, h: laid.size }));
      const clean = boxes.every((b, i) => local.every((z) => !intersects(b, z)) && boxes.every((o, j) => j <= i || !intersects(b, o)));
      if (clean || attempt >= 8) return { size: laid.size, items: laid.items.map((p): Point => ({ x: Math.round(p.x + region.x), y: Math.round(p.y + region.y) })) };
      size = Math.max(24, Math.floor(laid.size * 0.88));
    }
  };

  let sizes: [number, number];
  let items: [Point[], Point[]];
  if (sizeFactor[0] !== sizeFactor[1]) {
    const bigSide: 0 | 1 = sizeFactor[0] > sizeFactor[1] ? 0 : 1;
    const smallSide: 0 | 1 = bigSide === 0 ? 1 : 0;
    const big = place(bigSide, Math.round(base * Math.max(...sizeFactor)));
    const smallSize = Math.max(24, Math.round((big.size * Math.min(...sizeFactor)) / Math.max(...sizeFactor)));
    const small = place(smallSide, smallSize);
    items = bigSide === 0 ? [big.items, small.items] : [small.items, big.items];
    sizes = bigSide === 0 ? [big.size, small.size] : [small.size, big.size];
  } else {
    const l = place(0, base);
    const r = place(1, base);
    // обидві купки однакового розміру (менший із двох), інакше розмір сам був би підказкою
    const s = Math.min(l.size, r.size);
    items = [l.size === s ? l.items : place(0, s).items, r.size === s ? r.items : place(1, s).items];
    sizes = [s, s];
  }

  const pb = pairBlock(regions, counts, Math.max(...sizes), stacked);

  return { cards, animals, regions, pileAreas, piles: items, sizes, paired: [pb.a, pb.b], pairSize: pb.size, mat: null };
}
