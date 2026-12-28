import { cx } from '../components/ui/cx';
import { Icon } from '../components/ui/Icon';
import { StateBadge } from '../components/ui/StateBadge';
import { pressHandler } from '../components/ui/tick';
import tile from '../components/ui/Tile.module.css';
import { LABELS, tileLabel } from '../speech/lines';
import type { Ink } from './ink';
import { InkPicture } from './InkPicture';
import type { Line } from './strokes';
import board from './WriteBoard.module.css';
import styles from './SlateTile.module.css';

export interface SlateTileProps {
  ink: Ink;
  /** Що дитина вже написала і яке це число; null — ще нічого: на дощечці олівець. */
  written: { value: number; lines: readonly Line[] } | null;
  correct: boolean;
  /** Відповідь — двоцифрове число: дощечка ширша. */
  wide: boolean;
  onClick: () => void;
}

/** Дощечка замість плиток: дотик відкриває дошку на весь екран (AnswerPad), а написане лежить у лотку, як вибрана плитка. */
export function SlateTile({ ink, written, correct, wide, onClick }: SlateTileProps) {
  const state = correct ? 'correct' : written ? 'selected' : 'default';
  return (
    <button
      type="button"
      aria-label={written ? tileLabel(written.value, state) : LABELS.writeAnswer}
      data-state={state}
      data-slate={written ? 'written' : 'empty'}
      data-wide={wide || undefined}
      data-brick={correct ? 'green' : 'white'}
      className={cx('kl-brick', 'kl-studs', tile.tile, styles.slate)}
      onPointerDown={pressHandler(false, correct)}
      onClick={onClick}
    >
      <span className={cx(board.paper, styles.paper)} data-ink={ink}>
        {written ? <InkPicture ink={ink} lines={written.lines} smallest={110} wide={wide} className={styles.picture} /> : <Icon name="pencil" className={styles.pencil} />}
      </span>
      {state === 'selected' && <span className={tile.ring} aria-hidden="true" />}
      {state === 'selected' && <span className={tile.selDot} aria-hidden="true" />}
      {correct && <StateBadge kind="ok" />}
    </button>
  );
}
