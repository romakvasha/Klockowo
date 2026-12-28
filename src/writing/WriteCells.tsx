import { useRef, type PointerEvent } from 'react';
import type { Spot } from './cross';
import { isTraced, type WriteHelp } from './help';
import type { Digit, Line } from './strokes';
import type { Writer } from './useWriter';
import { WriteBoard, type BoardHandle } from './WriteBoard';
import styles from './WriteCells.module.css';

export interface WriteCellsProps {
  writer: Writer;
  digits: readonly Digit[];
  /** Допомога в кожній клітинці. */
  helps: readonly WriteHelp[];
  calm: boolean;
  /** Згори дошку закрито на стільки px (sheet.ts). */
  top: number;
  /** Підпис для екранного диктора. */
  label: string;
  /** По формі й по крапках: лапка пройшла частину цифри (0…1), лінію дописано, цифру дописано. */
  move?: (share: number) => void;
  stroke?: () => void;
  written?: (at: number, lines: readonly Line[]) => void;
}

const nothing = () => undefined;
/** Клітинку вже дописано, а дотик у ній — не далі ніж стільки px від сусідньої: почали трохи зарано, пише сусідня. */
const NEAR = 28;

/** Дошка на все місце, а для двоцифрового числа — дві клітинки поруч: десятки (синя рамка) й одиниці (помаранчева), як на маті розрядів.
 *  Вільно можна писати в обох одразу; по крапках — спершу десятки, а друга клітинка порожня й чекає. */
export function WriteCells({ writer, digits, helps, calm, top, label, move = nothing, stroke = nothing, written = nothing }: WriteCellsProps) {
  const { cells, drawn, done, phase, ink } = writer;
  const turn = done.indexOf(false);
  /** Клітинка, у якій пише палець, що торкнувся повз неї. */
  const beside = useRef<BoardHandle | null>(null);
  const writable = (at: number): boolean => phase === 'write' && !done[at] && !(isTraced(helps[at]!) && at !== turn);

  /** Клітинки вузькі, і дитина часто починає трохи осторонь: такий дотик пише в найближчій. */
  const touchBeside = (e: PointerEvent<HTMLDivElement>) => {
    const away = Array.from(e.currentTarget.children, (cell, at) => {
      const { left, right } = cell.getBoundingClientRect();
      return writable(at) ? Math.max(left - e.clientX, e.clientX - right, 0) : Infinity;
    });
    const near = Math.min(...away);
    // дотик у самій клітинці чує її дошка
    if (near > NEAR || (near === 0 && e.target !== e.currentTarget)) return;
    beside.current = cells[away.indexOf(near)]!.board;
    beside.current?.down(e.nativeEvent);
  };
  /** Почали на межі, а пишуть у другій клітинці. */
  const cross = (from: number, pointerId: number, trail: readonly Spot[]): boolean => {
    const board = digits.length > 1 && writable(1 - from) ? cells[1 - from]!.board : null;
    if (!board?.take(pointerId, trail)) return false;
    beside.current = board;
    return true;
  };
  const leaveBeside = () => {
    beside.current?.release();
    beside.current = null;
  };

  return (
    // touchend — на випадок, коли iOS не скаже про pointerup (app/multiTouch.ts): він приходить туди, де палець торкнувся
    <div className={styles.cells} onPointerDown={touchBeside} onTouchEnd={leaveBeside} onTouchCancel={leaveBeside}>
      {digits.map((digit, at) => {
        const waits = isTraced(helps[at]!) && at > turn && !done[at];
        // одну клітинку заповнено, друга порожня: рамка кличе до неї
        const calls = digits.length > 1 && !waits && phase === 'write' && !drawn[at] && !done[at] && digits.some((_, i) => i !== at && (drawn[i] || done[i]));
        return (
          <div
            key={at}
            className={styles.cell}
            data-place={digits.length < 2 ? undefined : at === 0 ? 'tens' : 'ones'}
            data-waits={waits || undefined}
            data-calls={calls || undefined}
          >
            <WriteBoard
              ref={(board) => {
                cells[at]!.board = board;
              }}
              digit={digit}
              help={waits ? 'alone' : helps[at]!}
              ink={ink}
              calm={calm}
              top={top}
              phase={done[at] ? 'over' : waits ? 'busy' : phase}
              label={label}
              touch={writer.touch}
              move={move}
              stroke={stroke}
              written={(lines) => written(at, lines)}
              drawn={(lines) => writer.draw(at, lines)}
              turned={() => writer.turned(at)}
              cross={(pointerId, trail) => cross(at, pointerId, trail)}
            />
          </div>
        );
      })}
    </div>
  );
}
