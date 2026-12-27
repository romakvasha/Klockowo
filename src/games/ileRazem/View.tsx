import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Basket, type BasketItem } from '../../components/math/Basket';
import { cssVars } from '../../components/ui/cx';
import { Digits } from '../../components/ui/Digits';
import { IconButton } from '../../components/ui/IconButton';
import { Operator } from '../../components/ui/Operator';
import { BUTTONS, LABELS } from '../../speech/lines';
import { sfx } from '../../speech/sfx';
import type { Rect } from '../engine/layoutObjects';
import type { SceneProps } from '../engine/types';
import { basketMarks, mergedItems } from './assist';
import { sumAnswer, type SumInstance } from './generate';
import { basketScale, loneEquation, sumLayout } from './layout';
import styles from './View.module.css';

const objects = (n: number): BasketItem[] => Array.from({ length: n }, () => ({ kind: 'object' }));

/** Місце кошика в сцені: сам кошик малюється в дизайнових px і зменшується цілим. */
function BasketPlace({ rect, merged, children }: { rect: Rect; merged?: boolean; children: (width: number, height: number) => ReactNode }) {
  const scale = basketScale(rect);
  return (
    <div className={styles.basket} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} data-merged={merged}>
      <div className={styles.fit} style={{ transform: `scale(${scale})` }}>
        {children(rect.w / scale, rect.h / scale)}
      </div>
    </div>
  );
}

/** Сцена «Ile razem?»: «3 + 2 = ?» і два кошики. «Wsyp!» нахиляє другий кошик і зсипає предмети в спільний (з'являються по черзі); відповідь дитина вибирає плиткою.
 *  Кришка на першому кошику ховає його предмети — лічити треба від числа на кришці. Режим «символи»: кошики з'являються лише як допомога. Допомога Kubika
 *  сама зсипає кошики, нумерує предмети й (2-га підказка) відкриває кришку. */
export function SumScene({ instance, world, area, reserved, assist, celebrating, onTouch }: SceneProps<SumInstance>) {
  const { a, b } = instance;
  const [layout, lone] = useMemo(
    () => [sumLayout(area, reserved, Math.max(a, b)), loneEquation(area, reserved)] as const,
    // reserved береться за вмістом: його ідентичність щоразу нова
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [area.w, area.h, a, b, JSON.stringify(reserved)],
  );
  const [poured, setPoured] = useState(false);
  const [lidOpen, setLidOpen] = useState(false);
  const [helped, setHelped] = useState(false);
  const helping = assist.mode === 'hint' || assist.mode === 'together';
  // допомога лишає кошики зсипаними (а після 2-ї підказки — відкритими) до кінця завдання
  useEffect(() => {
    if (!helping) return;
    setHelped(true);
    setPoured(true);
    if (assist.mode === 'together' || (assist.level ?? 1) >= 2) setLidOpen(true);
  }, [helping, assist.mode, assist.level]);

  const showBaskets = !instance.symbols || helped;
  const isPoured = poured || celebrating;
  const lidded = instance.lid && !lidOpen;
  const sum = sumAnswer(instance);
  const merged = mergedItems(a, b, lidded);
  const marks = basketMarks(a, b, lidded, helping ? assist.step : 0);
  const firstFresh = lidded ? 1 : a;
  const showPourButton = showBaskets && !isPoured && assist.mode === 'none';
  const { button } = layout;
  const { equation, digit } = showBaskets ? layout : lone;
  const shared = { object: instance.object, world };

  return (
    <div className={styles.scene} style={{ width: area.w, height: area.h }}>
      <div
        className={styles.equation}
        style={cssVars({ '--eq': `${digit}px` }, { left: equation.x, top: equation.y, width: equation.w, height: equation.h })}
        role="img"
        aria-label={LABELS.equation}
      >
        <Digits value={a} />
        <Operator kind="plus" className={styles.sign} />
        <Digits value={b} />
        <Operator kind="equals" className={styles.sign} />
        {celebrating ? <Digits value={sum} className={styles.sum} /> : <b className={styles.unknown}>?</b>}
      </div>
      {showBaskets && !isPoured && (
        <>
          <BasketPlace rect={layout.first}>
            {(width, height) => (
              <Basket
                {...shared} items={objects(a)} width={width} height={height}
                lid={instance.lid ? a : null} label={instance.lid ? LABELS.basketLid : LABELS.basket}
              />
            )}
          </BasketPlace>
          <BasketPlace rect={layout.second}>
            {(width, height) => <Basket {...shared} items={objects(b)} width={width} height={height} label={LABELS.basket} />}
          </BasketPlace>
        </>
      )}
      {showBaskets && isPoured && (
        <>
          <BasketPlace rect={layout.merged} merged>
            {(width, height) => (
              <Basket
                {...shared} items={merged} width={width} height={height}
                marks={marks} freshFrom={firstFresh} celebrate={celebrating} label={LABELS.basketMerged}
              />
            )}
          </BasketPlace>
          {/* порожній кошик, що нахиляється до спільного, — лише прикраса */}
          <BasketPlace rect={layout.second}>
            {(width, height) => (
              <div className={styles.ghost} aria-hidden="true">
                <Basket {...shared} items={[]} width={width} height={height} label={LABELS.basket} />
              </div>
            )}
          </BasketPlace>
        </>
      )}
      {showPourButton && (
        <IconButton
          icon="pour"
          label={BUTTONS.pour}
          size={button.w}
          pulse
          silent
          className={styles.pour}
          style={{ left: button.x, top: button.y }}
          onClick={() => {
            onTouch?.();
            sfx.play('whoosh');
            setPoured(true);
          }}
        />
      )}
    </div>
  );
}
