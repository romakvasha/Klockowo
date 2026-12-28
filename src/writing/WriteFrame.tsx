import type { ReactNode } from 'react';
import { useViewport } from '../app/useViewport';
import type { WorldKey } from '../curriculum/types';
import { GameFrame } from '../games/engine/GameFrame';
import { frameKind } from '../games/engine/frameMath';
import { LABELS } from '../speech/lines';
import { useTts } from '../speech/useTts';
import { InkButton } from './InkButton';
import type { Writer } from './useWriter';
import { WipeButton } from './WipeButton';
import styles from './WriteFrame.module.css';

/** Телефон боком: смужка кісточок лежить на верхньому краї дошки, px. */
const BONES_STRIP = 24;
/** Записка на дошці разом із відступами, px. */
const NOTE_ROOM = 58;

export interface WriteFrameProps {
  world: WorldKey;
  /** Скільки кісточок уже є; null — цифру пишуть з альбому, без завдання. */
  filled: number | null;
  writer: Writer;
  /** Що каже бульбашка Kubika; коли пишуть вільно, а екран стоїть, внизу тісно від кнопок — тоді це записка на самій дошці. */
  hint: ReactNode;
  listenPulse: boolean;
  onListen: () => void;
  /** Куди веде ліва кнопка: на мапу чи назад до завдання. */
  leave: 'map' | 'task';
  onLeave: () => void;
  /** «Gotowe» — лише коли пишуть вільно; null — цифра дописується сама. */
  onCheck: (() => void) | null;
  /** Дошка; `top` — скільки px згори закрито. */
  children: (top: number) => ReactNode;
}

/** Екран, на якому пишуть: та сама гра (кісточки, Kubik), а замість сцени — дошка на все вільне місце. Поруч — «чим писати»,
 *  а щойно щось намальовано від руки — гумка. */
export function WriteFrame({ world, filled, writer, hint, listenPulse, onListen, leave, onLeave, onCheck, children }: WriteFrameProps) {
  const speaking = useTts().speaking;
  const { mood, drawn, done, phase } = writer;
  /** Написане від руки й ще не перевірене — в котрійсь клітинці чи вже в усіх. */
  const some = drawn.some((is, at) => is && !done[at]);
  const all = some && drawn.every((is, at) => is || done[at]);
  const viewport = useViewport();
  const kind = frameKind(viewport.width, viewport.height);
  const note = onCheck && kind === 'portrait' ? hint : null;

  return (
    <GameFrame
      writing
      world={world}
      filled={filled}
      arriving={null}
      listenPulse={listenPulse}
      leave={leave}
      onMap={onLeave}
      onListen={() => {
        if (phase === 'write') onListen();
      }}
      mascot={mood}
      speaking={speaking && mood !== 'correct'}
      bubble={note ? null : hint}
      hint={{ visible: false, active: false, onPress: () => undefined }}
      sceneLabel={LABELS.writeBoard}
      tray={onCheck && some ? <WipeButton disabled={phase !== 'write'} onClick={writer.erase} /> : <InkButton ink={writer.ink} onChange={writer.changeInk} />}
      check={
        onCheck && {
          enabled: all && phase === 'write',
          onPress: () => {
            if (!writer.writing()) onCheck(); // друга рука зачепила кнопку, поки палець ще веде лінію
          },
        }
      }
    >
      {() => (
        <>
          {children(kind === 'phone' ? (filled === null ? 0 : BONES_STRIP) : note ? NOTE_ROOM : 0)}
          {note && <div className={styles.note} aria-hidden="true">{note}</div>}
        </>
      )}
    </GameFrame>
  );
}
