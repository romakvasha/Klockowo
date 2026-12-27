import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { WORLD_KEYS } from '../../curriculum/worlds';
import { WRITE_HELPS, type WriteHelp } from '../../writing/help';
import { INKS, isInk, type Ink } from '../../writing/ink';
import { DIGITS, isDigit, type Digit } from '../../writing/strokes';
import type { WritePlan } from '../../writing/useWritePlan';
import { WriteStep } from '../../writing/WriteStep';
import styles from '../games/Games.module.css';

const one = <T extends string>(all: readonly T[], value: string | null): T => all.find((v) => v === value) ?? all[0]!;

/** /#/dev/writing?digit=7&help=dots&ink=chalk&world=w1&panel=0 — дошка «A teraz napisz cyfrę…» сама по собі: будь-яка цифра, допомога, «фарба» і світ.
 *  Без прогресу й профілю; дописану цифру змінює наступна. `panel=0` ховає панель вибору. */
export function WritingPage() {
  const [params, setParams] = useSearchParams();
  const wanted = Number(params.get('digit') ?? 7);
  const digit: Digit = isDigit(wanted) ? wanted : 7;
  const help = one(WRITE_HELPS, params.get('help'));
  const world = one(WORLD_KEYS, params.get('world'));
  const inkParam = params.get('ink');
  const ink: Ink = isInk(inkParam) ? inkParam : INKS[0];
  const [round, setRound] = useState(0);

  const set = (patch: Record<string, string>) => {
    const copy = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) copy.set(k, v);
    setParams(copy, { replace: true });
    setRound((n) => n + 1);
  };
  const plan: WritePlan = { digit, help, started: help, demo: help !== 'alone', ink, calm: false, onInk: () => undefined, onWritten: () => undefined };
  const pick = (name: string, values: readonly (string | number)[], value: string | number) => (
    <select value={value} onChange={(e) => set({ [name]: e.target.value })} aria-label={name}>
      {values.map((v) => <option key={v} value={v}>{v}</option>)}
    </select>
  );

  return (
    <>
      <WriteStep
        key={`${digit}-${help}-${world}-${round}`}
        world={world}
        filled={1}
        plan={plan}
        onMap={() => window.location.assign('#/dev')}
        onDone={() => set({ digit: String((digit + 1) % 10) })}
      />
      {params.get('panel') !== '0' && (
        <aside className={styles.panel}>
          <Link to="/dev" className={styles.link}>← Dev</Link>
          {pick('digit', DIGITS, digit)}
          {pick('help', WRITE_HELPS satisfies readonly WriteHelp[], help)}
          {pick('ink', INKS, ink)}
          {pick('world', WORLD_KEYS, world)}
        </aside>
      )}
    </>
  );
}
