// Що каже голос на дошці для писання: самі речення — у speech/lines.ts, тут — котре до якої допомоги.
import { WRITE_LINES } from '../speech/lines';
import type { WriteHelp } from './help';

/** Як дописати цифру — одразу після «A teraz napisz cyfrę…». */
export const howToWrite = (help: WriteHelp): string => (help === 'road' ? WRITE_LINES.road : WRITE_LINES.dots);
