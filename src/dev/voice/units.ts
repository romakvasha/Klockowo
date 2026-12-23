// Що дописати до записів (V10b): пакети — від найвигіднішого. Кожна одиниця — одне прохання до ElevenLabs: ціле речення або шматок із контекстом.
// Перелік точний: іде з повного перебору реплік (domain.ts) і правил голосу (speech/voice/rules*.ts), а не з вибірки.
import { clipKey, splitSentences } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { quantityLine } from '../../speech/lines';
import { OBJECTS } from '../../speech/nouns';
import type { Grade } from '../../speech/voice/rules';
import { templateOf } from '../../speech/voice/templates';
import { voiceSentence, waysOf } from '../../speech/voice/voicing';
import { allSentences } from './domain';
import { FIXED } from './catalog';
import type { Heard } from './journey';

export interface Unit {
  /** Ключ у маніфесті. */
  key: string;
  /** Що озвучити. */
  text: string;
  /** Сусідній текст для інтонації (не озвучується). */
  before?: string;
  after?: string;
}

export const PACKS = {
  must: 'Репліки, які зараз сказати нічим: без них мова не може бути без браузерного голосу',
  whole: 'Сталі й короткі репліки цілими реченнями',
  things: 'Предмети з числом 1–20 («Pięć rybek.»)',
  cuts: 'Шматки з паузою («…dodać pięć», «…równa się dziewięć», «Daj misiowi…»)',
  sums20: 'Приклади до 20 цілими реченнями',
  stories: 'Історії: «W stawie pływa…» цілими реченнями',
  answers: '«…, o dziesięć więcej to…» цілими реченнями',
  sums100: 'Приклади до 100 цілими реченнями',
} as const;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];

const MAX_THINGS = 20;
/** Шаблони, які записуємо цілими одразу: їх мало, і шов у них чутно. */
const WHOLE: ReadonlySet<string> = new Set([
  FIXED, 'missionLine', 'countTouch', 'countAsk', 'howManyTogether', 'packInstruction', 'whoHas', 'compareAnswer', 'storyQuestion', 'storyArrival', 'sumQuestion',
  'houseQuestion', 'buildNumber', 'findNumber', 'neighborBase', 'rocketStart', 'startFrom', 'placeValue', 'pairSum',
]);

type Clips = Readonly<Record<string, string>>;

/** Шматки речення, яких немає серед записів: із контекстом решти речення. Посеред речення — без розділового знака: з «…» чи комою голос
 *  на ≈ 6 півтонів вищий, ніж у справжньому реченні, і тягне останній склад (виміряно у V10c). */
function cutUnits(lang: Lang, key: string, clips: Clips): Unit[] {
  const way = waysOf(lang, key).find((w) => w.grade === 'cut');
  if (!way) return [];
  const bare = way.parts.map((part) => part.replace(/^…/, ''));
  return way.parts.flatMap((part, i): Unit[] => {
    const template = templateOf(lang, part);
    if (part in clips || template?.id === 'number' || template?.id === 'quantity') return [];
    const after = bare.slice(i + 1).join(' ');
    return [{ key: part, text: after ? (bare[i] ?? '') : `${bare[i]}.`, before: bare.slice(0, i).join(' ') || undefined, after: after ? `${after}.` : undefined }];
  });
}

/** Нові записи за пакетами; одиниця належить першому пакету, де вона є. */
export async function recordingPacks(lang: Lang, clips: Clips): Promise<Record<PackId, Unit[]>> {
  const packs = Object.fromEntries(PACK_IDS.map((id) => [id, [] as Unit[]])) as Record<PackId, Unit[]>;
  const taken = new Set(Object.keys(clips));
  const put = (pack: PackId, unit: Unit) => {
    if (taken.has(unit.key)) return;
    taken.add(unit.key);
    packs[pack].push(unit);
  };
  const sentences = [...(await allSentences()).keys()].map((text) => ({ text, key: clipKey(text) }));
  const id = (key: string) => templateOf(lang, key)?.id ?? FIXED;
  for (const { text, key } of sentences) if (voiceSentence(lang, clips, text) === null) put('must', { key, text });
  for (const { text, key } of sentences) if (WHOLE.has(id(key))) put('whole', { key, text });
  for (const noun of Object.values(OBJECTS)) {
    for (let n = 1; n <= MAX_THINGS; n++) {
      const text = quantityLine(n, noun);
      put('things', { key: clipKey(text), text });
    }
  }
  for (const { key } of sentences) for (const unit of cutUnits(lang, key, clips)) put('cuts', unit);
  for (const { text, key } of sentences) {
    const template = templateOf(lang, key);
    if (template?.id === 'addSentence') put(isUpTo20(lang, key) ? 'sums20' : 'sums100', { key, text });
    else if (template?.id === 'storySetup') put('stories', { key, text });
    else if (template?.id === 'neighborAnswer') put('answers', { key, text });
  }
  return packs;
}

/** Сума прикладу до 20: відповідь у ньому — «двадцять» або число без десятків. */
function isUpTo20(lang: Lang, key: string): boolean {
  const last = templateOf(lang, key)?.match[3] ?? '';
  return !last.includes(' ') && !/^(trzydzieści|czterdzieści|.*dziesiąt|sto|тридцять|сорок|.*десят|дев'яносто)$/u.test(last);
}

export type Shares = Record<Grade | 'none', number>;

/** Як звучатиме почуте з записами `clips`, % речень: whole / same / cut / short, none — сказати нічим. */
export function heardShares(lang: Lang, clips: Clips, heard: Heard): Shares {
  const shares: Shares = { whole: 0, same: 0, cut: 0, short: 0, none: 0 };
  const cache = new Map<string, keyof Shares>();
  let all = 0;
  for (const [text, times] of heard) {
    for (const sentence of splitSentences(text)) {
      let grade = cache.get(sentence);
      if (!grade) cache.set(sentence, (grade = voiceSentence(lang, clips, sentence)?.grade ?? 'none'));
      shares[grade] += times;
      all += times;
    }
  }
  for (const grade of Object.keys(shares) as (keyof Shares)[]) shares[grade] = (100 * shares[grade]) / all;
  return shares;
}
