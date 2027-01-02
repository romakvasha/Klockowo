import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { statistics } from '../app/statistics';
import { findLevel } from '../curriculum/levels';
import { fatigueSignal, nextEase } from '../curriculum/adaptivity';
import { adaptTask } from '../curriculum/adaptSpec';
import { canPlay, isLevelDone } from '../curriculum/progression';
import { chooseSwaps, levelSpecs, type LevelQueue } from '../curriculum/review';
import type { Level } from '../curriculum/types';
import { TASKS_PER_LEVEL, isLevelFinished, planTask, summarize, type PlannedTask } from '../games/engine/levelPlan';
import { freshSeed } from '../games/engine/rng';
import { sessionClock } from '../session/sessionClock';
import { TaskPlayer, type SolvedResult } from '../games/engine/TaskPlayer';
import { resolveGame } from '../games/registry';
import {
  appStore, dayKey, digitCost, selectActiveProfile, selectActiveProgress, useAppStore, type LevelRun, type ProfileProgress, type ShownTask, type TaskOutcome,
} from '../store';
import type { LevelCompleteState } from './levelComplete/state';
import stubStyles from './ScreenStub.module.css';

/** Рівень-заготовка (завдання ще не описано): на час розробки — повідомлення й повернення на стежку. */
function DraftLevel({ level }: { level: Level }) {
  return (
    <main className={stubStyles.stub}>
      <h1 className={stubStyles.title}>{level.id}</h1>
      <p className={stubStyles.note}>Рівень — заготовка: завдання з’являться в наступних етапах.</p>
      <Link className={stubStyles.link} to={`/world/${level.world}`}>
        Стежка
      </Link>
    </main>
  );
}

