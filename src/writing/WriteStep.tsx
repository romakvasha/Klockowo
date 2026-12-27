import { useEffect, useRef, useState } from 'react';
import type { MascotState } from '../characters/poses';
import { Digits } from '../components/ui/Digits';
import { Dots } from '../components/ui/Dots';
import type { WorldKey } from '../curriculum/types';
import { GameFrame } from '../games/engine/GameFrame';
import { DIGIT_PRAISE, LABELS, writeDigit } from '../speech/lines';
import { sfx } from '../speech/sfx';
import { useScriptRunner } from '../speech/useScript';
import { useTts } from '../speech/useTts';
import { InkButton } from './InkButton';
import { pack, type Line } from './strokes';
import type { WritePlan } from './useWritePlan';
import { howToWrite } from './voice';
import { WriteBoard } from './WriteBoard';
import styles from './WriteStep.module.css';

/** Дописана цифра радіє щонайменше стільки (як похвала завдання, BRIEF §7). */
const MIN_PRAISE_MS = 1200;
/** Дитина ще не торкнулася дошки: лапка показує шлях знову, мовчки, кілька разів. */
const REMIND = { after: 9000, times: 3 } as const;
/** Телефон боком: смужка кісточок лежить на верхньому краї дошки, px. */
const BONES_STRIP = 24;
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

/** «A teraz napisz cyfrę…» (задум власника 2026-12-27): дитина порахувала й відповіла, а тепер пише цю цифру пальцем — по готовій формі чи по крапках.
 *  Помилитися тут не можна: лапка чекає, доки палець повернеться на шлях. Кісточку вже дано, писання її не забирає. */
export function WriteStep({ world, filled, plan, onMap, onDone }: WriteStepProps) {
  const speaking = useTts().speaking;
  const { run, stop } = useScriptRunner();
  // щойно цифру записано, план у прогресі вже про наступний раз — ця дошка лишається своєю
  const [{ digit, help, demo, calm }] = useState(plan);
  const [ink, setInk] = useState(plan.ink);
  const [mood, setMood] = useState<MascotState>('talking');
  const [listenPulse, setListenPulse] = useState(false);
  const [replay, setReplay] = useState(0);
  const [shows, setShows] = useState(0);
  const [over, setOver] = useState(false);
  const startedAt = useRef(Date.now());
  const note = useRef(0);

  // Інструкція: «A teraz napisz cyfrę siedem.» → лапка показує шлях, поки голос каже, як писати. Дотик до дошки обриває решту.
  useEffect(() => {
    run(async ({ say, wait }) => {
      const show = () => setShows((n) => n + 1);
      setListenPulse(false);
      setMood('talking');
      await wait(replay === 0 ? 350 : 100);
      await say(writeDigit(digit), { interrupt: true, keep: true });
      if (demo || replay > 0) show();
      await say(howToWrite(help));
      setMood('idle');
      setListenPulse(true);
      for (let i = 0; i < REMIND.times; i++) {
        await wait(REMIND.after);
        show();
      }
    });
  }, [replay, run, digit, help, demo]);

  const touch = () => {
    stop();
    setMood('idle');
  };

  const move = (share: number) => {
    const at = Math.floor(share * NOTES);
    if (at <= note.current) return;
    note.current = at;
    sfx.play('pop', { pitch: at });
  };

  const written = (lines: readonly Line[]) => {
    setOver(true);
    plan.onWritten({ digit, started: help, done: help, ink, lines: pack(lines), ms: Date.now() - startedAt.current });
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

  return (
    <GameFrame
      writing
      world={world}
      filled={filled}
      arriving={null}
      listenPulse={listenPulse}
      onMap={onMap}
      onListen={() => {
        if (!over) setReplay((n) => n + 1);
      }}
      mascot={mood}
      speaking={speaking && mood !== 'correct'}
      bubble={
        <span className={styles.model}>
          <Digits value={digit} className={styles.digit} />
          {digit > 0 && <Dots count={digit} unit="var(--dot-unit)" />}
        </span>
      }
      hint={{ visible: false, active: false, onPress: () => undefined }}
      sceneLabel={LABELS.writeBoard}
      tray={
        <InkButton
          ink={ink}
          onChange={(next) => {
            setInk(next);
            plan.onInk(next);
          }}
        />
      }
      check={null}
    >
      {({ kind }) => (
        <WriteBoard
          top={kind === 'phone' ? BONES_STRIP : 0}
          digit={digit}
          help={help}
          ink={ink}
          calm={calm}
          shows={shows}
          over={over}
          label={writeDigit(digit)}
          touch={touch}
          move={move}
          stroke={() => sfx.play('tap')}
          written={written}
          drawn={() => undefined}
        />
      )}
    </GameFrame>
  );
}
