// Повний перебір завдань кожної гри (V10a): не вибірка за зернами, а всі значення, від яких залежить репліка (числа, предмет, тваринка, режим).
// Межі повторюють генератори (games/*/generate.ts); що нічого не пропущено, перевіряє domain.test.ts: кожне речення випадкової вибірки є в переборі.
import { groupSizes } from '../../components/math/dotPatterns';
import type { PendingTask, TaskSpec, WorldKey } from '../../curriculum/types';
import { BIG_MAX, type Addend } from '../../games/bigAdd';
import { flashLayout } from '../../games/blysk/generate';
import { capacityOf } from '../../games/autobusDziesiatka/generate';
import { WHOLE_MAX, WHOLE_MIN } from '../../games/domekLiczb/generate';
import { NO_BRIDGE_MIN_SUM, SUM_MAX, SUM_MIN } from '../../games/ileRazem/generate';
import { correctChoice, PILE_OBJECTS } from '../../games/ktoMaWiecej/generate';
import { FOOD_IDS } from '../../games/nakarmZwierzaka/generate';
import { LOOSE_MAX, PACK_MAX, PACK_MIN } from '../../games/paczkiPoDziesiec/generate';
import { CHART_MAX, CHART_MIN, numbersEndingWith } from '../../games/tajemniczaTablica/generate';
import { TEN, TWENTY } from '../../games/zrobDziesiatke/generate';
import { firstRange, trainNumbers } from '../../games/zgubionyWagonik/generate';
import { ANIMAL_IDS, WORLD_OBJECT_IDS, type AnimalId } from '../../speech/nouns';
import { STORY_OBJECTS } from '../../speech/stories';

type SpecOf<G extends TaskSpec['game']> = Exclude<Extract<TaskSpec, { game: G }>, PendingTask>;

/** Завдання для перебору: поля інстансу, які читають репліки гри; `assist` — від чого залежать підказки й показ «разом» (щоб не повторювати однакові). */
export interface DomainInstance {
  fields: Record<string, unknown> & { game: TaskSpec['game'] };
  assist: string;
}

const span = (lo: number, hi: number): number[] => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Пари доданків двоцифрового додавання — як pickBigPair (games/bigAdd.ts), але всі. */
export function bigPairs(addend: Addend, range: readonly [number, number] = [11, 99]): [number, number][] {
  const lo = Math.max(11, range[0]);
  const hi = Math.max(lo, Math.min(99, range[1]));
  const out: [number, number][] = [];
  if (addend === 'tens') {
    const upper = Math.max(1, Math.min(8, Math.floor(hi / 10)));
    for (const t of span(Math.min(upper, Math.max(1, Math.ceil(lo / 10))), upper)) for (const u of span(1, (BIG_MAX - t * 10) / 10)) out.push([t * 10, u * 10]);
  } else if (addend === 'ten') {
    for (const a of span(lo, Math.min(hi, BIG_MAX - 10))) if (a % 10 !== 0) out.push([a, 10]);
  } else if (addend === 'ones') {
    for (const a of span(Math.max(lo, 21), hi)) if (a % 10 <= 8) for (const b of span(1, 9 - (a % 10))) out.push([a, b]);
  } else {
    for (const a of span(Math.max(lo, 21), hi)) if (a % 10 >= 2 && a + 10 - (a % 10) <= 99) for (const b of span(10 - (a % 10), Math.min(9, 99 - a))) out.push([a, b]);
  }
  return out;
}

/** Розклади суми — як splitSum / splitNoBridge (games/ileRazem). */
function sumPairs(spec: { sum: readonly [number, number]; noBridge?: boolean; doubles?: boolean; order?: 'any' | 'bigFirst' | 'smallFirst' }): [number, number][] {
  const lo = Math.max(spec.noBridge ? NO_BRIDGE_MIN_SUM : SUM_MIN, spec.sum[0]);
  const hi = Math.max(lo, Math.min(SUM_MAX, spec.sum[1]));
  const out: [number, number][] = [];
  for (const s of span(lo, hi)) {
    if (spec.noBridge) for (const a of span(11, Math.max(11, s - 1))) out.push([a, s - a]);
    else if (spec.doubles) out.push(s % 2 === 0 ? [s / 2, s / 2] : [(s + (s + 1 <= hi ? 1 : -1)) / 2, (s + (s + 1 <= hi ? 1 : -1)) / 2]);
    else for (const a of span(spec.order === 'bigFirst' ? Math.ceil(s / 2) : 1, spec.order === 'smallFirst' ? Math.max(1, Math.floor(s / 2)) : s - 1)) out.push([a, s - a]);
  }
  return out;
}

