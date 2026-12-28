import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { cx } from '../../components/ui/cx';
import { Icon } from '../../components/ui/Icon';
import { LABELS } from '../../speech/lines';
import { sfx } from '../../speech/sfx';
import { selectActiveProgress, useAppStore } from '../../store';
import { bestSample } from '../../writing/album';
import { InkPicture } from '../../writing/InkPicture';
import { PATHS, unpack, type Digit } from '../../writing/strokes';
import board from '../../writing/WriteBoard.module.css';
import { sideBySide } from '../../writing/written';
import styles from './Digits.module.css';

const SHOWN: readonly Digit[] = [1, 2, 3];

/** Перша картка альбому наліпок — двері до «Moje cyfry»: «1 2 3» рукою самої дитини (чого ще не писала — рівними) й олівець.
 *  Немає, коли дорослий вимкнув писання. */
export function DigitsEntry() {
  const navigate = useNavigate();
  const on = useAppStore((s) => s.settings.handwriting);
  const { digits } = useAppStore(selectActiveProgress).writing;
  const lines = useMemo(() => sideBySide(SHOWN.map((digit) => {
    const own = bestSample(digits[digit]);
    return own ? unpack(own.lines) : PATHS[digit];
  })), [digits]);
  if (!on) return null;
  return (
    <div role="listitem" style={{ display: 'contents' }}>
      <button
        type="button"
        className={cx(board.paper, styles.entry)}
        data-ink="paint"
        aria-label={LABELS.myDigits}
        onClick={() => {
          sfx.play('tap');
          navigate('/digits');
        }}
      >
        <InkPicture ink="paint" lines={lines} wide side={320} className={styles.entryPicture} />
        <Icon name="pencil" className={styles.entryPencil} />
      </button>
    </div>
  );
}
