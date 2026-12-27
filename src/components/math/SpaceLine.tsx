import type { ReactNode } from 'react';
import { Digits } from '../ui/Digits';
import { LABEL_H, LABEL_Y, MARK_H, MARK_Y, SPACE_LINE_Y, lineX, markPlaces, ticks, type SpaceView } from './spaceGeometry';
import styles from './SpaceLine.module.css';

export interface SpaceLineProps {
  /** Який відрізок прямої видно й скільки px на одиницю (spaceView). */
  view: SpaceView;
  /** Числа, на яких ракета вже побувала (зупинки): крапка на лінії. */
  visited?: readonly number[];
  /** Зупинки маршруту-підказки (ще не пролетіли): порожні кільця на лінії. */
  ghosts?: readonly number[];
  /** Число підписується під лінією, навіть коли воно не десяток (старт і посадка). */
  marked?: readonly number[];
  /** Золоте сяйво на числі (посадка, правильна відповідь). */
  glow?: number | null;
  label: string;
  /** Ракета й інше — у тій самій системі координат (design-px). */
  children?: ReactNode;
}

/** Пряма 0–100 або її відрізок (design-px): позначки через одиницю, довші п'ятірки й підписані десятки (BRIEF §10, §12 — дитина не торкається поділок: лише ракети й плиток-відповідей).
 *  Коли видно лише відрізок, лінія тягнеться до краю: пряма там не закінчується. */
export function SpaceLine({ view, visited = [], ghosts = [], marked = [], glow = null, label, children }: SpaceLineProps) {
  const { width, height } = view;
  const x = (n: number) => lineX(view, n);
  const all = ticks(view);
  const marks = markPlaces(view, marked.filter((n) => n % 10 !== 0));
  return (
    <div className={styles.root} role="img" aria-label={label} style={{ width, height }}>
      <svg className={styles.svg} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line className={styles.axis} x1={view.from > 0 ? 3 : x(0)} y1={SPACE_LINE_Y} x2={view.to < 100 ? width - 3 : x(100)} y2={SPACE_LINE_Y} />
        {all.map((t) => (
          <line key={t.n} className={styles.tick} data-major={t.labelled} x1={x(t.n)} y1={SPACE_LINE_Y} x2={x(t.n)} y2={SPACE_LINE_Y + t.h} />
        ))}
        {marks.map((m) => (
          <line key={`l${m.n}`} className={styles.leader} x1={x(m.n)} y1={SPACE_LINE_Y + 12} x2={m.x} y2={MARK_Y + 4} />
        ))}
        {ghosts.map((n) => (
          <circle key={`g${n}`} className={styles.ghost} cx={x(n)} cy={SPACE_LINE_Y} r={7} />
        ))}
        {visited.map((n) => (
          <circle key={`v${n}`} className={styles.visited} cx={x(n)} cy={SPACE_LINE_Y} r={7} />
        ))}
        {glow !== null && <circle className={styles.glow} cx={x(glow)} cy={SPACE_LINE_Y} r={13} />}
      </svg>
      {all
        .filter((t) => t.labelled)
        .map((t) => (
          <span key={t.n} className={styles.label} style={{ left: x(t.n), top: LABEL_Y }}>
            <Digits value={t.n} style={{ height: LABEL_H }} />
          </span>
        ))}
      {marks.map((m) => (
        <span key={`m${m.n}`} className={styles.mark} style={{ left: m.x, top: MARK_Y }}>
          <Digits value={m.n} style={{ height: MARK_H }} />
        </span>
      ))}
      {children}
    </div>
  );
}
