import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorldKey } from '../curriculum/types';
import { LABELS, WRITE_LINES } from '../speech/lines';
import { sfx } from '../speech/sfx';
import type { ScriptRunner } from '../speech/useScript';
import { readDigit } from './recognize';
import type { Digit, Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import { useWriter } from './useWriter';
import { WriteCells } from './WriteCells';
import { WriteFrame } from './WriteFrame';

/** Прочитане в одній клітинці. */
export interface PadDigit {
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
  /** Завдання вже договорило «Napisz odpowiedź.»: вдруге дошка цього не просить. */
  told: boolean;
  /** Назад до завдання, нічого не написавши. */
  onBack: () => void;
  /** Прочитано всі цифри зліва направо. Чи правильна це відповідь, перевіряє завдання. */
  onAnswer: (digits: readonly PadDigit[]) => void;
  /** Двічі не вдалося розібрати. */
  onUnread: () => void;
}

/** «Napisz odpowiedź»: порожня дошка замість плиток — для числа, цифри якого дитина вже пише без підказки. Що правильно, на дошці ніде не видно;
 *  нерозбірливе й дзеркальне — не помилка в завданні. */
export function AnswerPad({ world, filled, plan, runner, task, prompt, told, onBack, onAnswer, onUnread }: AnswerPadProps) {
  const writer = useWriter(plan, runner);
  const { run, setMood, cells } = writer;
  const two = plan.digits.length > 1;
  const silent = told && !two;
  const [listenPulse, setListenPulse] = useState(silent);
  const unread = useRef(0);

  const instruct = (again: boolean) =>
    run(async ({ say, wait }) => {
      setListenPulse(false);
      setMood('talking');
      await wait(again ? 100 : 350);
      if (again) await say(prompt, { interrupt: true, keep: true });
      if (again || !told) await say(WRITE_LINES.answer, { interrupt: !again });
      if (two) await say(WRITE_LINES.tens);
      setMood('idle');
      setListenPulse(true);
    });

  useEffect(() => {
    if (silent) setMood('idle');
    else instruct(false);
    // раз, коли дошка відкрилась; далі повторює «Posłuchaj»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const check = () => {
    const reads = plan.digits.map((digit, at) => readDigit(cells[at]!.lines, digit));
    const mirror = reads.findIndex(({ is }, at) => is === 'mirror' && !cells[at]!.mirrored);
    const lost = reads.flatMap(({ seen }, at) => (seen === null && !cells[at]!.mirrored ? [at] : []));
    if (mirror >= 0) {
      writer.flip(mirror);
    } else if (lost.length === 0) {
      onAnswer(reads.map(({ seen }, at) => ({ digit: seen ?? plan.digits[at]!, lines: cells[at]!.lines, helped: cells[at]!.mirrored })));
    } else if (unread.current > 0) {
      onUnread();
    } else {
      unread.current++;
      lost.forEach(writer.wipe);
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
      {(top) => <WriteCells writer={writer} digits={plan.digits} helps={plan.digits.map(() => 'alone')} calm={plan.calm} top={top} label={LABELS.writeAnswer} />}
    </WriteFrame>
  );
}
