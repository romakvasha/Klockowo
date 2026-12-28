import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { MascotState } from '../../characters/poses';
import { AnswerTile } from '../../components/ui/AnswerTile';
import { tapStats } from '../../curriculum/adaptivity';
import type { Level } from '../../curriculum/types';
import { FEEDBACK_LINES, PRAISE, WRITE_LINES } from '../../speech/lines';
import { numberWords } from '../../speech/numberWords';
import { sfx } from '../../speech/sfx';
import { tts } from '../../speech/tts';
import { useScriptRunner } from '../../speech/useScript';
import { useTts } from '../../speech/useTts';
import { AnswerPad, type PadAnswer } from '../../writing/AnswerPad';
import type { WriteHelp } from '../../writing/help';
import { SlateTile } from '../../writing/SlateTile';
import { pack, type Line } from '../../writing/strokes';
import type { WritePlan } from '../../writing/useWritePlan';
import { writesAnswer } from '../../writing/written';
import { buildEntry, playMinutes } from './entry';
import { GameFrame } from './GameFrame';
import { INITIAL_TASK, canCheck, hintAvailable, taskOutcome, taskReducer, tileView, touchStopsScript } from './taskFlow';
import type { SolvedResult } from './TaskPlayer';
import type { Assist, GameDef, TaskBase } from './types';
import { NO_ASSIST } from './types';
import styles from './TaskPlayer.module.css';

/** Наступне завдання — не раніше ніж через 1,2 с після правильної відповіді (BRIEF §7): голос і кісточка встигають. */
const MIN_AFTER_CORRECT_MS = 1200;

/** Дошка після відповіді: 'done' — цифру вже написано замість плитки; інакше — з якою допомогою її писати (undefined — як у плані). */
export type WriteNext = 'done' | WriteHelp | undefined;

export interface PlayTaskProps {
  level: Level;
  filled: number;
  def: GameDef;
  instance: TaskBase;
  index: number;
  /** Писання цифри в цьому завданні; null — не пишуть. */
  plan: WritePlan | null;
  onSolved: (result: SolvedResult, write: WriteNext) => () => void;
  onMap: () => void;
}

/** Завдання (BRIEF §7 «Спільні правила»): інструкція голосом [+ вступний показ гри] → дитина діє → відповідь (плитка чи зібране на сцені) → «Gotowe» →
 *  правильно / 1-ша помилка («Spróbujmy jeszcze raz!») / 2-га помилка (Kubik показує «разом», дитина завершує сама). Голос і кісточка — за сценарієм.
 *  choice — відповіді-плитки в лотку, а для цифри, яку дитина вже пише без підказки, — дощечка, на якій вона пише відповідь (src/writing);
 *  build — дитина збирає відповідь на сцені (сцена пише її через onRespond, лоток — місце для зон). */
export function PlayTask({ level, def, instance, index, filled, plan, onSolved, onMap }: PlayTaskProps) {
  const speaking = useTts().speaking;
  const runner = useScriptRunner();
  const { run, stop } = runner;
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

  /** Дощечка замість плиток. Плитки повертаються, коли Kubik показав розв'язок разом або написане двічі не вдалося розібрати. */
  const writes = plan !== null && writesAnswer(plan, def, instance);
  const [unread, setUnread] = useState(false);
  const [pad, setPad] = useState(false);
  const [drawing, setDrawing] = useState<readonly Line[]>([]);
  const slate = writes && !unread && !state.together;
  /** «Napisz odpowiedź.» уже прозвучало до кінця. */
  const told = useRef(false);
  const slateRef = useRef(slate);
  slateRef.current = slate;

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
      if (slateRef.current) {
        await say(WRITE_LINES.answer);
        told.current = true;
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

  /** Перевірити `value`: вибрану плитку, зібране на сцені чи щойно написане (`byHand`) — воно до стану потрапляє тут же. */
  const check = (value: number | null = state.selected, byHand = false) => {
    if (!shown || state.phase !== 'play' || value === null) return;
    cutInstruction();
    const verdict = def.check(instance, value);
    const events = [{ type: 'respond', value }, { type: 'check', verdict }] as const;
    const next = events.reduce(taskReducer, state);
    events.forEach(dispatch);
    responseRef.current = value;

    if (verdict.ok) {
      const ms = Date.now() - startedAt.current;
      const result: SolvedResult = {
        outcome: taskOutcome(next),
        entry: buildEntry({ instance, level, state: next, answer: def.recordsAnswer === false ? null : answer, ms, now: new Date() }),
        minutes: playMinutes(ms),
        taps: tapStats(tapTimes.current, ms),
      };
      // відповідь дали плиткою, хоч мали писати: цифру пишуть після неї, і вже з допомогою
      const advance = onSolved(result, byHand ? 'done' : writes ? (unread ? 'dots' : 'start') : undefined);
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

  const openPad = () => {
    if (state.phase !== 'play' || !shown) return;
    cutInstruction();
    setPad(true);
  };

  /** Написане прочитано. Правильна цифра — одразу похвала; іншу спершу називає голос, а «Gotowe» дитина натискає сама: раптом прочитано не те. */
  const wrote = ({ digit, lines, helped }: PadAnswer) => {
    setPad(false);
    setDrawing(lines);
    if (digit === answer) {
      plan?.onWritten({ digit, started: 'alone', done: helped ? 'dots' : 'alone', ink: plan.ink, lines: pack(lines), ms: 0 });
      check(digit, true);
      return;
    }
    cutInstruction();
    respond(digit);
    void tts.speak(numberWords(digit), { interrupt: true });
  };

  const pickInstead = () => {
    setPad(false);
    setUnread(true);
    respond(null);
    run(async ({ say }) => {
      setMood('pointing');
      await say(WRITE_LINES.pick, { interrupt: true });
    });
  };

  const tiles = () =>
    def.tiles(instance).map((tile) => (
      <AnswerTile
        key={tile.value}
        value={tile.value}
        dots={tile.dots}
        state={tileView(state, tile.value, answer)}
        onClick={() => select(tile.value)} // під час відгуку дотик ігнорується в select; плитки не вимикаємо, щоб вони не тьмяніли (40 % — лише хибна)
      />
    ));
  const written = state.selected === null ? null : { value: state.selected, lines: drawing };
  const tray =
    answerKind !== 'choice' ? null
    : slate && plan ? [<SlateTile key="slate" ink={plan.ink} written={written} correct={state.last === 'correct'} onClick={openPad} />]
    : tiles();

  return (
    <div className={styles.stack}>
      <div className={pad ? styles.under : undefined}>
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
          check={{ enabled: shown && canCheck(state), onPress: () => check() }}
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
      </div>
      {pad && plan && (
        <div className={styles.over}>
          <AnswerPad
            world={level.world}
            filled={filled}
            plan={plan}
            runner={runner}
            task={def.bubble(instance)}
            prompt={def.prompt(instance)}
            told={told.current}
            onBack={() => {
              setPad(false);
              cutInstruction();
              tts.cancel();
            }}
            onAnswer={wrote}
            onUnread={pickInstead}
          />
        </div>
      )}
    </div>
  );
}
