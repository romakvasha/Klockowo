// Спільне для обох дошок — «A teraz napisz cyfrę…» після відповіді (WriteStep) і «Napisz odpowiedź» замість плиток (AnswerPad): «фарба»,
// намальоване від руки, гумка й цифра, написана дзеркально. Що робити з написаним, вирішує кожна дошка сама.
import { useRef, useState } from 'react';
import type { MascotState } from '../characters/poses';
import { WRITE_LINES } from '../speech/lines';
import { sfx } from '../speech/sfx';
import type { ScriptRunner } from '../speech/useScript';
import type { Ink } from './ink';
import type { Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import type { BoardHandle } from './WriteBoard';

/** write — дитина пише; busy — гра перегортає цифру, дошка не слухає; over — дописано. */
export type WritePhase = 'write' | 'busy' | 'over';

export function useWriter(plan: Pick<WritePlan, 'ink' | 'onInk'>, { run, stop }: ScriptRunner) {
  const board = useRef<BoardHandle>(null);
  /** Вільне письмо: усе, що зараз на дошці. */
  const lines = useRef<readonly Line[]>([]);
  const [drawn, setDrawn] = useState(false);
  const [ink, setInk] = useState(plan.ink);
  const [phase, setPhase] = useState<WritePhase>('write');
  const [mood, setMood] = useState<MascotState>('talking');
  /** Цифру вже раз перегорнуто: далі її пишуть поверх блідої. */
  const mirrored = useRef(false);

  const blank = () => {
    lines.current = [];
    setDrawn(false);
  };

  return {
    run, board, lines, drawn, ink, phase, setPhase, mood, setMood, mirrored,
    changeInk: (next: Ink) => {
      setInk(next);
      plan.onInk(next);
    },
    draw: (next: readonly Line[]) => {
      lines.current = next;
      setDrawn(true);
    },
    /** Палець торкнувся дошки: інструкція більше не потрібна. */
    touch: () => {
      stop();
      setMood('idle');
    },
    wipe: () => {
      board.current?.wipe();
      blank();
    },
    /** «Ta cyfra patrzy w drugą stronę. Hop, odwracamy!»: цифра на очах стає, як слід. Це не помилка — усі діти так пишуть. */
    flip: () => {
      mirrored.current = true;
      setPhase('busy');
      run(async ({ say }) => {
        setMood('talking');
        await say(WRITE_LINES.mirror, { interrupt: true });
        sfx.play('whoosh');
        board.current?.turn();
        await say(WRITE_LINES.flip);
      });
    },
    /** Перегорнуто: під рукою бліда цифра. «Napisz ją jeszcze raz.» */
    turned: () => {
      blank();
      setPhase('write');
      run(async ({ say }) => {
        setMood('talking');
        await say(WRITE_LINES.again);
        setMood('idle');
      });
    },
  };
}

export type Writer = ReturnType<typeof useWriter>;
