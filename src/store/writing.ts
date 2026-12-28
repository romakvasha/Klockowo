// Писання цифр у прогресі дитини: з якою допомогою писати кожну цифру наступного разу, скільки разів її написано й останні власні зразки.
// Поле додано після схеми v3: у давніших збереженнях його немає — тоді порожньо, решта прогресу не чіпається. Чисті функції.
import { MAX_WRITE_LEVEL, levelAfter, type WriteLevel } from '../writing/help';
import { INKS, isInk, type Ink } from '../writing/ink';
import { DIGITS, isDigit, type Digit } from '../writing/strokes';
import type { WrittenDigit } from '../writing/written';
import { int, isDay, isRecord, list } from './raw';

/** Цифра, написана дитиною: чим, коли й лінії [x, y, x, y…] у коробці 100×140 (strokes.pack). */
export interface DigitSample {
  ink: Ink;
  day: string;
  lines: number[][];
}

export interface DigitRecord {
  /** 0 — готова доріжка … 3 — порожня дошка: так писати наступного разу, коли дозволяє місце в програмі. */
  level: WriteLevel;
  /** Скільки разів цифру написано. */
  times: number;
  /** Останні власні (не по готовій доріжці), найновіша — в кінці. */
  samples: DigitSample[];
  /** Найгарніша на думку дитини (альбом «Moje cyfry»): лишається, хоч скільки пиши далі. */
  crown: DigitSample | null;
}

export interface WritingProgress {
  /** Чим дитина писала востаннє. */
  ink: Ink;
  digits: Partial<Record<Digit, DigitRecord>>;
  /** Написана востаннє: наступного разу краще інша. */
  last: Digit | null;
}

export const MAX_SAMPLES = 4;
const MAX_LINES = 8;
const MAX_NUMBERS = 200;

export const emptyWriting = (): WritingProgress => ({ ink: INKS[0], digits: {}, last: null });

/** Котру цифру краще писати зараз (games/engine/levelPlan): найменша — та, яку писали найрідше, а з однакових — не щойно написана. */
export const digitCost = ({ digits, last }: WritingProgress, digit: Digit): number => (digits[digit]?.times ?? 0) + (digit === last ? 0.5 : 0);

export function recordWriting(writing: WritingProgress, written: WrittenDigit, day: string): WritingProgress {
  const old = writing.digits[written.digit] ?? { level: 0, times: 0, samples: [], crown: null };
  const samples = written.lines.length > 0 ? [...old.samples, { ink: written.ink, day, lines: written.lines }].slice(-MAX_SAMPLES) : old.samples;
  const record: DigitRecord = { level: levelAfter(old.level, written.started, written.done), times: old.times + 1, samples, crown: old.crown };
  return { ...writing, digits: { ...writing.digits, [written.digit]: record }, last: written.digit };
}

/** Дитина вибрала найгарнішу свою цифру; попередня корону віддає. */
export function crownSample(writing: WritingProgress, digit: Digit, crown: DigitSample): WritingProgress {
  const record = writing.digits[digit];
  return record ? { ...writing, digits: { ...writing.digits, [digit]: { ...record, crown } } } : writing;
}

function normalizeSample(raw: unknown): DigitSample | null {
  if (!isRecord(raw) || !isInk(raw.ink) || typeof raw.day !== 'string' || !isDay(raw.day)) return null;
  const lines = list(raw.lines)
    .slice(0, MAX_LINES)
    .map((line) => list(line).slice(0, MAX_NUMBERS))
    .filter((line): line is number[] => line.length >= 2 && line.every((n) => typeof n === 'number' && Number.isFinite(n)))
    .map((line) => line.slice(0, line.length - (line.length % 2)).map((n) => Math.round(Math.min(200, Math.max(-60, n)))));
  return lines.length > 0 ? { ink: raw.ink, day: raw.day, lines } : null;
}

export function normalizeWriting(raw: unknown): WritingProgress {
  const out = emptyWriting();
  if (!isRecord(raw)) return out;
  if (isInk(raw.ink)) out.ink = raw.ink;
  if (isDigit(raw.last)) out.last = raw.last;
  const digits = isRecord(raw.digits) ? raw.digits : {};
  for (const digit of DIGITS) {
    const record = digits[digit];
    if (!isRecord(record)) continue;
    const times = int(record.times, 0, 0, 100_000);
    if (times === 0) continue;
    out.digits[digit] = {
      level: int(record.level, 0, 0, MAX_WRITE_LEVEL) as WriteLevel,
      times,
      samples: list(record.samples).map(normalizeSample).filter((s): s is DigitSample => s !== null).slice(-MAX_SAMPLES),
      crown: normalizeSample(record.crown),
    };
  }
  return out;
}
