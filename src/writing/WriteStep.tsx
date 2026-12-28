import { useEffect, useRef, useState } from 'react';
import type { WorldKey } from '../curriculum/types';
import { FEEDBACK_LINES, WRITE_LINES } from '../speech/lines';
import { sfx } from '../speech/sfx';
import { useScriptRunner } from '../speech/useScript';
import { helpLevel, isFree, isTraced, moreHelp, WRITE_HELPS, type WriteHelp } from './help';
import { readDigit } from './recognize';
import { pack, type Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import { useWriter } from './useWriter';
import { howToWrite, whatToWrite, writtenPraise } from './voice';
import { WriteCells } from './WriteCells';
import { WriteFrame } from './WriteFrame';
import { WriteModel } from './WriteModel';

/** Дописане радіє щонайменше стільки (як похвала завдання, BRIEF §7). */
const MIN_PRAISE_MS = 1200;
/** Дитина ще не торкнулася дошки: лапка показує шлях знову, мовчки, кілька разів. */
const REMIND = { after: 9000, times: 3 } as const;
/** Порожня дошка, і дитина довго не починає: з'являється місце початку. */
const HELP_AFTER = 14_000;
/** Лапка показала десятки — за стільки мс показує й одиниці. */
const SHOW_NEXT = 3200;
/** «Бульки» дорогою вгору: стільки на всю цифру. */
const NOTES = 9;

export interface WriteStepProps {
  world: WorldKey;
  /** Кісточки разом із тією, яку щойно дала відповідь; null — цифру пишуть з альбому «Moje cyfry». */
  filled: number | null;
  plan: WritePlan;
  /** Ліва кнопка: з рівня — на мапу, з альбому — назад до нього. */
  onLeave: () => void;
  /** Усе дописано й похвалено. */
  onDone: () => void;
}

/** «A teraz napisz cyfrę…» (задум власника 2026-12-27): дитина порахувала й відповіла, а тепер пише це число пальцем — по готовій формі, по крапках,
 *  далі від місця початку й зовсім сама; двоцифрове — у двох клітинках. По формі й по крапках помилитися не можна: лапка чекає, доки палець
 *  повернеться на шлях. Написане вільно читає упізнавач: що вийшло — лишається, а де ні — допомоги стає більше, і по крапках цифра виходить
 *  завжди. Кісточку вже дано, писання її не забирає. */
export function WriteStep({ world, filled, plan, onLeave, onDone }: WriteStepProps) {
  // щойно цифру записано, план у прогресі вже про наступний раз — ця дошка лишається своєю
  const [{ digits, started, demo, calm }] = useState(plan);
  const [helps, setHelps] = useState(() => digits.map(() => plan.help));
  const [listenPulse, setListenPulse] = useState(false);
  const writer = useWriter(plan, useScriptRunner());
  const { run, setMood, cells, done } = writer;
  /** Найбільша допомога на дошці: у всіх недописаних клітинках вона однакова. */
  const help = WRITE_HELPS[Math.min(...helps.map(helpLevel))]!;
  const since = useRef(Date.now());
  const misses = useRef(0);
  const note = useRef(0);

  /** first, again — «A teraz napisz cyfrę siedem.»; miss — «Spróbujmy jeszcze raz!»; next — десятки дописано, черга одиниць. Лапка показує шлях,
   *  поки голос каже, як писати; дотик до дошки обриває решту. */
  const instruct = (why: 'first' | 'again' | 'miss' | 'next', how: WriteHelp) =>
    run(async ({ say, wait }) => {
      /** По крапках — лише в клітинці, до якої дійшла черга; вільно — в кожній, де ще порожньо. */
      const show = async () => {
        const empty = cells.filter((cell) => !cell.done && cell.lines.length === 0).slice(0, isTraced(how) ? 1 : undefined);
        for (const [i, { board }] of empty.entries()) {
          if (i > 0) await wait(SHOW_NEXT);
          board?.show();
        }
      };
      const tell = async (step: WriteHelp, showing: boolean) => {
        const line = howToWrite(step);
        await Promise.all([showing ? show() : null, line ? say(line) : null]);
      };
      const places = async () => {
        if (isFree(how) && cells.filter((cell) => !cell.done).length > 1) await say(WRITE_LINES.tens);
      };

      setListenPulse(false);
      if (why === 'miss') {
        setMood('retry');
        sfx.play('retry');
        await say(FEEDBACK_LINES.retry, { interrupt: true });
        setMood('talking');
        await places();
      } else if (why !== 'next') {
        setMood('talking');
        await wait(why === 'first' ? 350 : 100);
        for (const [i, line] of whatToWrite(digits).entries()) await say(line, i === 0 ? { interrupt: true, keep: true } : undefined);
        await places();
      }
      if (how === 'alone') {
        setMood('idle');
        setListenPulse(true);
        await wait(HELP_AFTER);
        if (cells.some((cell) => cell.lines.length > 0)) return;
        setHelps(digits.map(() => 'start'));
        setMood('talking');
        await wait(50); // дошка вже нова
        await tell('start', true);
      } else if (why === 'next') {
        await wait(50);
        if (demo) await show();
      } else await tell(how, demo || why !== 'first');
      setMood('idle');
      setListenPulse(true);
      for (let i = 0; i < REMIND.times; i++) {
        await wait(REMIND.after);
        await show();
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

  /** Цифру дописано: вона лишається й радіє. */
  const keep = (at: number, lines: readonly Line[], how: WriteHelp) => {
    const now = Date.now();
    writer.finish(at);
    plan.onWritten({ digit: digits[at]!, started, done: how, ink: writer.ink, lines: pack(lines), ms: now - since.current });
    since.current = now;
    note.current = 0;
  };

  const praise = () => {
    writer.setPhase('over');
    run(async ({ say, wait }) => {
      setMood('correct');
      sfx.play('correct');
      const t0 = performance.now();
      await say(writtenPraise(digits), { interrupt: true });
      const rest = MIN_PRAISE_MS - (performance.now() - t0);
      if (rest > 0) await wait(rest);
      onDone();
    });
  };

  /** По формі чи по крапках: лапка дійшла до кінця цифри. */
  const written = (at: number, lines: readonly Line[]) => {
    keep(at, lines, helps[at]!);
    if (digits.every((_, i) => i === at || done[i])) {
      praise();
      return;
    }
    sfx.play('tap');
    instruct('next', helps[at]!);
  };

  const check = () => {
    const reads = digits.map((digit, at) => (done[at] ? 'ok' : readDigit(cells[at]!.lines, digit).is));
    reads.forEach((is, at) => {
      if (is === 'ok' && !done[at]) keep(at, cells[at]!.lines, cells[at]!.mirrored ? 'dots' : helps[at]!); // поверх блідої — це ще не «сам»
    });
    const left = digits.flatMap((_, at) => (reads[at] === 'ok' ? [] : [at]));
    if (left.length === 0) {
      praise();
      return;
    }
    misses.current++;
    const mirror = left.find((at) => reads[at] === 'mirror' && !cells[at]!.mirrored);
    if (mirror !== undefined) {
      writer.flip(mirror);
      return;
    }
    const more = moreHelp(help, misses.current);
    left.forEach(writer.wipe);
    setHelps(helps.map((old, at) => (left.includes(at) ? more : old)));
    instruct('miss', more);
  };

  return (
    <WriteFrame
      world={world}
      filled={filled}
      writer={writer}
      hint={help === 'alone' && digits.every((digit) => digit === 0) ? null : <WriteModel digits={digits} help={help} />}
      listenPulse={listenPulse}
      onListen={() => instruct('again', help)}
      leave={filled === null ? 'task' : 'map'}
      onLeave={onLeave}
      onCheck={isFree(help) ? check : null}
    >
      {(top) => (
        <WriteCells
          writer={writer}
          digits={digits}
          helps={helps}
          calm={calm}
          top={top}
          label={whatToWrite(digits).join(' ')}
          move={move}
          stroke={() => sfx.play('tap')}
          written={written}
        />
      )}
    </WriteFrame>
  );
}
