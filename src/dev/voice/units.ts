// Що дописати до записів (V10b): пакети — від найвигіднішого. Кожна одиниця — одне прохання до ElevenLabs, завжди ціле речення.
// Перелік точний: іде з повного перебору реплік (domain.ts) і правил голосу (speech/voice/rules*.ts), а не з вибірки.
import { clipKey, splitSentences, type Clips } from '../../speech/clips';
import type { Lang } from '../../speech/langCode';
import { quantityLine } from '../../speech/lines';
import { OBJECTS } from '../../speech/nouns';
import type { Grade } from '../../speech/voice/rules';
import { templateOf } from '../../speech/voice/templates';
import { voiceSentence } from '../../speech/voice/voicing';
import { FIXED } from './catalog';
import { donors } from './cuts';
import { allSentences } from './domain';
import type { Heard } from './journey';

export interface Unit {
  /** Ключ у маніфесті. */
  key: string;
  /** Що озвучити. */
  text: string;
  /** Ключі вирізок, яких ще немає і які дасть цей запис (tools/voice/cuts.mjs). */
  cuts?: readonly string[];
  /** Сусідній текст для інтонації (не озвучується). */
  before?: string;
  after?: string;
}

export const PACKS = {
  must: 'Репліки, які зараз сказати нічим: без них мова не може бути без браузерного голосу',
  donors: 'Речення, з яких вирізати частини, яких бракує лічбі, прикладам, «сусідам» і парам',
  whole: 'Сталі й короткі репліки цілими реченнями',
  things: 'Предмети з числом 1–20 («Pięć rybek.»)',
  stories: 'Історії: «W stawie pływa…» цілими реченнями',
  answers: '«…, o dziesięć więcej to…» цілими реченнями',
  sums: 'Приклади цілими реченнями',
} as const;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as PackId[];

const MAX_THINGS = 20;
/** Шаблони, які записуємо цілими одразу: їх мало, а складати їх нема з чого. */
const WHOLE: ReadonlySet<string> = new Set([
  FIXED, 'missionLine', 'countTouch', 'countAsk', 'howManyTogether', 'packInstruction', 'whoHas', 'compareAnswer', 'storyQuestion', 'storyArrival', 'sumQuestion',
  'houseQuestion', 'buildNumber', 'findNumber', 'neighborBase', 'rocketStart', 'startFrom', 'placeValue', 'pairSum',
]);
const PACK_OF: Readonly<Record<string, PackId>> = { storySetup: 'stories', neighborAnswer: 'answers', addSentence: 'sums' };

/** Нові записи за пакетами; одиниця належить першому пакету, де вона є. `clips` — записи й вирізки. */
export async function recordingPacks(lang: Lang, clips: Clips, heard: Heard): Promise<Record<PackId, Unit[]>> {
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
  for (const donor of donors(lang, clips, sentences.map(({ text }) => text), heard)) put('donors', donor);
  for (const { text, key } of sentences) if (WHOLE.has(id(key))) put('whole', { key, text });
  for (const noun of Object.values(OBJECTS)) {
    for (let n = 1; n <= MAX_THINGS; n++) {
      const text = quantityLine(n, noun);
      put('things', { key: clipKey(text), text });
    }
  }
  for (const { text, key } of sentences) {
    const pack = PACK_OF[id(key)];
    if (pack) put(pack, { key, text });
  }
  return packs;
}

/** Записи й вирізки, які будуть, коли записати ці одиниці. */
export function withUnits(clips: Clips, units: readonly Unit[]): Clips {
  return { ...Object.fromEntries(units.flatMap((unit) => [unit.key, ...(unit.cuts ?? [])].map((key) => [key, unit.key]))), ...clips };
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
