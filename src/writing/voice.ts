// Що каже голос на дошці для писання: самі речення — у speech/lines.ts, тут — котре до якої допомоги.
import { WRITE_LINES } from '../speech/lines';
import type { WriteHelp } from './help';

/** Як дописати цифру — одразу після «A teraz napisz cyfrę…»; null — порожня дошка: дитина знає сама. */
export function howToWrite(help: WriteHelp): string | null {
  return help === 'alone' ? null : WRITE_LINES[help];
}
