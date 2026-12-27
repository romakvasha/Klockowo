import { useEffect, useMemo, useState } from 'react';
import { PlaceValueMat } from '../../components/math/PlaceValueMat';
import { placeValueMatSize } from '../../components/math/matSize';
import { Digits } from '../../components/ui/Digits';
import { Operator } from '../../components/ui/Operator';
import { LABELS } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { sfx } from '../../speech/sfx';
import { tts } from '../../speech/tts';
import { placeContent } from '../engine/placeContent';
import type { SceneProps } from '../engine/types';
import { digitsOf, type PackInstance } from './generate';
import { MAX_SCALE } from './layout';
import styles from './View.module.css';

/** Мат у режимі «Zbuduj»: стовпчики й кубики ліворуч; праворуч — дві кнопки «+10» і «+1» по 96 px. */
export const BUILD_BUTTON = 96;
/** На ПК клітинка 20, на вузьких екранах — 14 (мат вужчий, тож кнопки «+10» і «+1» лишаються ≥ 64 px після масштабування). */
const MAT_CELL = 20;
export const MAT_CELL_NARROW = 14;
export function buildDesign(cell: number): { w: number; h: number } {
  const mat = placeValueMatSize(cell);
  return { w: mat.w + 24 + BUILD_BUTTON, h: mat.h };
}

/** Сцена «Paczki po dziesięć», режим build: «Zbuduj liczbę czterdzieści siedem.» Мат «dziesiątki | jedności», праворуч — «+10» і «+1» (96 px). Десять кубиків-одиниць самі зчіплюються
 *  в стовпчик-десяток; дотик по блоку знімає його. Дитина бачить, скільки вже зібрано, цифрами розрядів; «Gotowe» перевіряє число. */
export function BuildScene({ instance, kind, area, reserved, assist, phase, celebrating, onRespond, onTouch }: SceneProps<PackInstance>) {
  const target = digitsOf(instance.total);
  const cell = kind === 'wide' ? MAT_CELL : MAT_CELL_NARROW;
  const design = buildDesign(cell);
  const place = useMemo(
    () => placeContent(area, reserved, design, { maxScale: MAX_SCALE, margin: 4 }),
    // reserved береться за вмістом: його ідентичність щоразу нова
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [area.w, area.h, cell, JSON.stringify(reserved)],
  );
  const [tens, setTens] = useState(0);
  const [ones, setOnes] = useState(0);
  const interactive = phase === 'play' && assist.mode === 'none';
  const total = tens * 10 + ones;

  useEffect(() => {
    onRespond?.(total > 0 ? total : null);
  }, [total, onRespond]);

  // «разом»: Kubik ставить стовпчики по одному, далі кубики (step 1…tens, далі tens + 1…tens + ones)
  useEffect(() => {
    if (assist.mode !== 'together') return;
    setTens(Math.min(assist.step, target.tens));
    setOnes(Math.max(0, Math.min(assist.step - target.tens, target.ones)));
  }, [assist.mode, assist.step, target.tens, target.ones]);

  const say = (n: number) => void tts.speak(numberWords(n), { interrupt: true });
  const addTen = () => {
    if (!interactive || tens >= 9) return;
    onTouch?.();
    sfx.play('pop');
    say((tens + 1) * 10 + ones);
    setTens(tens + 1);
  };
  const addOne = () => {
    if (!interactive) return;
    if (ones >= 9 && tens >= 9) return;
    onTouch?.();
    sfx.play('pop');
    say(total + 1);
    if (ones >= 9) {
      // десять кубиків зчіплюються в стовпчик-десяток
      sfx.play('whoosh');
      setOnes(0);
      setTens(tens + 1);
    } else setOnes(ones + 1);
  };
  const removeRod = () => {
    if (!interactive || tens <= 0) return;
    onTouch?.();
    sfx.play('tap');
    setTens(tens - 1);
  };
  const removeCube = () => {
    if (!interactive || ones <= 0) return;
    onTouch?.();
    sfx.play('tap');
    setOnes(ones - 1);
  };

  const hintLevel = assist.mode === 'hint' ? assist.level ?? 1 : 0;
  const highlight = hintLevel === 1 ? 'tens' : hintLevel >= 2 ? 'ones' : null;

  return (
    <div className={styles.scene} style={{ width: area.w, height: area.h }}>
      <div
        className={styles.stage}
        style={{ left: place.x, top: place.y, width: design.w, height: design.h, transform: `scale(${place.scale})` }}
      >
        <PlaceValueMat
          tens={tens}
          ones={ones}
          cell={cell}
          highlight={highlight}
          celebrate={celebrating}
          onRodPress={interactive ? removeRod : undefined}
          onCubePress={interactive ? removeCube : undefined}
        />
        <div className={styles.buttons} style={{ left: design.w - BUILD_BUTTON }}>
          <button type="button" className={`kl-brick kl-studs ${styles.add}`} data-brick="blue" data-place="tens" aria-label={LABELS.addTen} disabled={!interactive || tens >= 9} onClick={addTen}>
            <span className="kl-glyph">
              <Operator kind="plus" style={{ height: 32 }} />
              <Digits value={10} style={{ height: 36 }} />
            </span>
          </button>
          <button type="button" className={`kl-brick kl-studs ${styles.add}`} data-brick="orange" data-place="ones" aria-label={LABELS.addOne} disabled={!interactive} onClick={addOne}>
            <span className="kl-glyph">
              <Operator kind="plus" style={{ height: 32 }} />
              <Digits value={1} style={{ height: 36 }} />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
