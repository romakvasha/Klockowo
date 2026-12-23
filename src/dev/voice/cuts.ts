// Вирізки (V10c2): які частини дає цілий записаний запис, яких ще бракує грі й які речення варто дозаписати заради них («донори»).
// На які частини ділиться речення, вирішують правила голосу (speech/voice/rules*.ts, спосіб `cut`); самі межі шукає tools/voice/cuts.mjs.
import { clipKey, splitSentences, type Clips } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { templateOf } from '../../speech/voice/templates';
import { keysOf, waysOf } from '../../speech/voice/voicing';
import type { Heard } from './journey';

/** Ключ вирізки, а не цілого запису: речення в ньому триває. */
export const isCutKey = (key: string): boolean => key.includes('…');

/** Слова, які в частині чути: без «…», розділових знаків і сусіднього слова в дужках. */
export const wordsOf = (key: string): string[] => key.replace(/\s*\(.*\)$/, '').split(/[\s…,.!?—]+/u).filter(Boolean);

const cutWay = (lang: Lang, key: string) => waysOf(lang, key).find((way) => way.grade === 'cut');

/** Частини цілого речення по порядку — їхні ключі; null — речення на частини не ділять. */
export function partsIn(lang: Lang, key: string): string[] | null {
  return cutWay(lang, key)?.parts.map((part) => keysOf(part)[0] ?? '') ?? null;
}

/** Речення гри без власного запису, які правила можуть скласти: `sentences` — перелік (domain.ts), решту — ряди чисел — чує модель. */
function unrecorded(lang: Lang, clips: Clips, sentences: Iterable<string>, heard: Heard): Map<string, string> {
  const out = new Map<string, string>();
  const add = (text: string) => {
    const key = clipKey(text);
    if (!(key in clips) && !out.has(key) && cutWay(lang, key)) out.set(key, text);
  };
  for (const text of sentences) add(text);
  for (const text of heard.keys()) splitSentences(text).forEach(add);
  return out;
}

/** Вирізки, які знадобляться реченням без власного запису: ключ → у яких шаблонах (інтонація залежить від речення, тож краще джерело — такий самий шаблон).
 *  Ряди чисел бувають будь-які — тож кожне їхнє число на кожному місці. */
export function neededCuts(lang: Lang, clips: Clips, sentences: Iterable<string>, heard: Heard): Map<string, Set<string>> {
  const idOf = (key: string) => templateOf(lang, key)?.id ?? '';
  const rows = [...unrecorded(lang, {}, [], heard).keys()].filter((key) => idOf(key) === 'numberList');
  const anyRow = [...new Set(rows.flatMap((key) => key.split(', ')))].map((n) => `${n}, ${n}, ${n}`);
  const needed = new Map<string, Set<string>>();
  for (const key of [...unrecorded(lang, clips, sentences, heard).keys(), ...anyRow]) {
    for (const k of (cutWay(lang, key)?.parts ?? []).flatMap(keysOf)) {
      if (isCutKey(k)) needed.set(k, (needed.get(k) ?? new Set()).add(idOf(key)));
    }
  }
  return needed;
}

/** Де донори потрібні: речення з чисел. Предмети («daj misiowi osiem truskawek») дешевше дописати пакетом `things`. */
const NUMERIC: ReadonlySet<string> = new Set(['numberList', 'addSentence', 'pairSum', 'neighborAnswer']);

export interface Donor {
  key: string;
  text: string;
  /** Ключі вирізок, які він дасть. */
  cuts: string[];
}

/** Найменше цілих речень, з яких можна вирізати все, без чого реченням із чисел не скластися: щоразу — те, що дає найбільше на символ. */
export function donors(lang: Lang, clips: Clips, sentences: Iterable<string>, heard: Heard): Donor[] {
  const missing = new Map<string, { text: string; cuts: string[] }>();
  for (const [key, text] of unrecorded(lang, clips, sentences, heard)) {
    if (!NUMERIC.has(templateOf(lang, key)?.id ?? '')) continue;
    // частини, яких немає в жодному варіанті; дозаписати варто перший — найприродніший
    const cuts = (cutWay(lang, key)?.parts ?? []).map(keysOf).filter((keys) => !keys.some((k) => k in clips)).map(([first = '']) => first);
    if (cuts.length > 0) missing.set(key, { text, cuts });
  }
  const out: Donor[] = [];
  const have = new Set<string>();
  for (;;) {
    let best: Donor | null = null;
    let most = 0;
    for (const [key, { text, cuts }] of missing) {
      const fresh = cuts.filter((cut) => !have.has(cut));
      if (fresh.length / text.length > most) [best, most] = [{ key, text, cuts: fresh }, fresh.length / text.length];
    }
    if (!best) return out;
    best.cuts.forEach((cut) => have.add(cut));
    out.push(best);
  }
}
