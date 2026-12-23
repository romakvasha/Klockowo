// Правила голосу V10: чим озвучити речення, якого немає серед записів, — лише записами, без браузерного голосу.
// Шов дозволено тільки там, де людина й сама робить паузу (docs/VOICE_V10.md «Правила різання»): після коми, між реченнями, між групами предметів.

/** whole — записане речення як є; same — те саме іншими словами; cut — зі шматків із паузою; short — коротше (решту дитина бачить на екрані). */
export type Grade = 'whole' | 'same' | 'cut' | 'short';

/** Один спосіб сказати речення: ключі записів (clips.ts → clipKey) по порядку. */
export interface Way {
  grade: Exclude<Grade, 'whole'>;
  parts: readonly string[];
  /** Пауза між частинами, мс (типово PART_GAP_MS). */
  gapMs?: number;
}

/** Способи від найкращого; частини, що збіглися з виразом шаблону, — m[1], m[2]… */
export type Ways = (m: RegExpMatchArray) => readonly Way[];
export type VoiceRules = Readonly<Record<string, Ways>>;

export const PART_GAP_MS = 260;
/** Лічба: «trzy… cztery… pięć…» — у темпі дотиків дитини. */
export const COUNT_GAP_MS = 320;

export const same = (...parts: string[]): Way => ({ grade: 'same', parts });
export const cut = (...parts: string[]): Way => ({ grade: 'cut', parts });
export const short = (...parts: string[]): Way => ({ grade: 'short', parts });

/** Частина виразу як рядок: групи шаблонів обов'язкові, порожньою вона не буває. */
export function group(m: RegExpMatchArray, i: number): string {
  const g = m[i];
  if (g === undefined) throw new RangeError(`voice rules: немає групи ${i} у «${m[0]}»`);
  return g;
}
