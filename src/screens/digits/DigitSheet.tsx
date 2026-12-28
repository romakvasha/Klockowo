import { useMemo } from 'react';
import { cx } from '../../components/ui/cx';
import type { DigitSample } from '../../store/writing';
import { Crown } from '../../writing/Crown';
import { InkPicture } from '../../writing/InkPicture';
import { unpack } from '../../writing/strokes';
import board from '../../writing/WriteBoard.module.css';
import styles from './Digits.module.css';

/** Аркуш із цифрою, яку написала дитина, — на тому папері й тією «фарбою», що й тоді; найгарніша — в короні. */
export function DigitSheet({ sample, crowned }: { sample: DigitSample; crowned: boolean }) {
  const lines = useMemo(() => unpack(sample.lines), [sample.lines]);
  return (
    <>
      <span className={cx(board.paper, styles.paper)} data-ink={sample.ink}>
        <InkPicture ink={sample.ink} lines={lines} smallest={130} side={480} className={styles.picture} />
      </span>
      {crowned && <Crown className={styles.crown} />}
    </>
  );
}
