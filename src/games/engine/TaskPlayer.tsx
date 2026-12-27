import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { MascotState } from '../../characters/poses';
import { AnswerTile } from '../../components/ui/AnswerTile';
import { IconButton } from '../../components/ui/IconButton';
import { NO_TAPS, tapStats, type TapStats } from '../../curriculum/adaptivity';
import type { Level } from '../../curriculum/types';
import { BUTTONS, FEEDBACK_LINES, GAME_TITLES, PRAISE } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { sfx } from '../../speech/sfx';
import { tts } from '../../speech/tts';
import { useScriptRunner } from '../../speech/useScript';
import { useTts } from '../../speech/useTts';
import type { AnswerEntry, TaskOutcome } from '../../store/types';
import { useWritePlan } from '../../writing/useWritePlan';
import { WriteStep } from '../../writing/WriteStep';
import { buildEntry, playMinutes } from './entry';
import { GameFrame } from './GameFrame';
import type { PlaceholderTask, PlannedTask } from './levelPlan';
import { INITIAL_TASK, canCheck, hintAvailable, taskOutcome, taskReducer, tileView, touchStopsScript } from './taskFlow';
import type { Assist, GameDef, TaskBase } from './types';
import { NO_ASSIST } from './types';
import styles from './TaskPlayer.module.css';

/** Наступне завдання — не раніше ніж через 1,2 с після правильної відповіді (BRIEF §7): голос і кісточка встигають. */
export const MIN_AFTER_CORRECT_MS = 1200;

export interface SolvedResult {
  outcome: TaskOutcome;
  /** Рядок історії відповідей; null для заглушки. */
  entry: AnswerEntry | null;
  /** Хвилини гри за завдання для лічильника «Minuty dziś». */
  minutes: number;
  /** Дотики за завдання — ознаки втоми (швидкі випадкові дотики, довга бездіяльність). */
  taps: TapStats;
}

export interface TaskPlayerProps {
  level: Level;
  planned: PlannedTask;
  /** Скільки кісточок уже отримано до цього завдання. */
  filled: number;
  /** Правильна відповідь: результат зберігається одразу, тож «Mapa», «назад» чи закрита гра посеред похвали кісточки не губить.
   *  Повернена функція веде далі — її викликано, коли похвала договорила. */
  onSolved: (result: SolvedResult) => () => void;
  onMap: () => void;
}

interface PlayProps extends Omit<TaskPlayerProps, 'planned'> {
  def: GameDef;
  instance: TaskBase;
  index: number;
}

/** Завдання (BRIEF §7 «Спільні правила»): інструкція голосом [+ вступний показ гри] → дитина діє → відповідь (плитка чи зібране на сцені) → «Gotowe» →
 *  правильно / 1-ша помилка («Spróbujmy jeszcze raz!») / 2-га помилка (Kubik показує «разом», дитина завершує сама). Голос і кісточка — за сценарієм.
 *  choice — відповіді-плитки в лотку; build — дитина збирає відповідь на сцені (сцена пише її через onRespond, лоток — місце для зон). */
