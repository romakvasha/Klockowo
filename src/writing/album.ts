// Альбом «Moje cyfry»: котрий із власних зразків показати, з яких вибирати найгарніший і коли про це спитати. Чиста логіка.
import type { DigitRecord, DigitSample, WritingProgress } from '../store/writing';
import type { Digit } from './strokes';

/** Як клавіші телефона: 1–9, а нуль останній. */
export const ALBUM_ORDER: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/** Стільки власних цифр має бути, щоб гра сама спитала, котра найгарніша. */
export const ENOUGH = 3;

export const sameSample = (a: DigitSample, b: DigitSample): boolean =>
  a.ink === b.ink && a.day === b.day && JSON.stringify(a.lines) === JSON.stringify(b.lines);

/** Цифра на сторінці альбому: з короною, а поки її не вибрано — остання. */
export const bestSample = (record: DigitRecord | undefined): DigitSample | null =>
  record?.crown ?? record?.samples[record.samples.length - 1] ?? null;

/** З чого вибирати: останні зразки за порядком; цифра з короною лишається, хоч і написана давно. */
export function candidates(record: DigitRecord | undefined): readonly DigitSample[] {
  if (!record) return [];
  const { crown, samples } = record;
  return crown && !samples.some((sample) => sameSample(sample, crown)) ? [crown, ...samples] : samples;
}

/** Рівень закінчено: про котру цифру спитати «яка найгарніша?» — щойно писану, якої вже досить, а корони ще нема. */
export function crownTurn({ digits, last }: WritingProgress): Digit | null {
  const record = last === null ? undefined : digits[last];
  return record && !record.crown && record.samples.length >= ENOUGH ? last : null;
}
