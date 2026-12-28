import { useState } from 'react';
import type { PadDigit } from '../../writing/AnswerPad';
import { pack, type Line } from '../../writing/strokes';
import type { WritePlan } from '../../writing/useWritePlan';
import { numberOf, sideBySide, writesAnswer } from '../../writing/written';
import type { WriteNext } from './PlayTask';
import type { GameDef, TaskBase } from './types';

/** Дощечка замість плиток: дитина пише відповідь сама (src/writing). Плитки повертаються, коли Kubik показав розв'язок разом (`together`) або
 *  написане двічі не вдалося розібрати. */
export function useSlate(plan: WritePlan | null, def: GameDef, instance: TaskBase, together: boolean) {
  const writes = plan !== null && writesAnswer(plan, def, instance);
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState(false);
  const [drawing, setDrawing] = useState<readonly Line[]>([]);

  return {
    /** Дощечка зараз у лотку. */
    on: writes && !unread && !together,
    /** Дошку на весь екран відкрито. */
    open, setOpen,
    /** Написане — для дощечки в лотку. */
    drawing,
    /** Двічі не розібрати: далі плитки. */
    giveUp: () => {
      setOpen(false);
      setUnread(true);
    },
    /** Прочитано число; правильне одразу стає записом про кожну його цифру. */
    read: (cells: readonly PadDigit[], answer: number): number => {
      const value = numberOf(cells.map(({ digit }) => digit));
      setOpen(false);
      setDrawing(sideBySide(cells.map(({ lines }) => lines)));
      if (plan && value === answer) {
        for (const { digit, lines, helped } of cells) {
          plan.onWritten({ digit, started: 'alone', done: helped ? 'dots' : 'alone', ink: plan.ink, lines: pack(lines), ms: 0 });
        }
      }
      return value;
    },
    /** Що пишуть після відповіді: її дали плиткою, хоч мали писати, — тоді вже з допомогою. */
    next: (byHand: boolean): WriteNext => (byHand ? 'done' : writes ? (unread ? 'dots' : 'start') : undefined),
  };
}