function PlayTask({ level, def, instance, index, filled, onSolved, onMap }: PlayProps) {
  const speaking = useTts().speaking;
  const { run, stop } = useScriptRunner();
  const [state, dispatch] = useReducer(taskReducer, INITIAL_TASK);
  const [mood, setMood] = useState<MascotState>('talking');
  const [assist, setAssist] = useState<Assist>(NO_ASSIST);
  const [listenPulse, setListenPulse] = useState(false);
  const [replay, setReplay] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const startedAt = useRef(Date.now());
  /** Моменти дотиків (мс від початку завдання): лише для ознак утоми, на екрані нічого не відлічується. */
  const tapTimes = useRef<number[]>([]);
  /** Остання відповідь дитини (вибрана плитка чи зібране число): потрібна підказкам, навіть коли після помилки вибір скинуто. */
  const responseRef = useRef<number | null>(null);
  /** Вступний показ («Błysk!», автобус). Дотик до плитки його не обриває — інакше картка не відкрилась би чи відкрилась би назавжди,
   *  а «Gotowe» чекає, доки він хоч раз почнеться: до того дитина лише вгадувала б. */
  const intro = (def.hasIntro?.(instance) ?? true) ? def.intro : undefined;
  const show = useRef<'ahead' | 'on' | 'over'>('over');
  const [shown, setShown] = useState(intro === undefined);
  const answer = def.answer(instance);
  const answerKind = def.kindOf?.(instance) ?? def.kind;

  // Інструкція: голос читає завдання (+ вступний показ гри), «Posłuchaj» повторює її й пульсує, коли голос договорив. Один сценарій на раз —
  // відгук обриває інструкцію, а не перетинається з нею; перше речення дозвучує навіть під дотиками (keep).
  useEffect(() => {
    run(async ({ say, wait }) => {
      show.current = intro ? 'ahead' : 'over';
      setListenPulse(false);
      setAssist(NO_ASSIST);
      setMood('talking');
      await wait(replay === 0 ? 450 : 100);
      await say(def.prompt(instance), { interrupt: true, keep: true });
      if (intro) {
        show.current = 'on';
        setShown(true);
        setMood('idle');
        await intro(instance, { say, wait, setAssist });
        setAssist(NO_ASSIST);
        show.current = 'over';
      }
      setMood('idle');
      setListenPulse(true);
    });
  }, [replay, run, def, instance, intro]);

  useEffect(() => {
    const onDown = () => void tapTimes.current.push(Date.now() - startedAt.current);
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);

  const respond = useCallback((value: number | null, ready: boolean = value !== null) => {
    responseRef.current = value;
    dispatch({ type: 'respond', value: ready ? value : null });
  }, []);

  /** Обірвати інструкцію; показ, що саме тривав, теж закінчується (картка знову сорочкою догори). */
  const cutInstruction = () => {
    stop();
    show.current = 'over';
    setAssist(NO_ASSIST);
    setMood('idle');
  };

  const select = (value: number) => {
    if (state.phase !== 'play' || state.wrong.includes(value)) return;
    if (show.current === 'over') cutInstruction();
    responseRef.current = value;
    dispatch({ type: 'select', value });
    if (show.current !== 'ahead') void tts.speak(numberWords(value), { interrupt: true }); // «Patrz uważnie!» перед показом не перебиваємо
  };

  const check = () => {
    if (!shown || !canCheck(state) || state.selected === null) return;
    cutInstruction();
    const verdict = def.check(instance, state.selected);
    const event = { type: 'check', verdict } as const;
    const next = taskReducer(state, event);
    dispatch(event);

    if (verdict.ok) {
      const ms = Date.now() - startedAt.current;
      const result: SolvedResult = {
        outcome: taskOutcome(next),
        entry: buildEntry({ instance, level, state: next, answer: def.recordsAnswer === false ? null : answer, ms, now: new Date() }),
        minutes: playMinutes(ms),
        taps: tapStats(tapTimes.current, ms),
      };
      const advance = onSolved(result);
      run(async ({ say, wait }) => {
        setMood('correct');
        setCelebrating(true);
        sfx.play('correct');
        const t0 = performance.now();
        await say(def.praise(instance, PRAISE[index % PRAISE.length] ?? PRAISE[0]), { interrupt: true });
        const rest = MIN_AFTER_CORRECT_MS - (performance.now() - t0);
        if (rest > 0) await wait(rest);
        dispatch({ type: 'feedbackDone' });
        advance();
      });
      return;
    }

    if (next.last === 'wrong1') {
      run(async ({ say }) => {
        setMood('retry');
        sfx.play('retry');
        await say(verdict.almost ? FEEDBACK_LINES.almost : FEEDBACK_LINES.retry, { interrupt: true });
        dispatch({ type: 'feedbackDone' });
        setMood('idle');
      });
      return;
    }

    // 2-га помилка: Kubik показує розв'язок разом, правильну плитку підсвічено; дитина завершує сама й теж отримує кісточку
    run(async ({ say, wait }) => {
      setMood('together');
      sfx.play('retry');
      await say(FEEDBACK_LINES.together, { interrupt: true });
      await def.together(instance, { say, wait, setAssist }, { nth: state.hints, response: responseRef.current });
      setAssist(NO_ASSIST);
      dispatch({ type: 'feedbackDone' });
      setMood('pointing');
    });
  };

  // «Pomóż mi» (після першої помилки): «Patrz, pokażę ci.» і лише перший крок — відповідь дитина дає сама
  const help = () => {
    if (!hintAvailable(state) || state.phase !== 'play') return;
    const nth = state.hints + 1;
    cutInstruction();
    dispatch({ type: 'hint' });
    run(async ({ say, wait }) => {
      setMood('hint');
      await say(FEEDBACK_LINES.show, { interrupt: true });
      await def.hint(instance, { say, wait, setAssist }, { nth, response: responseRef.current });
      setAssist(NO_ASSIST);
      dispatch({ type: 'feedbackDone' });
      setMood('idle');
    });
  };

  const tray =
    answerKind === 'choice'
      ? def.tiles(instance).map((tile) => (
          <AnswerTile
            key={tile.value}
            value={tile.value}
            dots={tile.dots}
            state={tileView(state, tile.value, answer)}
            onClick={() => select(tile.value)} // під час відгуку дотик ігнорується в select; плитки не вимикаємо, щоб вони не тьмяніли (40 % — лише хибна)
          />
        ))
      : null;

  return (
    <GameFrame
      world={level.world}
      filled={filled + (celebrating ? 1 : 0)}
      arriving={celebrating ? filled : null}
      listenPulse={listenPulse}
      onMap={onMap}
      onListen={() => {
        // «Posłuchaj» повторює інструкцію лише коли дитина діє: відгук (кілька секунд) не обриваємо, інакше завдання зависло б у фазі feedback
        if (state.phase === 'play') setReplay((r) => r + 1);
      }}
      mascot={mood}
      speaking={speaking && mood !== 'correct'}
      bubble={def.bubble(instance)}
      hint={{ visible: hintAvailable(state), active: state.phase === 'feedback' && state.last === 'hint', onPress: help }}
      sceneLabel={def.sceneLabel(instance)}
      tray={tray}
      trayless={!tray?.length && !def.usesTray?.(instance)}
      check={{ enabled: shown && canCheck(state), onPress: check }}
    >
      {({ area, reserved, kind, tray: trayEl }) => (
        <def.Scene
          instance={instance}
          world={level.world}
          kind={kind}
          area={area}
          reserved={reserved}
          assist={assist}
          phase={state.phase}
          celebrating={celebrating}
          last={state.last}
          tray={trayEl}
          onRespond={answerKind === 'build' ? respond : undefined}
          onTouch={() => {
            // лише інструкцію: обірваний відгук чи підказка лишили б завдання у фазі feedback назавжди
            if (touchStopsScript(state) && show.current === 'over') cutInstruction();
          }}
        />
      )}
    </GameFrame>
  );
}

/** Заглушка для гри, якої ще немає (M10–M19): «Dalej» зараховує завдання без запису відповіді. Лише на час розробки. */
function PlaceholderTaskView({ level, task, filled, onSolved, onMap }: Omit<TaskPlayerProps, 'planned'> & { task: PlaceholderTask }) {
  return (
    <GameFrame
      world={level.world}
      filled={filled}
      arriving={null}
      listenPulse={false}
      onMap={onMap}
      onListen={() => undefined}
      mascot="idle"
      speaking={false}
      bubble={null}
      hint={{ visible: false, active: false, onPress: () => undefined }}
      sceneLabel={GAME_TITLES[task.game]}
      check={null}
    >
      {() => (
        <div className={styles.placeholder}>
          <p>Гру «{GAME_TITLES[task.game]}» ще не реалізовано (етапи M10–M19) — це тимчасова заглушка для розробки.</p>
          <IconButton
            icon="next"
            label={BUTTONS.next}
            size={88}
            onClick={() => onSolved({ outcome: 'first', entry: null, minutes: 0, taps: NO_TAPS })()}
          />
        </div>
      )}
    </GameFrame>
  );
}

/** Завдання, а за ним — дошка, коли після нього пишуть цифру (TaskSpec.write). Відповідь на той час уже збережено. */
export function TaskPlayer({ planned, onSolved, ...rest }: TaskPlayerProps) {
  const plan = useWritePlan(planned.write);
  const [next, setNext] = useState<{ advance: () => void } | null>(null);
  if (!planned.def) return <PlaceholderTaskView {...rest} onSolved={onSolved} task={planned.instance as PlaceholderTask} />;
  if (next && plan) return <WriteStep world={rest.level.world} filled={rest.filled + 1} plan={plan} onMap={rest.onMap} onDone={next.advance} />;
  const solved: typeof onSolved = (result) => {
    const advance = onSolved(result);
    return plan ? () => setNext({ advance }) : advance;
  };
  return <PlayTask {...rest} onSolved={solved} def={planned.def} instance={planned.instance} index={planned.index} />;
}
