// Перевірка записів мови (V10e): збірка (tools/voice/verify.mjs — `npm run voice:verify`) і тести. Мова «лише записи» (speech/voicePolicy.ts)
// не має речення, яке нічим сказати, а маніфест не обіцяє файлів, яких немає.
import { clipKey, type ClipManifest } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import type { Grade } from '../../speech/voice/rules';
import { voiceSentence } from '../../speech/voice/voicing';

export interface Coverage {
  /** Скільки речень звучить цілим записом, тим самим змістом, шматками, коротше. */
  grades: Partial<Record<Grade, number>>;
  /** Речення, яких записами не сказати взагалі: гра промовчала б. */
  unvoiced: string[];
}

export function coverage(lang: Lang, clips: ClipManifest['clips'], sentences: Iterable<string>): Coverage {
  const out: Coverage = { grades: {}, unvoiced: [] };
  for (const sentence of sentences) {
    const voiced = voiceSentence(lang, clips, sentence);
    if (voiced) out.grades[voiced.grade] = (out.grades[voiced.grade] ?? 0) + 1;
    else out.unvoiced.push(sentence);
  }
  return out;
}

/** Найкоротше слово («dwa») — ≈ 3 КБ; менший файл — обірваний чи порожній. */
export const MIN_CLIP_BYTES = 1500;

/** Чого не так із маніфестом; `files` — файли теки мови (ім'я → розмір). */
export function manifestProblems(manifest: ClipManifest, files: ReadonlyMap<string, number>): string[] {
  const problems: string[] = [];
  const check = (file: string, what: string) => {
    const size = files.get(`${file}.mp3`);
    if (size === undefined) problems.push(`${what}: немає файла ${file}.mp3`);
    else if (size < MIN_CLIP_BYTES) problems.push(`${what}: файл ${file}.mp3 обірваний (${size} байтів)`);
  };
  for (const [key, file] of Object.entries(manifest.clips)) {
    if (clipKey(key) !== key) problems.push(`«${key}»: гра шукає «${clipKey(key)}» — цього запису вона не знайде`);
    check(file, `«${key}»`);
  }
  for (const file of manifest.core ?? []) check(file, 'core (докачується на старті)');
  return problems;
}
