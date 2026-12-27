import { useEffect, useRef } from 'react';
import { cx } from '../components/ui/cx';
import { pressHandler } from '../components/ui/tick';
import { LABELS } from '../speech/lines';
import { nextInk, type Ink } from './ink';
import { drawInk } from './paint';
import type { Pt } from './strokes';
import board from './WriteBoard.module.css';
import styles from './WriteStep.module.css';

/** Хвилька-зразок у коробці 60×60. */
const WAVE: readonly Pt[] = Array.from({ length: 21 }, (_, i): Pt => [11 + i * 1.9, 30 + 9 * Math.sin((i / 20) * Math.PI * 2)]);
/** Пікселів на одиницю зразка: чітко й на екрані з потрійною щільністю. */
const SHARP = 4;

/** «Чим писати»: на кнопці — наступна «фарба» на своїй дошці; дотик — і вся дошка вже така. */
export function InkButton({ ink, onChange }: { ink: Ink; onChange: (ink: Ink) => void }) {
  const next = nextInk(ink);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g) return;
    el.width = el.height = 60 * SHARP;
    g.scale(SHARP, SHARP);
    drawInk(g, next, WAVE);
  }, [next]);

  return (
    <button
      type="button"
      aria-label={LABELS.writeInk}
      data-brick="white"
      className={cx('kl-brick', 'kl-studs', styles.ink)}
      onPointerDown={pressHandler(false, false)}
      onClick={() => onChange(next)}
    >
      <canvas key={next} ref={canvas} className={cx(board.paper, styles.sample)} data-ink={next} aria-hidden="true" />
    </button>
  );
}
