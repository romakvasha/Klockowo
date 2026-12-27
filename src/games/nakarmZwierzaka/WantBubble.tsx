import { Digits } from '../../components/ui/Digits';
import { Dots } from '../../components/ui/Dots';
import { layoutDots } from '../../components/ui/dotsLayout';
import { SpeechBubble } from '../../components/ui/SpeechBubble';
import { cssVars } from '../../components/ui/cx';
import { numberWords } from '../../speech/numberWords';
import { BUBBLE_W, type WantPlace } from './layout';
import styles from './View.module.css';

export interface WantBubbleProps {
  /** Скільки просить тваринка. */
  n: number;
  place: WantPlace;
  /** Під цифрою — крапки (W1). */
  dots?: boolean;
}

/** Бульбашка тваринки з числом: рівно тієї ширини, яку дала розкладка (на вузькій сцені — вужча за звичайну, з меншими полями), хвостиком до тваринки. */
export function WantBubble({ n, place, dots = false }: WantBubbleProps) {
  const { bubble, beside } = place;
  const narrow = bubble.w < BUBBLE_W - 20;
  const unit = bubble.h < 90 ? 0.8 : narrow ? 0.95 : 1.1;
  const dotsH = dots ? layoutDots(10, 5).height * unit + 4 : 0; // місце на два ряди крапок, щоб цифра не міняла розміру від числа до числа
  const digitH = Math.min(dots ? 44 : 56, Math.floor(bubble.h - 10 - dotsH));
  return (
    <div
      className={styles.bubble}
      data-beside={beside}
      style={{ left: bubble.x, top: bubble.y, ...cssVars({ '--bubble-w': `${bubble.w}px`, '--bubble-h': `${bubble.h}px`, '--bubble-pad': narrow ? '4px' : '18px' }) }}
    >
      <SpeechBubble tail="left" label={numberWords(n)}>
        <span className={styles.want}>
          <Digits value={n} style={{ height: digitH }} />
          {dots && <Dots count={n} perRow={5} unit={`${unit}px`} />}
        </span>
      </SpeechBubble>
    </div>
  );
}
