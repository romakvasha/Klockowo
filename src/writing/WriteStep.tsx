import { useEffect, useRef, useState } from 'react';
import { Digits } from '../components/ui/Digits';
import { Dots } from '../components/ui/Dots';
import type { WorldKey } from '../curriculum/types';
import { DIGIT_PRAISE, FEEDBACK_LINES, writeDigit } from '../speech/lines';
import { sfx } from '../speech/sfx';
import { useScriptRunner } from '../speech/useScript';
import { isFree, moreHelp, type WriteHelp } from './help';
import { readDigit } from './recognize';
import { pack, type Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import { useWriter } from './useWriter';
import { howToWrite } from './voice';
import { WriteBoard } from './WriteBoard';
import { WriteFrame } from './WriteFrame';
import styles from './WriteStep.module.css';

/** Дописана цифра радіє щонайменше стільки (як похвала завдання, BRIEF §7). */
const MIN_PRAISE_MS = 1200;
/** Дитина ще не торкнулася дошки: лапка показує шлях знову, мовчки, кілька разів. */
const REMIND = { after: 9000, times: 3 } as const;
/** Порожня дошка, і дитина довго не починає: з'являється місце початку. */
const HELP_AFTER = 14_000;
/** «Бульки» дорогою вгору: стільки на всю цифру. */
const NOTES = 9;

export interface WriteStepProps {
  world: WorldKey;
  /** Кісточки разом із тією, яку щойно дала відповідь. */
  filled: number;
  plan: WritePlan;
  onMap: () => void;
  /** Цифру дописано й похвалено. */
  onDone: () => void;
}

/** «A teraz napisz cyfrę…» (задум власника 2026-12-27): дитина порахувала й відповіла, а тепер пише цю цифру пальцем — по готовій формі, по крапках,
 *  далі від місця початку й зовсім сама. По формі й по крапках помилитися не можна: лапка чекає, доки палець повернеться на шлях. Написане вільно
 *  читає упізнавач; не вийшло — допомоги стає більше, а по крапках цифра виходить завжди. Кісточку вже дано, писання її не забирає. */
export function WriteStep({ world, filled, plan, onMap, onDone }: WriteStepProps) {
  // щойно цифру записано, план у прогресі вже про наступний раз — ця дошка лишається своєю
  const [{ digit, started, demo, calm }] = useState(plan);
  const [help, setHelp] = useState(plan.help);
  const [listenPulse, setListenPulse] = useState(false);
  const writer = useWriter(plan, useScriptRunner());
  const { run, setMood, phase } = writer;
  const startedAt = useRef(Date.now());
  const misses = useRef(0);
  const note = useRef(0);

  /** first, again — «A teraz napisz cyfrę siedem.»; miss — «Spróbujmy jeszcze raz!». Лапка показує шлях, поки голос каже, як писати;
   *  дотик до дошки обриває решту. */
  const instruct = (why: 'first' | 'again' | 'miss', how: WriteHelp) =>
    run(async ({ say, wait }) => {
      const show = () => writer.board.current?.show();
      const tell = async (step: WriteHelp, showing: boolean) => {
        if (showing) show();
        const line = howToWrite(step);
        if (line) await say(line);
      };
      setListenPulse(false);
      if (why === 'miss') {
        setMood('retry');
        sfx.play('retry');
        await say(FEEDBACK_LINES.retry, { interrupt: true });
        setMood('talking');
      } else {
        setMood('talking');
        await wait(why === 'first' ? 350 : 100);
        await say(writeDigit(digit), { interrupt: true, keep: true });
      }
      if (how === 'alone') {
        setMood('idle');
        setListenPulse(true);
        await wait(HELP_AFTER);
        if (writer.lines.current.length > 0) return;
        setHelp('start');
        setMood('talking');
        await wait(50); // дошка вже нова
        await tell('start', true);
      } else await tell(how, demo || why !== 'first');
      setMood('idle');
      setListenPulse(true);
      for (let i = 0; i < REMIND.times; i++) {
        await wait(REMIND.after);
        if (writer.lines.current.length === 0) show();
      }
    });

  useEffect(() => {
    instruct('first', help);
    // інструкція — раз, коли дошка відкрилась; далі її повторює «Posłuchaj»
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (share: number) => {
    const at = Math.floor(share * NOTES);
    if (at <= note.current) return;
    note.current = at;
    sfx.play('pop', { pitch: at });
  };

  const written = (lines: readonly Line[], done: WriteHelp) => {
    writer.setPhase('over');
    plan.onWritten({ digit, started, done, ink: writer.ink, lines: pack(lines), ms: Date.now() - startedAt.current });
    run(async ({ say, wait }) => {
      setMood('correct');
      sfx.play('correct');
      const t0 = performance.now();
      await say(DIGIT_PRAISE[digit], { interrupt: true });
      const rest = MIN_PRAISE_MS - (performance.now() - t0);
      if (rest > 0) await wait(rest);
      onDone();
    });
  };

  const check = () => {
    const { is } = readDigit(writer.lines.current, digit);
    const { mirrored } = writer;
    if (is === 'ok') {
      written(writer.lines.current, mirrored.current ? 'dots' : help); // поверх блідої — це ще не «сам»
      return;
    }
    misses.current++;
    if (is === 'mirror' && !mirrored.current) {
      writer.flip();
      return;
    }
    const more = moreHelp(help, misses.current);
    writer.wipe();
    setHelp(more);
    note.current = 0;
    instruct('miss', more);
  };

  return (
    <WriteFrame
      world={world}
      filled={filled}
      writer={writer}
      hint={
        (help !== 'alone' || digit > 0) && ( // без підказки — лише стільки крапок, скільки цифра означає
          <span className={styles.model}>
            {help !== 'alone' && <Digits value={digit} className={styles.digit} />}
            {digit > 0 && <Dots count={digit} unit="var(--dot-unit)" />}
          </span>
        )
      }
      listenPulse={listenPulse}
      onListen={() => instruct('again', help)}
      leave="map"
      onLeave={onMap}
      onCheck={isFree(help) ? check : null}
    >
      {(top) => (
        <WriteBoard
          ref={writer.board}
          top={top}
          digit={digit}
          help={help}
          ink={writer.ink}
          calm={calm}
          phase={phase}
          label={writeDigit(digit)}
          touch={writer.touch}
          move={move}
          stroke={() => sfx.play('tap')}
          written={(lines) => written(lines, help)}
          drawn={writer.draw}
          turned={writer.turned}
        />
      )}
    </WriteFrame>
  );
}
