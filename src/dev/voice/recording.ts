// План запису для tools/voice/generate.mjs (V10g): що озвучити, з яким контекстом і в якому порядку; які записи гра докачує першими.
import { clipFile, clipKey, splitSentences, type Clips } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { numberWords } from '../../speech/numberWords';
import { templateOf } from '../../speech/voice/templates';
import { keysOf, voiceSentence, voiceText, waysOf } from '../../speech/voice/voicing';
import { allSentences, eachUtterance } from './domain';
import type { Heard } from './journey';
import { screenLines } from './screenLines';
import { withUnits, type Unit } from './units';

/** Скільки найчутніших записів гра докачує одразу після старту (speech/voicePack.ts); решта — кнопкою в Strefa rodzica. */
export const CORE_SIZE = 600;

/** Одиниця запису з контекстом; `heard` — скільки разів її почують «діти» моделі. */
export interface Take extends Unit {
  heard: number;
}

const filesFor = (lang: Lang, clips: Clips, text: string): string[] => voiceText(lang, clips, text, 0).parts.flatMap((part) => part.pieces.map(({ file }) => file));

/** Скільки разів зазвучить кожен файл (цілим чи вирізкою), якщо все почуте говорити записами `clips`. */
export function playCounts(lang: Lang, clips: Clips, heard: Heard): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [text, times] of heard) {
    for (const file of filesFor(lang, clips, text)) counts.set(file, (counts.get(file) ?? 0) + times);
  }
  return counts;
}

type Context = Pick<Unit, 'before' | 'after'>;

/** Сусідні речення: із найчутнішого висловлювання, де це речення не саме. Інтонація й вимова коротких слів — від них (V9e).
 *  `everything` — усі можливі висловлювання (те, чого модель не почула; у тестах — своє). */
export async function contexts(heard: Heard, everything: (visit: (text: string) => void) => Promise<void> = eachUtterance): Promise<Map<string, Context>> {
  const best = new Map<string, Context & { times: number }>();
  const visit = (text: string, times: number) => {
    const parts = splitSentences(text);
    if (parts.length < 2) return;
    for (const [i, sentence] of parts.entries()) {
      const key = clipKey(sentence);
      if ((best.get(key)?.times ?? -1) >= times) continue;
      best.set(key, { times, before: parts.slice(0, i).join(' ') || undefined, after: parts.slice(i + 1).join(' ') || undefined });
    }
  };
  for (const [text, times] of heard) visit(text, times);
  await everything((text) => visit(text, 0));
  return new Map([...best].map(([key, { before, after }]) => [key, { before, after }]));
}

/** Найчутніше — першим (рівні — коротші): перерваний чи обмежений запуск уже дає найбільше. */
export function takes(lang: Lang, clips: Clips, units: readonly Unit[], heard: Heard, around: ReadonlyMap<string, Context>): Take[] {
  const planned = new Set(units.map((unit) => unit.key));
  const others = Object.fromEntries(Object.entries(clips).filter(([key]) => !planned.has(key))); // перезапис (--redo) — теж новий файл
  const counts = playCounts(lang, withUnits(others, units), heard);
  return units
    .map((unit) => ({ ...(unit.before || unit.after ? {} : around.get(unit.key)), ...unit, heard: counts.get(unit.key) ?? 0 }))
    .sort((a, b) => b.heard - a.heard || a.text.length - b.text.length);
}

/** Файли, які гра докачує першими (voicePack.ts): числа 0–100, екрани, далі найчутніше. */
export function coreFiles(lang: Lang, clips: Clips, heard: Heard, size: number): string[] {
  const core = new Set<string>();
  const add = (text: string) => {
    for (const file of filesFor(lang, clips, text)) core.add(file);
  };
  for (let n = 0; n <= 100; n++) add(numberWords(n));
  for (const line of screenLines()) add(line.text);
  for (const [file] of [...playCounts(lang, clips, heard)].sort((a, b) => b[1] - a[1])) core.add(file);
  return [...core].slice(0, size);
}

/** Ключі, які грі ще потрібні: самі речення й усе, чим правила голосу можуть їх замінити. Решту записів прибирає `--prune`. */
export async function usefulKeys(lang: Lang, sentences?: Iterable<string>): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const sentence of sentences ?? (await allSentences()).keys()) {
    const key = clipKey(sentence);
    keys.add(key);
    for (const way of waysOf(lang, key)) for (const part of way.parts) for (const k of keysOf(part)) keys.add(k);
  }
  return keys;
}

/** Записи, зайві для гри: сама вона їх не каже (`useful` — usefulKeys), і нічого з них не вирізано. Ряди чисел бувають будь-які, тож у переліку
 *  реплік їх немає — а записані цілком звучать найкраще, тому лишаються. */
export function unusedKeys(lang: Lang, clips: Clips, cuts: Clips, useful: ReadonlySet<string>): string[] {
  const cutFrom = new Set(Object.values(cuts).map(clipFile));
  return Object.entries(clips).flatMap(([key, clip]) => (useful.has(key) || cutFrom.has(clipFile(clip)) || templateOf(lang, key)?.id === 'numberList' ? [] : [key]));
}

/** Чи можна сказати записами все, що є в грі. */
export async function isComplete(lang: Lang, clips: Clips): Promise<boolean> {
  return [...(await allSentences()).keys()].every((sentence) => voiceSentence(lang, clips, sentence) !== null);
}
