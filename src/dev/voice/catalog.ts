// Каталог реплік поточною мовою (V10a/V10b): кожен шаблон — скільки в ньому речень (точний домен), скільки записано, де звучить і як часто його чує дитина.
import { clipKey, splitSentences } from '../../speech/clips';
import { getLanguage } from '../../speech/language';
import { templateOf } from '../../speech/voice/templates';
import { allSentences } from './domain';
import type { Heard } from './journey';

export const FIXED = 'fixed';

export interface CatalogRow {
  id: string;
  example: string;
  places: string[];
  /** Речень у домені, з них без запису, і символів у незаписаних. */
  total: number;
  missing: number;
  missingChars: number;
  missingExample: string;
  /** Частка від усіх почутих речень, %: шаблон загалом і його незаписані речення. */
  heard: number;
  heardMissing: number;
}

/** Списки чисел дитина чує будь-які («dwa, pięć, zero»), тож їх рахуємо окремо від переліку: кожне число має власний запис. */
export async function catalog(clips: Readonly<Record<string, string>>, heard: Heard): Promise<CatalogRow[]> {
  const lang = getLanguage();
  const rows = new Map<string, CatalogRow & { at: Set<string> }>();
  const row = (id: string, example: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { id, example, places: [], total: 0, missing: 0, missingChars: 0, missingExample: '', heard: 0, heardMissing: 0, at: new Set() };
      rows.set(id, r);
    }
    return r;
  };
  const idOf = (key: string) => templateOf(lang, key)?.id ?? FIXED;

  const seen = new Set<string>();
  for (const [sentence, places] of await allSentences()) {
    const key = clipKey(sentence);
    const r = row(idOf(key), sentence);
    for (const place of places) r.at.add(place);
    if (seen.has(key)) continue;
    seen.add(key);
    r.total++;
    if (key in clips) continue;
    r.missing++;
    r.missingChars += sentence.length;
    r.missingExample ||= sentence;
  }

  let all = 0;
  for (const [text, times] of heard) {
    for (const sentence of splitSentences(text)) {
      const key = clipKey(sentence);
      const r = row(idOf(key), sentence);
      all += times;
      r.heard += times;
      if (!(key in clips)) r.heardMissing += times;
    }
  }
  return [...rows.values()].map(({ at, ...r }) => ({ ...r, places: [...at], heard: (100 * r.heard) / all, heardMissing: (100 * r.heardMissing) / all }));
}

/** Частка висловлювань (цілих tts.speak), у яких бракує хоч одного речення, %: стільки каже браузерний голос, поки немає правил голосу. */
export function brokenUtterances(clips: Readonly<Record<string, string>>, heard: Heard): number {
  let all = 0;
  let broken = 0;
  for (const [text, times] of heard) {
    all += times;
    if (splitSentences(text).some((s) => !(clipKey(s) in clips))) broken += times;
  }
  return (100 * broken) / all;
}
