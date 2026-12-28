import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorldKey } from '../curriculum/types';
import { LABELS, WRITE_LINES } from '../speech/lines';
import { sfx } from '../speech/sfx';
import type { ScriptRunner } from '../speech/useScript';
import { readDigit } from './recognize';
import type { Digit, Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import { useWriter } from './useWriter';
import { WriteBoard } from './WriteBoard';
import { WriteFrame } from './WriteFrame';

export interface PadAnswer {
  digit: Digit;
  lines: readonly Line[];
  /** Першого разу цифра вийшла дзеркальна, тож удруге її писали поверх блідої. */
  helped: boolean;
}

export interface AnswerPadProps {
  world: WorldKey;
  filled: number;
  plan: WritePlan;
  /** Голос завдання: він один на обидва екрани, тож похвалу не обриває те, що дошка закрилась. */
  runner: ScriptRunner;
  /** Завдання коротко («3 + 2») — на записці, й повністю — голосом. */
  task: ReactNode;
  prompt: string;
  /** Завдання вже договорило «Napisz odpowiedź.»: дошка відкривається мовчки. */
  told: boolean;
  /** Назад до завдання, нічого не написавши. */
  onBack: () => void;
  /** Прочитано цифру. Чи правильна це відповідь, перевіряє завдання. */
  onAnswer: (answer: PadAnswer) => void;
  /** Двічі не вдалося розібрати. */
  onUnread: () => void;
}

/** «Napisz odpowiedź»: порожня дошка замість плиток — для цифри, яку дитина вже пише без підказки. Яка цифра правильна, на дошці ніде не видно;
 *  нерозбірливе й дзеркальне — не помилка в завданні. */
export function AnswerPad({ world, filled, plan, runner, task, prompt, told, onBack, onAnswer, onUnread }: AnswerPadProps) {
  const writer = useWriter(plan, runner);
  const { run, setMood, mirrored } = writer;
  const [listenPulse, setListenPulse] = useState(told);
  const unread = useRef(0);

  const instruct = (again: boolean) =>
    run(async ({ say, wait }) => {
      setListenPulse(false);
      setMood('talking');
      await wait(again ? 100 : 350);
      if (again) await say(prompt, { interrupt: true, keep: true });
      await say(WRITE_LINES.answer, { interrupt: !again });
      setMood('idle');
      setListenPulse(true);
    });

  useEffect(() => {
    if (told) setMood('idle');
    else instruct(false);
    // раз, коли дошка відкрилась; далі повторює «Posłuchaj»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = () => {
    const lines = writer.lines.current;
    const helped = mirrored.current;
    const { is, seen } = readDigit(lines, plan.digit);
    if (is === 'mirror' && !helped) {
      writer.flip();
    } else if (seen !== null || helped) {
      onAnswer({ digit: seen ?? plan.digit, lines, helped });
    } else if (unread.current > 0) {
      onUnread();
    } else {
      unread.current++;
      writer.wipe();
      run(async ({ say }) => {
        setMood('retry');
        sfx.play('retry');
        await say(`${WRITE_LINES.unread} ${WRITE_LINES.again}`, { interrupt: true });
        setMood('idle');
      });
    }
  };

  return (
    <WriteFrame
      world={world}
      filled={filled}
      writer={writer}
      hint={task}
      listenPulse={listenPulse}
      onListen={() => instruct(true)}
      leave="task"
      onLeave={onBack}
      onCheck={check}
    >
      {(top) => (
        <WriteBoard
          ref={writer.board}
          top={top}
          digit={plan.digit}
          help="alone"
          ink={writer.ink}
          calm={plan.calm}
          phase={writer.phase}
          label={LABELS.writeAnswer}
          touch={writer.touch}
          move={() => undefined}
          stroke={() => undefined}
          written={() => undefined}
          drawn={writer.draw}
          turned={writer.turned}
        />
      )}
    </WriteFrame>
  );
}
