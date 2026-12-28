import { Digits } from '../components/ui/Digits';
import { Dots } from '../components/ui/Dots';
import { cssVars } from '../components/ui/cx';
import type { WriteHelp } from './help';
import type { Digit } from './strokes';
import styles from './WriteModel.module.css';
import { numberOf } from './written';

/** Ширина стовпчиків і кубиків поруч, px (WriteModel.module.css), і скільки місця для них у бульбашці. */
const widthOf = (tens: number, ones: number): number => tens * 12 + (ones > 0 ? 8 + Math.min(3, ones) * 13 : 0);
const BUBBLE = 92;

/** Зразок у бульбашці Kubika чи на записці: цифра і стільки крапок, скільки вона означає; двоцифрове число — кольорами розрядів, як клітинки.
 *  Без підказки цифр не видно — лише скільки це: крапки або стовпчики-десятки й кубики-одиниці. */
export function WriteModel({ digits, help }: { digits: readonly Digit[]; help: WriteHelp }) {
  const value = numberOf(digits);
  const [tens, ones] = digits;
  if (tens === undefined || ones === undefined) {
    return (
      <span className={styles.model}>
        {help !== 'alone' && <Digits value={value} className={styles.digit} />}
        {value > 0 && <Dots count={value} unit="var(--dot-unit)" />}
      </span>
    );
  }
  if (help !== 'alone') {
    return (
      <span className={styles.model}>
        <Digits value={value} places className={styles.digit} />
      </span>
    );
  }
  return (
    <span className={styles.blocks} style={cssVars({ '--blocks-fit': Math.min(1, BUBBLE / widthOf(tens, ones)).toFixed(3) })} aria-hidden="true">
      {Array.from({ length: tens }, (_, i) => <span key={i} className={styles.rod} />)}
      {ones > 0 && (
        <span className={styles.cubes}>
          {Array.from({ length: ones }, (_, i) => <span key={i} className={styles.cube} />)}
        </span>
      )}
    </span>
  );
}
