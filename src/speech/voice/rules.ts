// Правила голосу V10: чим озвучити речення, якого немає серед записів, — лише записами, без браузерного голосу.
// Шов дозволено тільки там, де він є і в живому реченні (docs/VOICE_V10.md «Правила різання»): після коми, перед «równa się», між групами предметів.

/** whole — записане речення як є; same — те саме іншими словами; cut — ті самі слова, складені з вирізок в один звук; short — коротше
 *  (решту дитина бачить на екрані). */
export type Grade = 'whole' | 'same' | 'cut' | 'short';

/** Частина речення — ключ запису чи вирізки (clips.ts); кілька — перша, яка є. «…» стоїть там, де речення триває («…dodać pięć…»),
 *  у дужках — сусіднє слово, від якого залежить інтонація, а у вирізці його не чути: «trzydzieści cztery… (dodać)». */
export type Part = string | readonly string[];

/** Один спосіб сказати речення. */
export interface Way {
  grade: Exclude<Grade, 'whole'>;
  parts: readonly Part[];
  /** Пауза між частинами, мс: одна на всі стики або своя на кожен (типово PART_GAP_MS). */
  gapMs?: number | readonly number[];
}

/** Способи від найкращого; частини, що збіглися з виразом шаблону, — m[1], m[2]… */
export type Ways = (m: RegExpMatchArray) => readonly Way[];
export type VoiceRules = Readonly<Record<string, Ways>>;

export const PART_GAP_MS = 260;
/** Лічба окремими записами чисел: «trzy… cztery… pięć…» — у темпі дотиків дитини. */
export const COUNT_GAP_MS = 320;

export const same = (...parts: string[]): Way => ({ grade: 'same', parts });
export const short = (...parts: string[]): Way => ({ grade: 'short', parts });
/** Речення з вирізок: частини й паузи між ними (мс, від звуку до звуку) — по черзі: cut('trzy…', 0, '…dodać pięć…', 110, '…równa się osiem'). */
export const cut = (...items: readonly (Part | number)[]): Way => ({
  grade: 'cut',
  parts: items.filter((item) => typeof item !== 'number'),
  gapMs: items.filter((item) => typeof item === 'number'),
});

/** Ряд чисел одним реченням: на кожному, крім останнього, голос піднімається — тож окремі записи чисел сюди не годяться (хіба останнім).
 *  Числа, якого в записах немає посередині ряду, беремо з початку: голос там теж піднімається. */
export const countRow = (numbers: readonly string[], gapMs: number): Way => ({
  grade: 'cut',
  parts: numbers.map((n, i) => (i === 0 ? `${n},…` : i < numbers.length - 1 ? [`…${n},…`, `${n},…`] : [`…${n}`, n])),
  gapMs,
});

/** Частина виразу як рядок: групи шаблонів обов'язкові, порожньою вона не буває. */
export function group(m: RegExpMatchArray, i: number): string {
  const g = m[i];
  if (g === undefined) throw new RangeError(`voice rules: немає групи ${i} у «${m[0]}»`);
  return g;
}