const GAMES: { [G in TaskSpec['game']]?: (spec: SpecOf<G>, world: WorldKey) => DomainInstance[] } = {
  policzIDotknij: (spec, world) =>
    WORLD_OBJECT_IDS[world].flatMap((object) => span(...spec.count).map((count) => ({ fields: { game: spec.game, object, count }, assist: `${object} ${count}` }))),

  blysk: (spec) =>
    span(...spec.count).flatMap((count) =>
      span(1, 40).map((seed) => {
        const groups = groupSizes(flashLayout({ pattern: spec.pattern, count, seed }));
        return { fields: { game: spec.game, groups, exposureMs: 0 }, assist: groups.join() };
      }),
    ),

  nakarmZwierzaka: (spec) =>
    ANIMAL_IDS.flatMap((animal) =>
      FOOD_IDS.flatMap((food) => span(...spec.count).map((n) => ({ fields: { game: spec.game, animal, food, n, boxes: spec.boxes === true }, assist: `${food} ${n} ${spec.boxes === true}` }))),
    ),

  // похвала називає кількість кожного набору; для перебору досить пар із сусіднім числом — кожне число звучить окремо
  cyfraIObrazek: (spec) =>
    span(...spec.numbers).map((n) => {
      const other = n === spec.numbers[1] ? n - 1 : n + 1;
      return { fields: { game: spec.game, sets: [{ count: n }, { count: Math.max(0, other) }], correct: [0, 1] }, assist: `${n}` };
    }),

  zgubionyWagonik: (spec) => {
    const backwards = spec.backwards === true;
    const { length, step } = spec;
    const [lo, hi] = firstRange(spec.range, length, step, backwards);
    const gaps = spec.gap === 'end' ? [length - 1] : spec.gap === 'start' ? [0] : spec.gap === 'middle' ? span(1, length - 2) : span(0, length - 1);
    return span(Math.ceil(Math.max(lo, step === 10 ? 10 : 0) / step), Math.floor(hi / step)).flatMap((k) =>
      gaps.map((gapIndex) => {
        const numbers = trainNumbers(k * step, length, step, backwards);
        return { fields: { game: spec.game, numbers, gapIndex, missing: numbers[gapIndex], backwards }, assist: `${numbers.join()} ${gapIndex}` };
      }),
    );
  },

  // «Miś ma pięć marchewek» залежить від тваринки, предмета й числа окремо — досить кожного числа діапазону з одним суперником
  ktoMaWiecej: (spec) => {
    const [lo, hi] = spec.count;
    const maxDiff = Math.max(1, hi - lo);
    const d = clamp(spec.diff[0], 1, maxDiff);
    const equalPossible = (spec.equal ?? 0) > 0;
    const pairs: [number, number][] = [];
    for (const n of span(lo, hi)) {
      if (n + d <= hi) pairs.push([n, n + d], [n + d, n]);
      if (equalPossible && n >= Math.min(Math.max(lo, 1), hi)) pairs.push([n, n]);
    }
    const asks = spec.ask === 'mixed' ? (['more', 'less'] as const) : [spec.ask];
    return ANIMAL_IDS.flatMap((animal, i) =>
      PILE_OBJECTS.flatMap((item) =>
        pairs.flatMap((counts) =>
          asks.map((ask) => ({
            fields: { game: spec.game, animals: [animal, ANIMAL_IDS[(i + 1) % ANIMAL_IDS.length] as AnimalId], item, counts, ask, show: spec.show, equalPossible, correct: correctChoice(counts, ask) },
            assist: `${animal} ${item} ${counts.join()} ${ask} ${spec.show}`,
          })),
        ),
      ),
    );
  },

  autobusDziesiatka: (spec) => {
    const capacity = capacityOf(spec.floors);
    const lo = clamp(spec.count[0], 0, capacity);
    const hi = Math.max(lo, Math.min(capacity, spec.count[1]));
    const asks = spec.ask === 'mixed' ? (['full', 'empty'] as const) : [spec.ask];
    return span(lo, hi).flatMap((passengers) =>
      asks.map((ask) => ({ fields: { game: spec.game, passengers, capacity, ask, exposureMs: 0 }, assist: `${passengers} ${capacity} ${ask}` })),
    );
  },

  domekLiczb: (spec) => {
    const lo = Math.max(WHOLE_MIN, spec.whole[0]);
    return span(lo, Math.max(lo, Math.min(WHOLE_MAX, spec.whole[1]))).flatMap((whole) =>
      span(1, whole - 1).map((known) => ({ fields: { game: spec.game, whole, known }, assist: `${whole} ${known}` })),
    );
  },

  ileRazem: (spec, world) =>
    WORLD_OBJECT_IDS[world].flatMap((object) =>
      sumPairs(spec).map(([a, b]) => ({ fields: { game: spec.game, object, a, b, symbols: spec.symbols, lid: spec.lid }, assist: `${a} ${b} ${spec.lid}` })),
    ),

  skokiZabki: (spec) => {
    if (spec.vehicle === 'rocket') {
      return bigPairs(spec.addend ?? 'ones', spec.start).map(([start, jumps]) => ({ fields: { game: spec.game, vehicle: 'rocket', start, jumps }, assist: `rocket ${start} ${jumps}` }));
    }
    const jLo = Math.max(1, spec.jumps[0]);
    return span(jLo, Math.max(jLo, Math.min(spec.jumps[1], spec.max))).flatMap((jumps) => {
      const sLo = Math.max(0, Math.min(spec.start[0], spec.max - jumps));
      return span(sLo, Math.max(sLo, Math.min(spec.start[1], spec.max - jumps))).map((start) => ({
        fields: { game: spec.game, vehicle: 'frog', start, jumps },
        assist: `frog ${start} ${jumps}`,
      }));
    });
  },

  zrobDziesiatke: (spec) => {
    const lo = clamp(spec.known[0], 1, TEN - 1);
    const known = span(lo, Math.max(lo, Math.min(spec.known[1], TEN - 1)));
    if (!spec.bridge) return known.map((k) => ({ fields: { game: spec.game, known: k, add: TEN - k, bridge: false }, assist: `${k}` }));
    const [bLo, bHi] = spec.add ?? [3, 9];
    return known.flatMap((k) => {
      const from = Math.max(bLo, TEN - k + 1);
      return span(from, Math.max(from, Math.min(bHi, TWENTY - k))).map((add) => ({ fields: { game: spec.game, known: k, add, bridge: true }, assist: `${k} ${add}` }));
    });
  },

  historyjki: (spec) => {
    const pairs = spec.addend ? bigPairs(spec.addend).filter(([a, b]) => a + b >= spec.sum[0] && a + b <= spec.sum[1]) : sumPairs({ sum: spec.sum, noBridge: spec.noBridge });
    const kinds = spec.kind === 'mixed' ? (['join', 'combine'] as const) : [spec.kind];
    return kinds.flatMap((kind) =>
      STORY_OBJECTS.flatMap((object) =>
        (kind === 'join' ? [object] : STORY_OBJECTS.filter((o) => o !== object)).flatMap((other) =>
          pairs.map(([a, b]) => ({ fields: { game: spec.game, kind, object, other, a, b }, assist: `${a} ${b}` })),
        ),
      ),
    );
  },

  paczkiPoDziesiec: (spec, world) => {
    const cap = spec.mode === 'loose' ? LOOSE_MAX : PACK_MAX;
    const lo = Math.max(PACK_MIN, Math.min(spec.total[0], cap));
    return WORLD_OBJECT_IDS[world].flatMap((object) =>
      span(lo, Math.max(lo, Math.min(spec.total[1], cap))).map((total) => ({ fields: { game: spec.game, object, total, mode: spec.mode }, assist: `${total}` })),
    );
  },

  tajemniczaTablica: (spec) => {
    const max = clamp(spec.range[1], 10, CHART_MAX);
    const lo = clamp(spec.range[0], CHART_MIN, max);
    const base = { game: spec.game, mode: spec.mode, target: 0, delta: 0, digit: 0, paintSet: [] as number[] };
    if (spec.mode === 'paint') {
      const least = Math.min(3, Math.floor(max / 10));
      return span(0, 9)
        .filter((digit) => numbersEndingWith(digit, max).length >= least)
        .map((digit) => ({ fields: { ...base, digit, paintSet: numbersEndingWith(digit, max) }, assist: `paint ${digit} ${max}` }));
    }
    if (spec.mode !== 'neighbors') return span(lo, max).map((target) => ({ fields: { ...base, target }, assist: `${spec.mode} ${target}` }));
    const steps = spec.step === 'mixed' ? [1, 10] : spec.step === 'ten' ? [10] : [1];
    const signs = spec.direction === 'mixed' ? [1, -1] : spec.direction === 'less' ? [-1] : [1];
    return steps.flatMap((step) =>
      signs.flatMap((sign) => {
        const from = Math.max(lo, sign < 0 ? step + 1 : CHART_MIN);
        const to = sign > 0 ? max - step : max;
        const targets = from > to ? [[Math.max(lo, CHART_MIN + 1), 1] as const] : span(from, to).map((target) => [target, sign * step] as const);
        return targets.map(([target, delta]) => ({ fields: { ...base, target, delta }, assist: `n ${target} ${delta}` }));
      }),
    );
  },
};

/** Усі завдання, які може дати `spec` у світі `world` (лише поля, потрібні реплікам). */
export function instancesOf(spec: TaskSpec, world: WorldKey): DomainInstance[] {
  const list = GAMES[spec.game] as ((s: TaskSpec, w: WorldKey) => DomainInstance[]) | undefined;
  if (!list) throw new Error(`gameDomains: немає перебору для гри ${spec.game}`);
  return list(spec, world);
}
