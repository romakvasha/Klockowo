// Дошка під пальцем: два шари canvas (нижній — доріжка, крапки й «фарба», оновлюється лише від руху; верхній — лапка, сонечка й показ, живий),
// Pointer Events і перехід із пікселів в одиниці цифри. Правила ведення — follow.ts, малювання — paint.ts, React — WriteBoard.tsx.
import { dotsAhead } from './dots';
import { startTrace, traceDown, traceMove, traceShare, traceUp, type Trace } from './follow';
import type { WriteHelp } from './help';
import { INK_LOOK, type Ink } from './ink';
import { drawArrow, drawBadge, drawDots, drawGhost, drawInk, drawNextDot, drawPale, drawPaw, drawRoad } from './paint';
import { DIGIT_BOX, PATHS, distance, type Digit, type Line, type Pt } from './strokes';

export interface SheetEvents {
  /** Палець торкнувся дошки: інструкцію можна обірвати. */
  touch(): void;
  /** Лапка пройшла далі: яку частину цифри вже написано, 0…1. */
  move(share: number): void;
  /** Лінію дописано, а в цифрі є ще одна. */
  stroke(): void;
  /** Цифру дописано по формі чи по крапках; лінії — слід пальця (на готовій доріжці порожньо). */
  written(lines: readonly Line[]): void;
  /** Вільне письмо: усе намальоване дотепер. */
  drawn(lines: readonly Line[]): void;
  /** Дзеркальну цифру перегорнуто: тепер її пишуть ще раз поверх блідої. */
  turned(): void;
}

export interface SheetOptions {
  digit: Digit;
  help: WriteHelp;
  ink: Ink;
  /** «Mniej animacji»: сонечка не пульсують. */
  calm: boolean;
  /** Згори дошку закрито на стільки px: смужка кісточок, коли телефон боком. */
  top: number;
}

/** Поле навколо цифри, одиниць: доріжка й сонечка не торкаються краю дошки. */
const FIELD = { w: 126, h: 160 } as const;
const MAX_PIXEL_RATIO = 2.5;
/** Показ: стільки мс на точку шляху, пауза перед початком і скільки точок зразок ще видно наприкінці. */
const GHOST = { point: 13, wait: 350, hold: 25, fade: 35 } as const;
/** Дзеркальна цифра перегортається, і видно, як вона має стояти, мс. */
const TURN = { flip: 900, hold: 700 } as const;
/** Палець, що зсунувся менше, — не пише (одиниць): нову лінію від нього ще не ведемо. */
const STILL = 3;

export class Sheet {
  private readonly base: CanvasRenderingContext2D;
  private readonly live: CanvasRenderingContext2D;
  private readonly trace: Trace | null;
  private readonly lines: readonly Line[];
  private ink: Ink;
  private top: number;
  /** Вільне письмо: лінії дитини й та, що пишеться зараз. */
  private own: Pt[][] = [];
  private pen: Pt[] | null = null;
  private finger: number | null = null;
  private last: Pt = [0, 0];
  private downAt: Pt = [0, 0];
  private ghostFrom: number | null = null;
  private nextDot: Pt | null = null;
  private turning: { from: number; lines: readonly Line[]; middle: number } | null = null;
  /** Під рукою — бліда цифра: її пишуть ще раз після дзеркальної. */
  private pale = false;
  private locked = false;
  private dirty = true;
  private raf = 0;
  /** px на одиницю, зсув цифри від кута дошки (px) і пікселів екрана на px. */
  private place = { scale: 1, x: 0, y: 0, ratio: 1 };
  private readonly undo: (() => void)[] = [];

  constructor(baseEl: HTMLCanvasElement, private readonly el: HTMLCanvasElement, private readonly options: SheetOptions, private readonly on: SheetEvents) {
    this.base = baseEl.getContext('2d')!;
    this.live = el.getContext('2d')!;
    this.ink = options.ink;
    this.top = options.top;
    this.lines = PATHS[options.digit];
    this.trace = options.help === 'road' || options.help === 'dots' ? startTrace(options.digit, options.help) : null;
    this.listen();
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(el);
    this.undo.push(() => observer.disconnect());
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    for (const off of this.undo) off();
  }

