// Речення → записи, якими його сказати (V10): цілий запис, а немає — найкращий спосіб із правил мови. null — сказати нічим (для польської такого не буває:
// це перевіряє npm run voice:verify повним перебором усіх реплік).
import { clipKey, splitSentences } from '../clips';
import type { Lang } from '../langCode';
import { PART_GAP_MS, type Grade, type VoiceRules, type Way } from './rules';
import { PL_RULES } from './rulesPl';
import { UK_RULES } from './rulesUk';
import { templateOf } from './templates';

const RULES: Partial<Record<Lang, VoiceRules>> = { pl: PL_RULES, uk: UK_RULES };

export interface VoicedPart {
  /** Файл запису (без .mp3). */
  file: string;
  /** Пауза після нього, мс. */
  gapMs: number;
  /** Номер речення у висловлюванні. */
  sentence: number;
}
export interface Voiced {
  grade: Grade;
  parts: VoicedPart[];
}

type Clips = Readonly<Record<string, string>>;

/** Способи сказати речення без цілого запису — від найкращого (для сталих реплік — жодного). */
export function waysOf(lang: Lang, key: string): readonly Way[] {
  const template = templateOf(lang, key);
  return template ? (RULES[lang]?.[template.id]?.(template.match) ?? []) : [];
}

/** Одне речення; після останньої частини паузи немає — її додає voiceText. */
export function voiceSentence(lang: Lang, clips: Clips, sentence: string): Voiced | null {
  const key = clipKey(sentence);
  const whole = clips[key];
  if (whole) return { grade: 'whole', parts: [{ file: whole, gapMs: 0, sentence: 0 }] };
  for (const way of waysOf(lang, key)) {
    const files = way.parts.map((part) => clips[part]);
    if (files.length === 0 || !files.every((file) => file !== undefined)) continue;
    return { grade: way.grade, parts: files.map((file, i) => ({ file, gapMs: i < files.length - 1 ? (way.gapMs ?? PART_GAP_MS) : 0, sentence: 0 })) };
  }
  return null;
}

/** Усе висловлювання: речення одне за одним із паузою `sentenceGapMs`; null, якщо хоч одне сказати нічим (`missing` — які саме). */
export function voiceText(lang: Lang, clips: Clips, text: string, sentenceGapMs: number): { parts: VoicedPart[]; grades: Grade[]; missing: string[] } {
  const parts: VoicedPart[] = [];
  const grades: Grade[] = [];
  const missing: string[] = [];
  for (const [index, sentence] of splitSentences(text).entries()) {
    const voiced = voiceSentence(lang, clips, sentence);
    if (!voiced) {
      missing.push(sentence);
      continue;
    }
    const last = parts[parts.length - 1];
    if (last) last.gapMs = sentenceGapMs;
    parts.push(...voiced.parts.map((part) => ({ ...part, sentence: index })));
    grades.push(voiced.grade);
  }
  return { parts, grades, missing };
}
