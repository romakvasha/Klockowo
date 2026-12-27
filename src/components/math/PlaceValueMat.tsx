import { LABELS } from '../../speech/lines';
import { Digits } from '../ui/Digits';
import { cssVars } from '../ui/cx';
import { BlockCube } from './BlockCube';
import { BlockRod } from './BlockRod';
import { matColumns, matMetrics } from './matSize';
import styles from './PlaceValueMat.module.css';

export interface PlaceValueMatProps {
  /** Скільки стовпчиків-десяток (0–9). */
  tens: number;
  /** Скільки кубиків-одиниць (0–9). */
  ones: number;
  /** Сторона кубика, px; стовпчик — 10 таких кубиків (той самий масштаб, щоб «десять кубиків = один стовпчик»). */
  cell?: number;
  /** Під колонками — цифри розрядів (десятки синім, одиниці помаранчевим). */
  digits?: boolean;
  /** Для малого місця (телефон): без написів розрядів, з вузькими полями — розмір добирає matFit. */
  mini?: boolean;
  /** Дотик по стовпчику чи кубику (зняти) — для зворотного режиму «Paczki po dziesięć»; без нього блоки не клікабельні. */
  onRodPress?: () => void;
  onCubePress?: () => void;
  /** Золота рамка навколо розряду: підказка («тут десятки»). */
  highlight?: 'tens' | 'ones' | null;
  /** Блоки радіють (правильна відповідь). */
  celebrate?: boolean;
  label?: string;
}

/** Мат «dziesiątki | jedności» (BRIEF §10): ліворуч стовпчики-десятки, праворуч кубики-одиниці, під ними цифри розрядів (#1A4FA0 і #A34700 — лише на світлому тлі).
 *  Ширина мату — під дев'ять стовпчиків і сітку 3×3 кубиків; розряди відділено лінією. */
export function PlaceValueMat({ tens, ones, cell = 22, digits = true, mini = false, onRodPress, onCubePress, highlight = null, celebrate = false, label = LABELS.placeMat }: PlaceValueMatProps) {
  const { gap, pad, line, label: labelSize, digit } = matMetrics(cell, mini);
  const width = matColumns(cell, mini);
  const bodyH = 10 * cell;
  const head = (text: string) => (mini ? <span className={styles.head} /> : <h3 className={styles.head} style={{ fontSize: labelSize }}>{text}</h3>);
  return (
    <div className={styles.mat} role="img" aria-label={label} data-celebrate={celebrate} data-mini={mini} style={cssVars({ '--mat-pad': `${pad}px` })}>
      <section className={styles.column} data-place="tens" data-highlight={highlight === 'tens'} style={{ width: width.tens }}>
        {head(LABELS.placeTens)}
        <div className={styles.body} style={{ height: bodyH, gap }}>
          {Array.from({ length: tens }, (_, i) =>
            onRodPress ? (
              <button key={i} type="button" className={styles.piece} aria-label={LABELS.removeRod} onClick={onRodPress}>
                <BlockRod cell={cell} />
              </button>
            ) : (
              <BlockRod key={i} cell={cell} />
            ),
          )}
        </div>
        {digits && <span className={styles.digit} data-place="tens"><Digits value={tens} style={{ height: digit }} /></span>}
      </section>
      <section className={styles.column} data-place="ones" data-highlight={highlight === 'ones'} style={{ width: width.ones + (mini ? line : 0) }}>
        {head(LABELS.placeOnes)}
        <div className={styles.body} style={{ height: bodyH, width: width.ones - 2 * pad, gap, alignContent: 'flex-start' }}>
          {Array.from({ length: ones }, (_, i) =>
            onCubePress ? (
              <button key={i} type="button" className={styles.piece} aria-label={LABELS.removeCube} onClick={onCubePress}>
                <BlockCube size={cell} tone="ones" />
              </button>
            ) : (
              <BlockCube key={i} size={cell} tone="ones" />
            ),
          )}
        </div>
        {digits && <span className={styles.digit} data-place="ones"><Digits value={ones} style={{ height: digit }} /></span>}
      </section>
    </div>
  );
}