  setInk(ink: Ink): void {
    this.ink = ink;
    this.dirty = true;
  }

  setTop(top: number): void {
    if (top === this.top) return;
    this.top = top;
    this.resize();
  }

  /** Лапка сама раз проходить усю цифру: «так пишеться». Дотик дитини показ обриває. */
  show(): void {
    if (this.finger === null && !this.locked) this.ghostFrom = performance.now() + GHOST.wait;
  }

  /** Палець саме веде лінію (не просто лежить). */
  get writing(): boolean {
    return (this.pen?.length ?? 0) > 1;
  }

  /** Вільне письмо: стерти написане. */
  wipe(): void {
    this.own = [];
    this.release();
    this.dirty = true;
  }

  /** Цифру написано дзеркально: вона перегортається, як слід, а тоді лишається бліда — писати поверх (`turned`). */
  turn(): void {
    const lines = this.own;
    const xs = lines.flat().map(([x]) => x);
    this.wipe();
    this.ghostFrom = null;
    this.turning = { from: performance.now(), lines, middle: (Math.min(...xs) + Math.max(...xs)) / 2 };
  }

  /** Дошка більше не пише: цифру дописано. */
  lock(): void {
    this.locked = true;
    this.ghostFrom = null;
    this.release();
  }

  // ---------- палець ----------

  private listen(): void {
    const { el } = this;
    const add = <E extends Event>(name: string, handler: (e: E) => void, options?: AddEventListenerOptions) => {
      el.addEventListener(name, handler as EventListener, options);
      this.undo.push(() => el.removeEventListener(name, handler as EventListener));
    };
    add<PointerEvent>('pointerdown', (e) => this.down(e));
    add<PointerEvent>('pointermove', (e) => {
      if (e.pointerId !== this.finger) return;
      const parts = e.getCoalescedEvents?.() ?? [];
      for (const part of parts.length > 0 ? parts : [e]) this.move(this.unit(part));
    });
    for (const name of ['pointerup', 'pointercancel']) add<PointerEvent>(name, (e) => void (e.pointerId === this.finger && this.release()));
    // iOS часом губить pointerup (app/multiTouch.ts), а touchend приходить
    for (const name of ['touchend', 'touchcancel']) add<TouchEvent>(name, (e) => void (e.targetTouches.length === 0 && this.release()));
    add<TouchEvent>('touchmove', (e) => e.preventDefault(), { passive: false });
  }

  private unit(e: PointerEvent): Pt {
    const box = this.el.getBoundingClientRect();
    const zoom = box.width > 0 ? this.el.clientWidth / box.width : 1; // дошка саме «вискакує» чи зменшена через zoom
    const { scale, x, y } = this.place;
    return [((e.clientX - box.left) * zoom - x) / scale, ((e.clientY - box.top) * zoom - y) / scale];
  }

  private down(e: PointerEvent): void {
    // долоня чи палець, яким тримають планшет, лежить і не пише: слухаємо того, хто торкнувся пізніше
    const resting = this.finger !== null && distance(this.downAt, this.last) < STILL && (this.trace !== null || (this.pen?.length ?? 0) < 2);
    if (this.locked || this.turning || (this.finger !== null && !resting) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.finger = e.pointerId;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* без захоплення теж працює, доки палець над дошкою */
    }
    this.ghostFrom = null;
    this.on.touch();
    this.last = this.unit(e);
    this.downAt = this.last;
    if (this.trace) this.report(traceDown(this.trace, this.last));
    else this.pen = [this.last];
  }

  private move(to: Pt): void {
    if (this.locked) return;
    const from = this.last;
    this.last = to;
    if (this.trace) {
      this.report(traceMove(this.trace, from, to));
      return;
    }
    const pen = this.pen;
    if (!pen || distance(pen[pen.length - 1]!, to) < 1.2) return;
    pen.push(to);
    if (pen.length === 2) this.own.push(pen);
    this.dirty = true;
    this.on.drawn(this.own);
  }

