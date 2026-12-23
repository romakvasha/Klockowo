import { useEffect, useMemo, useState } from 'react';
import { ObjectArt } from '../../components/math/ObjectArt';
import { PlaceValueMat } from '../../components/math/PlaceValueMat';
import { Digits } from '../../components/ui/Digits';
import { IconButton } from '../../components/ui/IconButton';
import { BUTTONS, LABELS } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { sfx } from '../../speech/sfx';
import { tts } from '../../speech/tts';
import type { SceneProps } from '../engine/types';
import { boxesFor } from './assist';
import { BuildScene } from './BuildView';
import { digitsOf, type PackInstance } from './generate';
import { BOX, CELL, PACK_BUTTON, packLayout } from './layout';
import styles from './View.module.css';

/** Коробка на десять: рамка кольору десятків, усередині десять предметів 5 × 2. */
function PackBox({ object, hl, counted, label, onPress }: { object: PackInstance['object']; hl: boolean; counted: number | null; label: string; onPress?: () => void }) {
  const inner = (
    <>
      <span className={styles.boxItems}>
        {Array.from({ length: 10 }, (_, i) => (
          <ObjectArt key={i} object={object} size={15} />
        ))}
      </span>
      {counted !== null && (
        <span className={styles.boxCount}>
          <Digits value={counted} style={{ height: 22 }} />
        </span>
      )}
    </>
  );
  return onPress ? (
    <button type="button" className={styles.box} data-hl={hl} aria-label={label} onClick={onPress}>
      {inner}
    </button>
  ) : (
    <span className={styles.box} data-hl={hl} role="img" aria-label={label}>
      {inner}
    </span>
  );
}

/** Сцена «Paczki po dziesięć», режими loose/packed: розсипані предмети пакуються кнопкою «Zapakuj» по десять (з'являється коробка), коробки й одиниці можна лічити дотиками —
 *  «dziesięć, dwadzieścia…», далі «від десятків». Відповідь — плитка. Підказка 1 підсвічує коробки по черзі, підказка 2 і правильна відповідь показують мат із цифрами розрядів. */
function PackScene({ instance, area, reserved, assist, phase, celebrating, onTouch }: SceneProps<PackInstance>) {
  const { total, object } = instance;
  const { tens, ones } = digitsOf(total);
  const [boxes, setBoxes] = useState(instance.mode === 'packed' ? tens : 0);
  const [countedBoxes, setCountedBoxes] = useState<number[]>([]);
  const [countedSingles, setCountedSingles] = useState(0);
  const [matShown, setMatShown] = useState(false);
  const interactive = phase === 'play' && assist.mode === 'none';

  // допомога пакує все, що можна; підказка 2 й «разом» показують мат
  useEffect(() => {
    if (assist.mode === 'hint' || assist.mode === 'together') setBoxes(boxesFor(total));
    if (assist.mode === 'hint' && (assist.level ?? 1) >= 2) setMatShown(true);
    if (assist.mode === 'together' && assist.step >= tens + ones) setMatShown(true);
  }, [assist.mode, assist.step, assist.level, total, tens, ones]);

  const loose = total - 10 * boxes;
  const showMat = matShown || celebrating;
  const layout = useMemo(
    () => packLayout({ area, reserved, packing: instance.mode === 'loose', boxes, loose, tens }),
    // reserved береться за вмістом: його ідентичність щоразу нова
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [area.w, area.h, JSON.stringify(reserved), instance.mode, boxes, loose, tens],
  );

  const say = (n: number) => void tts.speak(numberWords(n), { interrupt: true });
  const pack = () => {
    if (!interactive || loose < 10) return;
    onTouch?.();
    sfx.play('whoosh');
    setBoxes(boxes + 1);
    setCountedBoxes([]);
    setCountedSingles(0);
  };
  const tapBox = (i: number) => {
    if (!interactive || countedBoxes.includes(i)) return;
    onTouch?.();
    sfx.play('pop');
    const next = countedBoxes.length + 1;
    say(next * 10);
    setCountedBoxes([...countedBoxes, i]);
  };
  const tapSingle = () => {
    if (!interactive) return;
    onTouch?.();
    sfx.play('pop');
    const next = countedSingles + 1;
    say(countedBoxes.length * 10 + next);
    setCountedSingles(next);
  };

  const hintBox = assist.mode === 'hint' && (assist.level ?? 1) <= 1 ? assist.step - 1 : assist.mode === 'together' && assist.step <= tens ? assist.step - 1 : -1;
  const hintSingle = assist.mode === 'together' && assist.step > tens ? assist.step - tens - 1 : -1;

  return (
    <div className={styles.scene} style={{ width: area.w, height: area.h }}>
      {!(showMat && layout.stacked) && (
        <div className={styles.loose} role="group" aria-label={LABELS.looseItems}>
          {layout.items.map((p, i) => (
            <button
              key={i}
              type="button"
              className={styles.single}
              data-counted={loose < 10 && i < countedSingles}
              data-hl={i === hintSingle}
              aria-label={LABELS.looseItem}
              style={{ left: p.x, top: p.y, width: p.w, height: p.h }}
              onClick={tapSingle}
            >
              <ObjectArt object={object} size={Math.round(p.w * 0.88)} />
            </button>
          ))}
        </div>
      )}
      {!showMat &&
        layout.boxes.map((p, i) => {
          const order = countedBoxes.indexOf(i);
          return (
            <div key={i} className={styles.place} style={{ left: p.x, top: p.y, transform: `scale(${p.w / BOX})` }}>
              <div className={styles.slot}>
                <PackBox
                  object={object}
                  hl={i === hintBox}
                  counted={order >= 0 ? (order + 1) * 10 : null}
                  label={LABELS.box}
                  onPress={interactive ? () => tapBox(i) : undefined}
                />
              </div>
            </div>
          );
        })}
      {showMat && (
        <div className={styles.matSlot} style={{ left: layout.mat.x, top: layout.mat.y, transform: `scale(${layout.mat.scale})` }}>
          <PlaceValueMat tens={tens} ones={ones} cell={CELL} celebrate={celebrating} />
        </div>
      )}
      {instance.mode === 'loose' && loose >= 10 && interactive && !showMat && (
        <IconButton
          icon="pack"
          label={BUTTONS.pack}
          size={PACK_BUTTON}
          pulse
          silent
          className={styles.pack}
          style={{ left: layout.button.x - PACK_BUTTON / 2, top: layout.button.y - PACK_BUTTON / 2 }}
          onClick={pack}
        />
      )}
    </div>
  );
}

/** Сцена за режимом завдання. */
export function PaczkiScene(props: SceneProps<PackInstance>) {
  return props.instance.mode === 'build' ? <BuildScene {...props} /> : <PackScene {...props} />;
}
