import { lessMotion } from '../app/lessMotion';
import { playMinutes } from '../games/engine/entry';
import { selectActiveProgress, useAppStore } from '../store';
import { chooseHelp, isNewStep, type WriteHelp } from './help';
import type { Ink } from './ink';
import type { Digit } from './strokes';
import type { PlannedWriting, WrittenDigit } from './written';

/** Усе, що дошці треба знати про цифру й дитину; звідки це взяти й куди записати — справа того, хто дошку показує. */
export interface WritePlan {
  digit: Digit;
  help: WriteHelp;
  /** Ця цифра з такою допомогою — уперше: лапка спершу сама показує шлях. */
  demo: boolean;
  ink: Ink;
  calm: boolean;
  onInk(ink: Ink): void;
  onWritten(written: WrittenDigit): void;
}

/** План писання після завдання: допомога — за прогресом цієї цифри. null — тут не пишуть або дорослий вимкнув «Pisanie cyfr palcem». */
export function useWritePlan(planned: PlannedWriting | undefined): WritePlan | null {
  const on = useAppStore((s) => s.settings.handwriting);
  const writing = useAppStore((s) => selectActiveProgress(s).writing);
  const calm = lessMotion(useAppStore((s) => s.settings.reduceMotion));
  const recordWriting = useAppStore((s) => s.recordWriting);
  const addPlayTime = useAppStore((s) => s.addPlayTime);
  const setInk = useAppStore((s) => s.setInk);
  if (!planned || !on) return null;

  const level = writing.digits[planned.digit]?.level ?? 0;
  const help = chooseHelp(level, planned.target);
  return {
    digit: planned.digit,
    help,
    demo: isNewStep(level, help),
    ink: writing.ink,
    calm,
    onInk: setInk,
    onWritten: (written) => {
      recordWriting(written);
      addPlayTime(playMinutes(written.ms));
    },
  };
}