function LevelGame({ level }: { level: Level }) {
  const navigate = useNavigate();
  const progress = useAppStore(selectActiveProgress);
  const saveRun = useAppStore((s) => s.saveRun);
  const completeLevel = useAppStore((s) => s.completeLevel);
  const recordAnswer = useAppStore((s) => s.recordAnswer);
  const addPlayTime = useAppStore((s) => s.addPlayTime);
  const queueRetry = useAppStore((s) => s.queueRetry);
  const dropRetry = useAppStore((s) => s.dropRetry);
  const handwriting = useAppStore((s) => s.settings.handwriting);

  // Початковий стан знімаємо один раз: збережений забіг (зерно + результати + черга) продовжує рівень з того самого місця, інакше — новий забіг,
  // у слоти-повторення якого стають завдання з черги (curriculum/review): «разом» з інших рівнів і навички, яким час повторення
  const [init] = useState(() => {
    const run = progress.runs[level.id];
    const queue: LevelQueue = run
      ? { swaps: run.swaps, warmup: run.warmup }
      : chooseSwaps(level, progress, dayKey(new Date()), (spec) => resolveGame(spec.game) !== undefined);
    return {
      seed: run?.seed ?? freshSeed(),
      startedAt: run?.startedAt ?? new Date().toISOString(),
      results: [...(run?.results ?? [])] as TaskOutcome[],
      shown: [...(run?.shown ?? [])] as ShownTask[],
      ease: run?.ease ?? 0,
      resumed: run !== undefined,
      wasDone: isLevelDone(progress, level.id),
      queue,
      specs: levelSpecs(level, queue),
    };
  });
  const total = Math.min(init.specs.length, TASKS_PER_LEVEL);

  // Завдання планується, коли до нього доходить черга: з кроком складності навички на цей момент (curriculum/adaptSpec), полегшенням
  // після ознак утоми й пам'яттю про вже показані (`shown`), щоб не дати того самого ще раз. Показане завдання не змінюється, навіть коли відповідь зрушила крок.
  // Для завдання, після якого пишуть, серед однаково свіжих беремо те, чию цифру писали найменше (src/writing).
  const planAt = (index: number, { skills, writing }: ProfileProgress, ease: number, shown: readonly ShownTask[]): PlannedTask | undefined => {
    const spec = init.specs[index]?.spec;
    if (!spec) return undefined;
    const task = adaptTask(handwriting ? spec : { ...spec, write: undefined }, skills[spec.skill], ease, level.world);
    return planTask(level, init.seed, index, task, resolveGame, shown, (digit) => digitCost(writing, digit));
  };
  const [view, setView] = useState(() => ({
    results: init.results, shown: init.shown, ease: init.ease, planned: planAt(init.results.length, progress, init.ease, init.shown),
  }));
  const run = (results: TaskOutcome[], shown: ShownTask[], ease: number): LevelRun => ({ seed: init.seed, results, shown, ease, startedAt: init.startedAt, ...init.queue });

  const finish = (all: readonly TaskOutcome[]) => {
    // вже закритий забіг удруге не рахується (ефект монтування в режимі розробки React виконує двічі)
    if (selectActiveProgress(appStore.getState()).runs[level.id]) {
      completeLevel(level.id, summarize(all));
      statistics.levelDone(level.id);
    }
    const state: LevelCompleteState = { firstTime: !init.wasDone, together: all.includes('together') };
    navigate(`/done/${level.id}`, { replace: true, state });
  };

  // новий забіг одразу зберігається (з першого завдання «Mapa» вже не губить рівень); завершений, але не закритий забіг закриваємо
  useEffect(() => {
    if (total === 0) return;
    sessionClock.touch(); // початок рівня — початок (чи продовження) сесії
    statistics.levelStarted(level.id);
    if (!init.resumed) saveRun(level.id, run([], [], 0));
    else if (isLevelFinished(init.results, total)) finish(init.results);
    // лише при монтуванні рівня
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (total === 0) return <DraftLevel level={level} />;
  const index = view.results.length;
  const planned = view.planned;
  if (!planned) return null;

  const solved = ({ outcome, entry, minutes, taps }: SolvedResult) => {
    if (entry) recordAnswer(entry);
    addPlayTime(minutes);
    // «разом» — схоже завдання повернеться в наступному рівні; завдання з черги, розв'язане без допомоги, з черги знімається
    const queued = init.specs[index];
    if (queued && outcome === 'together') queueRetry(queued.ref);
    else if (queued?.kind === 'retry') dropRetry(queued.ref);

    const next = [...view.results, outcome];
    const shown = planned.shown ? [...view.shown, planned.shown] : view.shown;
    // ознака втоми (3 помилки поспіль, випадкові дотики, довга бездіяльність) → наступне завдання легше; перерву пропонує сесія (M21)
    const fatigue = fatigueSignal(next, taps);
    const ease = nextEase(view.ease, outcome, fatigue);
    saveRun(level.id, run(next, shown, ease)); // і після шостого: хто пішов посеред похвали, той, повернувшись, одразу бачить «Koniec poziomu»
    if (isLevelFinished(next, total)) return () => finish(next);
    sessionClock.touch();
    if (fatigue) sessionClock.markFatigue(); // ознака втоми наближає «Czas na przerwę!» (curriculum/adaptivity + session)
    return () => {
      setView({ results: next, shown, ease, planned: planAt(next.length, selectActiveProgress(appStore.getState()), ease, shown) });
    };
  };

  return <TaskPlayer key={index} level={level} planned={planned} filled={index} onSolved={solved} onMap={() => navigate(`/world/${level.world}`)} />;
}

/** Ekran gry (BRIEF §6.7, §7): адреса /play/:levelId недовірена — невідомий рівень веде на мапу, недоступний (замок, ★ вимкнено) — на стежку світу. */
export function GameScreen() {
  const { levelId } = useParams();
  const profile = useAppStore(selectActiveProfile);
  const progress = useAppStore(selectActiveProgress);
  const extraTasks = useAppStore((s) => s.settings.extraTasks);

  if (!profile) return <Navigate to="/start" replace />;
  const level = levelId ? findLevel(levelId) : undefined;
  if (!level) return <Navigate to="/map" replace />;
  if (!canPlay(progress, level.id, { extraTasks })) return <Navigate to={`/world/${level.world}`} replace />;
  return <LevelGame key={level.id} level={level} />;
}
