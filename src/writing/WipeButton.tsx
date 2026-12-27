import { cx } from '../components/ui/cx';
import { Icon } from '../components/ui/Icon';
import { pressHandler } from '../components/ui/tick';
import { LABELS } from '../speech/lines';
import styles from './WriteFrame.module.css';

/** Гумка: стирає написане від руки. */
export function WipeButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={LABELS.writeWipe}
      data-brick="white"
      disabled={disabled}
      className={cx('kl-brick', 'kl-studs', styles.wipe)}
      onPointerDown={pressHandler(false, disabled)}
      onClick={onClick}
    >
      <Icon name="wipe" className={cx('kl-glyph', styles.wipeIcon)} />
    </button>
  );
}
