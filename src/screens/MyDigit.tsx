import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { useViewport } from '../app/useViewport';
import { MascotStage } from '../characters/MascotStage';
import type { MascotState } from '../characters/poses';
import { BG_URL } from '../components/map/art';
import { Digits } from '../components/ui/Digits';
import { IconButton } from '../components/ui/IconButton';
import { cx } from '../components/ui/cx';
import { Backdrop } from '../components/world/Backdrop';
import { currentWorldId } from '../curriculum/progression';
import { frameKind } from '../games/engine/frameMath';
import { afterBreakPath, afterBreakState } from '../session/breakPlan';
import { BUTTONS, LABELS, WRITE_LINES } from '../speech/lines';
import { numberWords } from '../speech/numberWords';
import { sfx } from '../speech/sfx';
import { useScriptRunner } from '../speech/useScript';
import { useTts } from '../speech/useTts';
import { selectActiveProfile, selectActiveProgress, useAppStore } from '../store';
import { candidates, sameSample } from '../writing/album';
import { Crown } from '../writing/Crown';
import { isDigit, type Digit } from '../writing/strokes';
import { useWritePlan } from '../writing/useWritePlan';
import { WriteStep } from '../writing/WriteStep';
import { DigitSheet } from './digits/DigitSheet';
import styles from './digits/Digits.module.css';
import page from './rewards/Rewards.module.css';

/** Та сама дошка, що й у грі, — без завдання й кісточок: знайому цифру — сама, нову — по крапках. */
function WriteOne({ digit, onLeave, onDone }: { digit: Digit; onLeave: () => void; onDone: () => void }) {
  const plan = useWritePlan({ digits: [digit], target: 'alone' });
  const world = currentWorldId(useAppStore(selectActiveProgress));
  return plan && <WriteStep world={world === 'hub' ? 'w1' : world} filled={null} plan={plan} onLeave={onLeave} onDone={onDone} />;
}

/** Зразки однієї цифри: дотик — і вона в короні. З рівня (`next` у стані навігації) гра питає сама, і поруч — «Dalej»; з альбому — олівець: написати ще. */
function OneDigit({ digit }: { digit: Digit }) {
  const navigate = useNavigate();
  const state: unknown = useLocation().state;
  const asked = afterBreakPath(state) !== '/map';
  const speaking = useTts().speaking;
  const { width, height } = useViewport();
  const record = useAppStore(selectActiveProgress).writing.digits[digit];
  const crownDigit = useAppStore((s) => s.crownDigit);
  const all = candidates(record);
  const crown = record?.crown ?? null;
  const [writing, setWriting] = useState(all.length === 0);
  const [mood, setMood] = useState<MascotState>('talking');
  const [calls, setCalls] = useState(false);
  const { run } = useScriptRunner();

  /** «Siedem.» — і, поки корони немає чи з'явилась нова цифра, «Która cyfra jest najładniejsza?» */
  const ask = (choose: boolean) =>
    run(async ({ say, wait }) => {
      setMood('talking');
      await wait(350);
      if (!asked) await say(numberWords(digit), { interrupt: true });
      if (choose) await say(WRITE_LINES.best);
      setMood('idle');
    });
  useEffect(() => {
    if (!writing) ask(asked || (!crown && all.length > 1));
    // раз на відкриту сторінку: відразу або щойно цифру дописано
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writing]);

  const back = () => navigate('/digits');
  if (writing) {
    const first = all.length === 0;
    // перша цифра стає на своє місце в альбомі, до наступних повертаємось сюди — порівняти
    return <WriteOne digit={digit} onLeave={first ? back : () => setWriting(false)} onDone={first ? () => navigate('/digits', { replace: true }) : () => setWriting(false)} />;
  }

  return (
    <main className={cx(page.page, styles.digit)}>
      <Backdrop src={BG_URL('hub')} blur />
      <header className={cx(page.bar, styles.bar)}>
        {asked ? <IconButton icon="home" label={BUTTONS.map} onClick={() => navigate('/map')} /> : <IconButton icon="back" label={LABELS.writeBack} onClick={back} />}
        <h1 className={cx(page.title, styles.name)} aria-label={numberWords(digit)}>
          <Digits value={digit} />
        </h1>
        <IconButton icon="speaker" label={BUTTONS.listen} onClick={() => ask(all.length > 1)} />
      </header>
      <div className={styles.choices} data-count={all.length} role="group" aria-label={WRITE_LINES.best}>
        {all.map((sample, i) => {
          const crowned = crown !== null && sameSample(sample, crown);
          return (
            <button
              key={i}
              type="button"
              className={styles.card}
              data-owned="true"
              data-crowned={crowned}
              aria-pressed={crowned}
              aria-label={`${numberWords(digit)} ${i + 1}`}
              onClick={() => {
                crownDigit(digit, sample);
                sfx.play('correct');
                run(async ({ say }) => {
                  setMood('correct');
                  await say(WRITE_LINES.crown, { interrupt: true });
                  setMood('idle');
                  setCalls(true);
                });
              }}
            >
              <DigitSheet sample={sample} crowned={crowned} />
            </button>
          );
        })}
      </div>
      <footer className={styles.foot}>
        <MascotStage state={mood} bubble={<span className={styles.question}><Crown />?</span>} speaking={speaking && mood !== 'correct'} layout={frameKind(width, height) === 'phone' ? 'column' : 'row'} />
        {asked ? (
          <IconButton icon="next" size={88} label={BUTTONS.next} pulse={calls} onClick={() => navigate(afterBreakPath(state), { state: afterBreakState(state) })} />
        ) : (
          <IconButton icon="pencil" size={88} color="green" label={LABELS.writeMore} onClick={() => setWriting(true)} />
        )}
      </footer>
    </main>
  );
}

/** Одна цифра з альбому «Moje cyfry»: з-поміж своїх дитина сама вибирає найгарнішу, і та дістає корону. Адреса недовірена: не цифра — назад до альбому. */
export function MyDigit() {
  const { digit: raw } = useParams();
  const profile = useAppStore(selectActiveProfile);
  const on = useAppStore((s) => s.settings.handwriting);
  const digit = raw?.length === 1 ? Number(raw) : NaN;
  if (!profile) return <Navigate to="/start" replace />;
  if (!on) return <Navigate to="/album" replace />;
  return isDigit(digit) ? <OneDigit key={digit} digit={digit} /> : <Navigate to="/digits" replace />;
}
