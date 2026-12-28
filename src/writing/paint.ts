// Малювання на дошці: чотири «фарби», готова доріжка, крапки, сонечка-номери, стрілка й лапка. Усі розміри — в одиницях цифри (коробка 100×140):
// масштаб і зсув ставить Sheet (sheet.ts). Лише малює: що саме — вирішують follow.ts і sheet.ts.
import { BRICKS, type Ink, type InkLook } from './ink';
import { distance, walk, type Line, type Pt } from './strokes';

type G = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
/** Готова доріжка: край, заливка; товщина «фарби» на ній — на всю ширину. */
const ROAD_RIM = 32;
const ROAD_FORM = 26;
export const ROAD_INK = 1.45;
/** Сонечко з номером лінії: цеглинково-жовте, як підказки гри. */
const BADGE = { fill: '#FFCF1F', ink: '#4A3300' };
const PAW = '#E07A1F';

export function trail(g: G, line: Line, width: number, color: string, dash: number[] = []): void {
  const first = line[0];
  if (!first) return;
  g.beginPath();
  g.moveTo(first[0], first[1]);
  for (const [x, y] of line) g.lineTo(x, y);
  if (line.length === 1) g.lineTo(first[0] + 0.01, first[1]);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.setLineDash(dash);
  g.stroke();
  g.setLineDash([]);
}

export function disc(g: G, x: number, y: number, r: number, fill: string, edge?: string, width = 1.6): void {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = fill;
  g.fill();
  if (!edge) return;
  g.lineWidth = width;
  g.strokeStyle = edge;
  g.stroke();
}