  private report({ steps, stroke, done }: { steps: number; stroke: boolean; done: boolean }): void {
    const trace = this.trace!;
    if (steps > 0) {
      this.dirty = true;
      this.on.move(traceShare(trace));
    }
    if (done) {
      this.lock();
      this.dirty = true;
      this.on.written(trace.lines);
    } else if (stroke) this.on.stroke();
  }

  private release(): void {
    this.finger = null;
    this.pen = null;
    if (this.trace) traceUp(this.trace);
  }

  // ---------- малювання ----------

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.el;
    if (w === 0 || h === 0) return;
    const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
    for (const { canvas } of [this.base, this.live]) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const scale = Math.min(w / FIELD.w, (h - this.top) / FIELD.h);
    this.place = { scale, x: w / 2 - (DIGIT_BOX.w / 2) * scale, y: (h + this.top) / 2 - (DIGIT_BOX.h / 2) * scale, ratio };
    this.dirty = true;
  }

  private clear(g: CanvasRenderingContext2D): void {
    const { scale, x, y, ratio } = this.place;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
  }

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    if (this.dirty) {
      this.dirty = false;
      this.paintBase();
    }
    this.paintLive(now);
  };

  private paintBase(): void {
    const { base: g, trace, lines, ink } = this;
    const look = INK_LOOK[ink];
    this.clear(g);
    this.nextDot = null;
    if (this.pale) drawPale(g, lines, look);
    if (trace?.guide === 'road') drawRoad(g, lines, look, ink, trace.stroke, trace.at);
    if (trace?.guide === 'dots') {
      const { dots, next } = dotsAhead(trace.digit, trace.stroke, trace.at);
      drawDots(g, dots, look);
      this.nextDot = next;
    }
    for (const line of trace ? trace.lines : this.own) if (line) drawInk(g, ink, line);
  }

  private paintLive(now: number): void {
    const { live: g, lines, trace } = this;
    this.clear(g);
    if (this.locked) return;
    if (this.turning) {
      this.paintTurn(this.turning, now);
      return;
    }
    if (this.ghostFrom !== null && now > this.ghostFrom) {
      this.paintGhost(now - this.ghostFrom);
      return;
    }
    const beat = this.options.calm ? 0 : Math.sin(now / 230);
    const current = trace ? trace.stroke : this.own.length;
    const line = lines[current];
    if (!line || this.pen || (this.options.help === 'alone' && !this.pale)) return;
    if (!trace) drawArrow(g, line, 7, INK_LOOK[this.ink].dot);
    if (this.nextDot) drawNextDot(g, this.nextDot, 4.8 - beat * 0.9); // назустріч сонечку: разом вони не зростаються
    lines.forEach((other, i) => {
      if (i > current && distance(other[0]!, line[0]!) > 12) drawBadge(g, i + 1, other[0]!, 7.5);
    });
    if (trace?.guide === 'road') drawPaw(g, line[trace.at]!, 13.5 + (trace.holding && !trace.off ? 0 : beat * 0.9));
    else if (!trace || trace.at === 0) drawBadge(g, current + 1, line[0]!, 9 + beat * 0.8);
  }

  private paintTurn({ from, lines, middle }: { from: number; lines: readonly Line[]; middle: number }, now: number): void {
    const ms = now - from;
    const side = Math.cos(Math.PI * (this.options.calm ? 1 : Math.min(1, ms / TURN.flip)));
    for (const line of lines) drawInk(this.live, this.ink, line.map(([x, y]): Pt => [middle + (x - middle) * side, y]));
    if (ms < TURN.flip + TURN.hold) return;
    this.turning = null;
    this.pale = true;
    this.dirty = true;
    this.on.turned();
  }

  private paintGhost(ms: number): void {
    const all = this.lines.reduce((sum, line) => sum + line.length, 0);
    const at = Math.floor(ms / GHOST.point);
    if (at > all + GHOST.hold + GHOST.fade) {
      this.ghostFrom = null;
      return;
    }
    this.live.globalAlpha = Math.max(0, Math.min(1, 1 - (at - all - GHOST.hold) / GHOST.fade));
    drawGhost(this.live, this.lines, INK_LOOK[this.ink].pale, Math.max(1, Math.min(at, all)));
    this.live.globalAlpha = 1;
  }
}
