import { cx } from '../components/ui/cx';
import { pressHandler } from '../components/ui/tick';
import { LABELS } from '../speech/lines';
import { nextInk, type Ink } from './ink';
import { InkPicture } from './InkPicture';
import type { Line, Pt } from './strokes';
import board from './WriteBoard.module.css';
import styles from './InkButton.module.css';

const WAVE: readonly Line[] = [Array.from({ length: 21 }, (_, i): Pt => [i * 1.9, 9 * Math.sin((i / 20) * Math.PI * 2)])];

/** «Чим писати»: на кнопці — наступна «фарба» на своїй дошці; дотик — і вся дошка вже така. */
export function InkButton({ ink, onChange }: { ink: Ink; onChange: (ink: Ink) => void }) {
  const next = nextInk(ink);
  return (
    <button
      type="button"
      aria-label={LABELS.writeInk}
      data-brick="white"
      className={cx('kl-brick', 'kl-studs', styles.ink)}
      onPointerDown={pressHandler(false, false)}
      onClick={() => onChange(next)}
    >
      <span key={next} className={cx(board.paper, styles.sample)} data-ink={next}>
        <InkPicture ink={next} lines={WAVE} className={styles.wave} />
      </span>
    </button>
  );
}
