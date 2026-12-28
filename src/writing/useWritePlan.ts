import { useState } from 'react';
import { lessMotion } from '../app/lessMotion';
import { playMinutes } from '../games/engine/entry';
import { selectActiveProgress, useAppStore } from '../store';
import type { WriteHelp } from './help';
import type { Ink } from './ink';
import type { Digit } from './strokes';
import { helpFor, type PlannedWriting, type WrittenDigit } from './written';

/** Усе, що дошці треба знати про число й дитину; звідки це взяти й куди записати — справа того, хто дошку показує. */
export interface WritePlan {
  /** Цифри числа зліва направо: одна чи дві (десятки, одиниці); кожну пишуть у своїй клітинці. */
  digits: readonly Digit[];
  help: WriteHelp;
  /** Допомога, з якої почали: коли відповідь так і не вдалося написати самій дитині, на дошку після неї приходять уже з більшою. */
  started: WriteHelp;
  /** Котрусь цифру з такою допомогою пишуть уперше: лапка спершу сама показує шлях. */
  demo: boolean;
  ink: Ink;
  calm: boolean;
  onInk(ink: Ink): void;
  /** Дописано одну цифру. */
  onWritten(written: WrittenDigit): void;
}

/** План писання в завданні: допомога — за прогресом цих цифр. Вибирається раз, коли завдання почалось: далі прогрес уже про наступну дошку.
 *  null — тут не пишуть або дорослий вимкнув «Pisanie cyfr palcem». */
export function useWritePlan(planned: PlannedWriting | undefined): WritePlan | null {
  const on = useAppStore((s) => s.settings.handwriting);
  const writing = useAppStore((s) => selectActiveProgress(s).writing);
  const calm = lessMotion(useAppStore((s) => s.settings.reduceMotion));
  const recordWriting = useAppStore((s) => s.recordWriting);
  const addPlayTime = useAppStore((s) => s.addPlayTime);
  const setInk = useAppStore((s) => s.setInk);
  const [fixed] = useState(() => {
    if (!planned || !on) return null;
    const { help, demo } = helpFor(planned, (digit) => writing.digits[digit]?.level ?? 0);
    return { digits: planned.digits, help, started: help, demo };
  });
  return fixed && {
    ...fixed,
    ink: writing.ink,
    calm,
    onInk: setInk,
    onWritten: (written) => {
      recordWriting(written);
      addPlayTime(playMinutes(written.ms));
    },
  };
}
