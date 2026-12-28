import { useState } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { NO_TAPS, type TapStats } from '../../curriculum/adaptivity';
import type { Level } from '../../curriculum/types';
import { BUTTONS, GAME_TITLES } from '../../speech/lines';
import type { AnswerEntry, TaskOutcome } from '../../store/types';
import type { WriteHelp } from '../../writing/help';
import { useWritePlan } from '../../writing/useWritePlan';
import { WriteStep } from '../../writing/WriteStep';
import { GameFrame } from './GameFrame';
import type { PlaceholderTask, PlannedTask } from './levelPlan';
import { PlayTask, type PlayTaskProps } from './PlayTask';
import styles from './TaskPlayer.module.css';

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

/** Завдання, а за ним — дошка, коли після нього пишуть цифру (TaskSpec.write). Відповідь на той час уже збережено; якщо цифру написано
 *  замість плитки, вдруге її не пишуть. */
export function TaskPlayer({ planned, onSolved, ...rest }: TaskPlayerProps) {
  const plan = useWritePlan(planned.write);
  const [board, setBoard] = useState<{ help: WriteHelp; advance: () => void } | null>(null);
  if (!planned.def) return <PlaceholderTaskView {...rest} onSolved={onSolved} task={planned.instance as PlaceholderTask} />;
  if (board && plan) {
    return <WriteStep world={rest.level.world} filled={rest.filled + 1} plan={{ ...plan, help: board.help, demo: plan.demo || board.help !== plan.help }} onLeave={rest.onMap} onDone={board.advance} />;
  }
  const solved: PlayTaskProps['onSolved'] = (result, write) => {
    const advance = onSolved(result);
    return plan && write !== 'done' ? () => setBoard({ help: write ?? plan.help, advance }) : advance;
  };
  return <PlayTask {...rest} onSolved={solved} def={planned.def} instance={planned.instance} index={planned.index} plan={plan} />;
}
