import { useEffect, useRef } from 'react';
import { cx } from '../components/ui/cx';
import type { WriteHelp } from './help';
import type { Ink } from './ink';
import { Sheet, type SheetEvents } from './sheet';
import type { Digit } from './strokes';
import styles from './WriteBoard.module.css';

export interface WriteBoardProps extends SheetEvents {
  digit: Digit;
  help: WriteHelp;
  ink: Ink;
  /** «Mniej animacji» чи prefers-reduced-motion. */
  calm: boolean;
  /** Згори дошку закрито на стільки px (sheet.ts). */
  top: number;
  /** Лічильник показів: зріс — лапка раз сама проходить усю цифру. */
  shows: number;
  /** Цифру дописано: дошка радіє й більше не пише. */
  over: boolean;
  /** Підпис для екранного диктора. */
  label: string;
}

/** Дошка, на якій цифру пишуть пальцем. Нова цифра чи інша допомога — нова дошка (`key` у того, хто її показує). */
export function WriteBoard({ digit, help, ink, calm, top, shows, over, label, ...events }: WriteBoardProps) {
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
    });
    sheet.current = next;
    return () => next.destroy();
    // «фарбу» й місце згори дошка міняє на ходу — ефекти нижче
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digit, help, calm]);

  useEffect(() => sheet.current?.setInk(ink), [ink]);
  useEffect(() => sheet.current?.setTop(top), [top]);
  useEffect(() => {
    if (shows > 0) sheet.current?.show();
  }, [shows]);
  useEffect(() => {
    if (over) sheet.current?.lock();
  }, [over]);

  return (
    <div className={cx(styles.board, styles.paper)} data-ink={ink} data-digit={digit} data-help={help} data-over={over}>
      <div className={styles.page}>
        <canvas ref={base} className={styles.layer} aria-hidden="true" />
        <canvas ref={live} className={styles.layer} role="img" aria-label={label} />
      </div>
    </div>
  );
}
