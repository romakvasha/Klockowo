import type { ReactNode } from 'react';
import type { WorldKey } from '../curriculum/types';
import { GameFrame } from '../games/engine/GameFrame';
import type { FrameKind } from '../games/engine/frameMath';
import { LABELS } from '../speech/lines';
import { useTts } from '../speech/useTts';
import { InkButton } from './InkButton';
import type { Writer } from './useWriter';
import { WipeButton } from './WipeButton';
import styles from './WriteFrame.module.css';

/** Телефон боком: смужка кісточок лежить на верхньому краї дошки, px. */
const BONES_STRIP = 24;
/** Записка на дошці разом із відступами, px; телефон боком має місце збоку, тож там вона цифри не посуває. */
const NOTE_ROOM = 58;

export interface WriteFrameProps {
  world: WorldKey;
  /** Скільки кісточок уже є. */
  filled: number;
  writer: Writer;
  /** Що каже бульбашка Kubika; коли пишуть вільно, внизу тісно від кнопок — тоді це записка на самій дошці. */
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

const roomOnTop = (kind: FrameKind, note: boolean): number => (kind === 'phone' ? BONES_STRIP : note ? NOTE_ROOM : 0);

/** Екран, на якому пишуть: та сама гра (кісточки, Kubik), а замість сцени — дошка на все вільне місце. Поруч — «чим писати»,
 *  а щойно щось намальовано від руки — гумка. */
export function WriteFrame({ world, filled, writer, hint, listenPulse, onListen, leave, onLeave, onCheck, children }: WriteFrameProps) {
  const speaking = useTts().speaking;
  const { mood, drawn, phase } = writer;
  const note = onCheck ? hint : null;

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
      bubble={onCheck ? null : hint}
      hint={{ visible: false, active: false, onPress: () => undefined }}
      sceneLabel={LABELS.writeBoard}
      tray={onCheck && drawn ? <WipeButton disabled={phase !== 'write'} onClick={writer.wipe} /> : <InkButton ink={writer.ink} onChange={writer.changeInk} />}
      check={
        onCheck && {
          enabled: drawn && phase === 'write',
          onPress: () => {
            if (!writer.board.current?.writing()) onCheck(); // друга рука зачепила кнопку, поки палець ще веде лінію
          },
        }
      }
    >
      {({ kind }) => (
        <>
          {children(roomOnTop(kind, Boolean(note)))}
          {note && <div className={styles.note} data-kind={kind} aria-hidden="true">{note}</div>}
        </>
      )}
    </GameFrame>
  );
}
