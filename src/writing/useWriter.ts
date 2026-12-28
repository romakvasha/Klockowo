// Спільне для обох дошок — «A teraz napisz…» після відповіді (WriteStep) і «Napisz odpowiedź» замість плиток (AnswerPad): клітинки (по одній на цифру
// числа), «фарба», намальоване від руки, гумка й цифра, написана дзеркально. Що робити з написаним, вирішує кожна дошка сама.
import { useRef, useState } from 'react';
import type { MascotState } from '../characters/poses';
import { WRITE_LINES } from '../speech/lines';
import { sfx } from '../speech/sfx';
import type { ScriptRunner } from '../speech/useScript';
import type { Ink } from './ink';
import { SURE } from './sheet';
import type { Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import type { BoardHandle } from './WriteBoard';

/** write — дитина пише; busy — дошка не слухає: гра перегортає цифру чи черга ще не її; over — дописано. */
export type WritePhase = 'write' | 'busy' | 'over';

interface Cell {
  board: BoardHandle | null;
  /** Вільне письмо: усе, що зараз у клітинці. */
  lines: readonly Line[];
  /** Цифру вже раз перегорнуто: далі її пишуть поверх блідої. */
  mirrored: boolean;
  /** Те саме, що в `done` нижче, — для сценаріїв, які бачать стан свого запуску. */
  done: boolean;
}

const put = (list: readonly boolean[], at: number, value: boolean): boolean[] => list.map((old, i) => (i === at ? value : old));

export function useWriter(plan: Pick<WritePlan, 'digits' | 'ink' | 'onInk'>, { run, stop }: ScriptRunner) {
  const [cells] = useState(() => plan.digits.map((): Cell => ({ board: null, lines: [], mirrored: false, done: false })));
  /** У клітинці щось намальовано; цифру в ній дописано. */
  const [drawn, setDrawn] = useState(() => cells.map(() => false));
  const [done, setDone] = useState(() => cells.map(() => false));
  /** Де писали востаннє: гумка починає звідти. */
  const recent = useRef(0);
  const [ink, setInk] = useState(plan.ink);
  const [phase, setPhase] = useState<WritePhase>('write');
  const [mood, setMood] = useState<MascotState>('talking');

  const blank = (at: number) => {
    cells[at]!.lines = [];
    setDrawn((old) => put(old, at, false));
  };
  const wipe = (at: number) => {
    cells[at]!.board?.wipe();
    blank(at);
  };

  return {
    run, cells, drawn, done, ink, phase, setPhase, mood, setMood, wipe,
    /** Палець саме веде лінію в котрійсь клітинці. */
    writing: () => cells.some(({ board }) => board?.writing()),
    changeInk: (next: Ink) => {
      setInk(next);
      plan.onInk(next);
    },
    draw: (at: number, lines: readonly Line[]) => {
      cells[at]!.lines = lines;
      recent.current = at;
      const some = lines.length > 0; // порожньо — лінія перейшла в сусідню клітинку
      setDrawn((old) => (old[at] === some ? old : put(old, at, some)));
      if (cells.length < 2 || (cells[at]!.board?.reach() ?? 0) < SURE) return;
      cells.forEach((other, i) => {
        const left = i === at ? null : other.board?.rest(); // у сусідній клітинці лежить долоня
        if (!left) return;
        other.lines = left;
        if (left.length === 0) setDrawn((old) => (old[i] ? put(old, i, false) : old));
      });
    },
    /** Палець торкнувся дошки: інструкція більше не потрібна. */
    touch: () => {
      stop();
      setMood('idle');
    },
    /** Гумка: стирає те, що писали востаннє, наступний дотик — решту. */
    erase: () => {
      const at = drawn[recent.current] && !done[recent.current] ? recent.current : drawn.findIndex((is, i) => is && !done[i]);
      if (at >= 0) wipe(at);
    },
    /** Цифру в клітинці дописано. */
    finish: (at: number) => {
      cells[at]!.done = true;
      setDone((old) => put(old, at, true));
    },
    /** «Ta cyfra patrzy w drugą stronę. Hop, odwracamy!»: цифра на очах стає, як слід. Це не помилка — усі діти так пишуть. */
    flip: (at: number) => {
      cells[at]!.mirrored = true;
      setPhase('busy');
      run(async ({ say }) => {
        setMood('talking');
        await say(WRITE_LINES.mirror, { interrupt: true });
        sfx.play('whoosh');
        cells[at]!.board?.turn();
        await say(WRITE_LINES.flip);
      });
    },
    /** Перегорнуто: під рукою бліда цифра. «Napisz ją jeszcze raz.» */
    turned: (at: number) => {
      blank(at);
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