/** Відбиток лапки (той самий малюнок, що ui/Paw), центр — у (x, y). */
const PADS = [[0, 7, 10, 8.5], [-12.5, -4, 4.2, 5.2], [-5, -11.5, 4.2, 5.4], [5, -11.5, 4.2, 5.4], [12.5, -4, 4.2, 5.2]] as const;
export function pawPrint(g: G, x: number, y: number, scale: number, turn: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(scale, scale);
  g.fillStyle = color;
  for (const [cx, cy, rx, ry] of PADS) {
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Стала «випадковість» крейди: крихти не миготять, коли малюнок оновлюється. */
const noise = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

function chalkCrumbs(g: G, line: Line, big: number): void {
  g.fillStyle = 'rgba(255, 255, 255, .85)';
  const crumbs = Math.round(4 * big * big);
  walk(line, 1.5).forEach((at, i) => {
    for (let j = 0; j < crumbs; j++) {
      const turn = noise(i * 9 + j) * TAU;
      const r = Math.sqrt(noise(i * 7 + j + 0.5)) * 5.4 * big;
      g.fillRect(at.x + r * Math.cos(turn), at.y + r * Math.sin(turn), 1.1, 1.1);
    }
  });
}

function brickRow(g: G, line: Line, big: number): void {
  const side = 13.2 * big;
  walk(line, 12.4 * big).forEach((at, i) => {
    const [color, edge, stud] = BRICKS[i % BRICKS.length]!;
    for (const [dy, fill] of [[1.8, edge], [0, color]] as const) {
      g.save();
      g.translate(at.x, at.y + dy);
      g.rotate(at.a);
      g.fillStyle = fill;
      g.beginPath();
      if (typeof g.roundRect === 'function') g.roundRect(-side / 2, -side / 2, side, side, 2.8);
      else g.rect(-side / 2, -side / 2, side, side);
      g.fill();
      g.restore();
    }
    disc(g, at.x, at.y - 0.5, 3.5 * big, stud, edge, 0.8);
  });
}

/** Лінія дитини «фарбою»; `big` — ROAD_INK на готовій доріжці: вона заповнюється вся. */
export function drawInk(g: G, ink: Ink, line: Line, big = 1): void {
  if (line.length === 0) return;
  if (ink === 'paint') {
    trail(g, line, 17 * big, '#A81D1A');
    trail(g, line, 17 * big - 3.4, '#E8352F');
    g.save();
    g.translate(-2.4 * big, -2.8 * big);
    trail(g, line, 2.6 * big, '#F9BDBB');
    g.restore();
  } else if (ink === 'chalk') {
    trail(g, line, 9 * big, 'rgba(255, 255, 255, .22)');
    chalkCrumbs(g, line, big);
  } else if (ink === 'paws') {
    walk(line, 13).forEach(({ x, y, a }, i) => {
      const side = i % 2 === 0 ? -4.6 : 4.6;
      pawPrint(g, x - side * Math.sin(a), y + side * Math.cos(a), 0.42, a + Math.PI / 2, '#8A5A22');
    });
  } else {
    brickRow(g, line, big);
  }
}

/** Готова доріжка: форма цифри, пунктир посередині й стрілочки, куди йти далі від лапки (`stroke`, `at`). */
export function drawRoad(g: G, lines: readonly Line[], look: InkLook, ink: Ink, stroke: number, at: number): void {
  for (const line of lines) trail(g, line, ROAD_RIM, look.rim);
  for (const line of lines) trail(g, line, ROAD_FORM, look.form);
  // де лінія вертається тим самим місцем (середина трійки, перехрестя вісімки), видно лише найближчу стрілку
  const marks: Pt[] = [];
  lines.forEach((line, k) => {
    if (k < stroke) return;
    trail(g, line, 2, look.rim, [0.1, 7]);
    for (let i = 14; i < line.length - 4; i += 17) {
      const p = line[i]!;
      if ((k === stroke && i <= at) || marks.some((m) => distance(m, p) <= 13)) continue;
      marks.push(p);
      g.save();
      g.translate(p[0], p[1]);
      g.rotate(Math.atan2(line[i + 2]![1] - line[i - 2]![1], line[i + 2]![0] - line[i - 2]![0]));
      trail(g, [[-2.6, -4.6], [2.6, 0], [-2.6, 4.6]], 2.8, look.rim);
      g.restore();
    }
  });
  lines.forEach((line, k) => {
    if (k < stroke) drawInk(g, ink, line, ROAD_INK);
    else if (k === stroke && at > 0) drawInk(g, ink, line.slice(0, at + 1), ROAD_INK);
  });
}

/** Бліда цифра-зразок під рукою дитини. */
export function drawPale(g: G, lines: readonly Line[], look: InkLook): void {
  for (const line of lines) trail(g, line, 15, look.pale);
}

/** Крапки, які ще попереду (dots.ts). */
export function drawDots(g: G, dots: readonly Pt[], look: InkLook): void {
  for (const [x, y] of dots) disc(g, x, y, 3.4, look.dot);
}

/** Сонечко з номером лінії — звідки починати. */
export function drawBadge(g: G, n: number, [x, y]: Pt, r: number): void {
  disc(g, x, y, r, BADGE.fill, BADGE.ink, 1.8);
  g.fillStyle = BADGE.ink;
  g.font = `900 ${r * 1.35}px Nunito, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), x, y + r * 0.09);
}

/** Наступна крапка: пульсує, доки до неї ведуть. */
export function drawNextDot(g: G, [x, y]: Pt, r: number): void {
  disc(g, x, y, r, BADGE.fill, BADGE.ink, 1.4);
}

/** Лапка, яку веде палець. */
export function drawPaw(g: G, [x, y]: Pt, r: number): void {
  disc(g, x, y + 1.6, r, 'rgba(0, 0, 0, .22)');
  disc(g, x, y, r, '#FFFFFF', BADGE.ink, 1.8);
  pawPrint(g, x, y + 0.6, r / 24, 0, PAW);
}

/** Стрілка від початку лінії: куди вести. */
export function drawArrow(g: G, line: Line, from: number, color: string): void {
  const a = line[Math.min(line.length - 1, from)]!;
  const b = line[Math.min(line.length - 1, from + 8)]!;
  trail(g, line.slice(from, from + 8), 3.4, color);
  g.save();
  g.translate(b[0], b[1]);
  g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
  g.beginPath();
  g.moveTo(6, 0);
  g.lineTo(-3, -5.4);
  g.lineTo(-3, 5.4);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.restore();
}

/** Показ: стільки мс на точку шляху, скільки точок зразок ще видно наприкінці й за скільки він тане. */
const GHOST = { point: 13, hold: 25, fade: 35 } as const;

/** Показ «так пишеться» через `ms` після початку; false — уже закінчився. */
export function playGhost(g: G, lines: readonly Line[], color: string, ms: number): boolean {
  const all = lines.reduce((sum, line) => sum + line.length, 0);
  const at = Math.floor(ms / GHOST.point);
  if (at > all + GHOST.hold + GHOST.fade) return false;
  g.globalAlpha = Math.max(0, Math.min(1, 1 - (at - all - GHOST.hold) / GHOST.fade));
  drawGhost(g, lines, color, Math.max(1, Math.min(at, all)));
  g.globalAlpha = 1;
  return true;
}

/** Перші `points` точок цифри блідим слідом і лапка на його кінці. */
function drawGhost(g: G, lines: readonly Line[], color: string, points: number): void {
  let left = points;
  let head: Pt | undefined;
  for (const line of lines) {
    if (left <= 0) break;
    const part = line.slice(0, left);
    trail(g, part, 15, color);
    head = part[part.length - 1];
    left -= line.length;
  }
  if (head) drawPaw(g, head, 11);
}
