// Речення → записи, якими його сказати (V10): цілий запис, а немає — найкращий спосіб із правил мови. null — сказати нічим (для польської
// й української такого не буває: це перевіряє npm run voice:verify повним перебором усіх реплік).
import type { Sound } from '../clipPlayer';
import { clipKey, splitSentences, type Clip, type Clips } from '../clips';
import type { Lang } from '../langCode';
import { PART_GAP_MS, type Grade, type Part, type VoiceRules, type Way } from './rules';
import { PL_RULES } from './rulesPl';
import { UK_RULES } from './rulesUk';
import { templateOf } from './templates';

const RULES: Partial<Record<Lang, VoiceRules>> = { pl: PL_RULES, uk: UK_RULES };

/** Запис цілком або його відрізок (`cut` — межі, с, від першого звуку запису). */
export interface Piece {
  /** Файл запису (без .mp3). */
  file: string;
  cut?: readonly [from: number, to: number];
  /** Пауза після нього, мс, від звуку до звуку (в останнього — 0). */
  gapMs: number;
}
export interface VoicedPart {
  /** Один запис цілком — або речення зі шматків, які програвач складає в один звук (cutSound.ts). */
  pieces: readonly Piece[];
  /** Пауза після частини, мс. */
  gapMs: number;
  /** Номер речення у висловлюванні. */
  sentence: number;
}
export interface Voiced {
  grade: Grade;
  parts: VoicedPart[];
}

/** Способи сказати речення без цілого запису — від найкращого (для сталих реплік — жодного). */
export function waysOf(lang: Lang, key: string): readonly Way[] {
  const template = templateOf(lang, key);
  return template ? (RULES[lang]?.[template.id]?.(template.match) ?? []) : [];
}

/** Ключі, якими можна сказати частину, — від найкращого. */
export const keysOf = (part: Part): readonly string[] => (typeof part === 'string' ? [part] : part);

const piece = (clip: Clip, gapMs: number): Piece => (typeof clip === 'string' ? { file: clip, gapMs } : { file: clip[0], cut: [clip[1], clip[2]], gapMs });

/** Одне речення; після останньої частини паузи немає — її додає voiceText. */
export function voiceSentence(lang: Lang, clips: Clips, sentence: string): Voiced | null {
  const key = clipKey(sentence);
  const whole = clips[key];
  if (whole) return { grade: 'whole', parts: [{ pieces: [piece(whole, 0)], gapMs: 0, sentence: 0 }] };
  for (const { grade, parts, gapMs = PART_GAP_MS } of waysOf(lang, key)) {
    const found = parts.map((part) => keysOf(part).map((k) => clips[k]).find((clip) => clip !== undefined));
    if (found.length === 0 || !found.every((clip) => clip !== undefined)) continue;
    const pieces = found.map((clip, i) => piece(clip, i === found.length - 1 ? 0 : typeof gapMs === 'number' ? gapMs : (gapMs[i] ?? 0)));
    // вирізки — один звук із точними паузами; окремі записи — один за одним
    if (grade === 'cut') return { grade, parts: [{ pieces, gapMs: 0, sentence: 0 }] };
    return { grade, parts: pieces.map((p) => ({ pieces: [{ ...p, gapMs: 0 }], gapMs: p.gapMs, sentence: 0 })) };
  }
  return null;
}

/** Що грати програвачу: адреса запису або шматки, які він складе в одне речення. */
export function soundOf({ pieces }: VoicedPart, url: (file: string) => string): Sound {
  const [first] = pieces;
  if (first && pieces.length === 1 && !first.cut) return url(first.file);
  return pieces.map(({ file, ...rest }) => ({ url: url(file), ...rest }));
}

/** Усе висловлювання: речення одне за одним із паузою `sentenceGapMs`; які сказати нічим — пропускаємо (`missing`). */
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
