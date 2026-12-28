import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { cx } from '../components/ui/cx';
import type { WriteHelp } from './help';
import type { Spot } from './cross';
import type { Ink } from './ink';
import { Sheet, type SheetEvents } from './sheet';
import type { Digit, Line } from './strokes';
import type { WritePhase } from './useWriter';
import styles from './WriteBoard.module.css';

/** Що дошці можна наказати. */
export interface BoardHandle {
  /** Лапка раз сама проходить усю цифру: «так пишеться». */
  show(): void;
  /** Палець саме веде лінію. */
  writing(): boolean;
  /** Палець торкнувся повз край — писати починає тут; і піднявся. */
  down(e: PointerEvent): void;
  release(): void;
  /** Палець уже пройшов `trail` у сусідній клітинці, а пише в цій; false — дошка зайнята. */
  take(pointerId: number, trail: readonly Spot[]): boolean;
  /** Довжина лінії, яку він веде, одиниць. */
  reach(): number;
  /** Долоня, що лежить тут, поки пишуть поруч, більше не пише; повертає написане без її цятки, null — нічого не лежало. */
  rest(): readonly Line[] | null;
  /** Вільне письмо: стерти написане. */
  wipe(): void;
  /** Дзеркальна цифра перегортається й лишається бліда, щоб написати поверх; потім — подія `turned`. */
  turn(): void;
}

export interface WriteBoardProps extends SheetEvents {
  ref?: Ref<BoardHandle>;
  digit: Digit;
  help: WriteHelp;
  ink: Ink;
  /** «Mniej animacji» чи prefers-reduced-motion. */
  calm: boolean;
  /** Згори дошку закрито на стільки px (sheet.ts). */
  top: number;
  /** over — цифру дописано: дошка радіє й більше не пише; busy — пальця поки не слухає. */
  phase: WritePhase;
  /** Підпис для екранного диктора. */
  label: string;
}

/** Дошка, на якій цифру пишуть пальцем. Інша допомога — чистий аркуш на тій самій дошці. */
export function WriteBoard({ ref, digit, help, ink, calm, top, phase, label, ...events }: WriteBoardProps) {
  const base = useRef<HTMLCanvasElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Sheet | null>(null);
  const handlers = useRef<SheetEvents>(events);
  handlers.current = events;

  useEffect(() => {
    const next = new Sheet(base.current!, live.current!, { digit, help, ink, calm, top }, {
      touch: () => handlers.current.touch(),
      move: (share) => handlers.current.move(share),
      stroke: () => handlers.current.stroke(),
      written: (lines) => handlers.current.written(lines),
      drawn: (lines) => handlers.current.drawn(lines),
      turned: () => handlers.current.turned(),
      cross: (pointerId, trail) => handlers.current.cross(pointerId, trail),
    });
    sheet.current = next;
    return () => next.destroy();
    // «фарбу» й місце згори дошка міняє на ходу — ефекти нижче
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digit, help, calm]);

  useImperativeHandle(ref, () => ({
    show: () => sheet.current?.show(),
    writing: () => sheet.current?.writing ?? false,
    down: (e) => sheet.current?.down(e),
    release: () => sheet.current?.release(),
    take: (pointerId, trail) => sheet.current?.take(pointerId, trail) ?? false,
    reach: () => sheet.current?.reach ?? 0,
    rest: () => sheet.current?.rest() ?? null,
    wipe: () => sheet.current?.wipe(),
    turn: () => sheet.current?.turn(),
  }), []);
  useEffect(() => sheet.current?.setInk(ink), [ink]);
  useEffect(() => sheet.current?.setTop(top), [top]);
  useEffect(() => {
    if (phase === 'over') sheet.current?.lock();
  }, [phase]);

  return (
    <div className={cx(styles.board, styles.paper)} data-ink={ink} data-digit={digit} data-help={help} data-phase={phase}>
      <div className={styles.page}>
        <canvas ref={base} className={styles.layer} aria-hidden="true" />
        <canvas ref={live} className={styles.layer} role="img" aria-label={label} />
      </div>
    </div>
  );
}
