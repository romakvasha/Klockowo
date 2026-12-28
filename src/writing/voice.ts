// Що каже голос на дошці для писання: самі речення — у speech/lines.ts, тут — котре до якої допомоги й до якого числа.
import { DIGIT_PRAISE, WRITE_LINES, writeDigit } from '../speech/lines';
import { numberWords } from '../speech/numberWords';
import type { WriteHelp } from './help';
import type { Digit } from './strokes';
import { numberOf } from './written';

/** «A teraz napisz cyfrę siedem.» або «A teraz napisz tę liczbę.» — «Czterdzieści siedem.» */
export const whatToWrite = (digits: readonly Digit[]): readonly string[] =>
  digits.length < 2 ? [writeDigit(digits[0]!)] : [WRITE_LINES.number, numberWords(numberOf(digits))];

/** Як дописати цифру — одразу після «A teraz napisz…»; null — порожня дошка: дитина знає сама. */
export function howToWrite(help: WriteHelp): string | null {
  return help === 'alone' ? null : WRITE_LINES[help];
}

export const writtenPraise = (digits: readonly Digit[]): string => (digits.length < 2 ? DIGIT_PRAISE[digits[0]!] : WRITE_LINES.fine);
