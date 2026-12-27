import { useId, type CSSProperties } from 'react';
import { SITE_NAME } from '../../speech/lines';
import type { BrickColor } from './brick';
import { cx } from './cx';
import styles from './Logo.module.css';
import { logoLetters } from './logoLetters';

/** Цеглинка 62×72 з проміжком 8; пупирці виступають на 9 px угорі, край — 7 px унизу. */
const W = 62;
const H = 72;
const GAP = 8;
const TOP = 12;

const tone = (c: BrickColor, part = ''): string => `var(--kl-brick-${c}${part})`;

/** Логотип — назва гри на глянцевих цеглинках v2 (DESIGN_V2 §4), мовою гри: «LAPIKO» або «ЛАПІКО». Ширину задає клас/батько, висота — з пропорції. */
export function Logo({ className }: { className?: string }) {
  const id = useId();
  const letters = logoLetters(SITE_NAME);
  return (
    <svg className={cx(styles.logo, className)} viewBox={`0 0 ${letters.length * (W + GAP) - GAP} 94`} role="img" aria-label={SITE_NAME} focusable="false">
      <defs>
        {letters.map(({ color: c }) => (
          <linearGradient key={c} id={`${id}${c}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: tone(c, '-hi') }} />
            <stop offset=".46" style={{ stopColor: tone(c) }} />
            <stop offset="1" style={{ stopColor: tone(c, '-lo') }} />
          </linearGradient>
        ))}
        {letters.map(({ color: c }) => (
          <linearGradient key={`${c}-s`} id={`${id}${c}-s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: tone(c, '-stud') }} />
            <stop offset="1" style={{ stopColor: tone(c) }} />
          </linearGradient>
        ))}
      </defs>
      {letters.map(({ letter, color: c, d }, i) => {
        const x = i * (W + GAP);
        const edge: CSSProperties = { fill: tone(c, '-edge') };
        const glyph: CSSProperties = c === 'yellow' ? { fill: tone(c, '-glyph') } : { fill: '#fff', stroke: tone(c, '-out') };
        return (
          <g key={letter}>
            <rect x={x} y={TOP + 7} width={W} height={H} rx="14" style={edge} />
            <rect x={x} y={TOP} width={W} height={H} rx="14" fill={`url(#${id}${c})`} />
            <rect x={x + 6} y={TOP + 2} width={W - 12} height="4" rx="2" fill="#fff" fillOpacity=".5" />
            {[x + 18.5, x + W - 18.5].map((cx) => (
              <g key={cx}>
                <ellipse cx={cx} cy={TOP} rx="8" ry="6" style={edge} />
                <ellipse cx={cx} cy={TOP - 3} rx="8" ry="6" fill={`url(#${id}${c}-s)`} />
              </g>
            ))}
            <path className={styles.letter} d={d} transform={`translate(${x + W / 2} ${TOP + H / 2 + 0.5})`} style={glyph} />
          </g>
        );
      })}
    </svg>
  );
}
