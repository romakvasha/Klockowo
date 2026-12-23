// Обчислення для вирізок (cuts.mjs) у потоках: частини кожного запису, найзвичніша вимова кожної частини, складене речення ↔ ціле.
import { CEPS, crop, cropFrames, features, find, HOP_S, loudness, median, quietest, semitones, soundRange, SR, unlike } from './sound.mjs';

/** Місце різу між словами `i` та `i + 1`: найтихіше в паузі, а де паузи немає — біля самої межі звуків. */
function between(x, words, i) {
  const [end, start] = [words[i].to, words[i + 1].from];
  return start - end > 0.03 ? quietest(x, end - 0.01, start + 0.01) : quietest(x, start - 0.03, start + 0.025);
}

/** Висота голосу, півтони від 200 Гц: уся частина, її перша й остання третина; NaN — тону майже немає. */
function tones({ hz }) {
  const voiced = [...hz].filter(Boolean).map((v) => semitones(v, 200));
  const third = Math.max(3, Math.floor(voiced.length / 3));
  return voiced.length > 5 ? [median(voiced), median(voiced.slice(0, third)), median(voiced.slice(-third))] : [NaN, NaN, NaN];
}

/** items: [{ file, x, spans — межі слів за кількома моделями, parts: [{ key, words — скільки слів }] }] → частини кожного запису. */
export function takesOf(items) {
  return items.map(({ file, x, spans, parts }) => {
    const frames = features(x);
    const end = x.length / SR;
    const [zero] = soundRange(x);
    // перший звук запису — точка відліку вирізок: тихий, розмитий початок різні браузери почують по-різному
    const shaky = Math.abs(soundRange(x, 0, end, 1.15)[0] - soundRange(x, 0, end, 0.85)[0]);
    let word = 0;
    return parts.map(({ key, words: count }) => {
      const [i, j] = [word, (word += count)];
      const cuts = spans.map((words) => [i === 0 ? 0 : between(x, words, i - 1), j === words.length ? end : between(x, words, j - 1)]);
      const sounds = cuts.map(([from, to]) => soundRange(x, from, to));
      const [[from, to]] = cuts;
      const [[first, last]] = sounds;
      const a = Math.round(first / HOP_S);
      const own = cropFrames(frames, a, Math.min(frames.n, Math.max(a + 5, Math.round(last / HOP_S) - 2)));
      const loud = own.db.reduce((max, v) => Math.max(max, v), -90);
      return {
        key, file, zero, shaky, from, to, first, last, loud,
        tones: tones(own),
        /** Гучність у місцях різу, дБ від найгучнішого; край запису — тиша. */
        edges: [i === 0 ? -90 : loudness(x, from, from + 0.008) - loud, j === spans[0].length ? -90 : loudness(x, to - 0.008, to) - loud],
        /** На скільки розходяться моделі, де частина починається й закінчується, с. */
        unsure: Math.max(...sounds.flatMap(([s, e]) => [Math.abs(s - first), Math.abs(e - last)])),
        frames: { n: own.n, mfcc: own.mfcc.slice(0, own.n * CEPS) },
      };
    });
  });
}

const OTHERS = 10; // з кількома вимовами досить порівняти
const orNone = (values) => (values.length > 0 ? median(values) : NaN);
/** Різниця тону, півтони: уся частина важить удвічі більше за кожен край; тону не чути — помірна. */
export function toneGap(a, b) {
  const [all, start, end] = a.map((v, i) => (Number.isFinite(v - b[i]) ? Math.min(8, Math.abs(v - b[i])) : 2));
  return (2 * all + start + end) / 4;
}

/** Наскільки кожна вимова відрізняється від решти вимов тієї самої частини: groups — [[частина, …], …] → ті самі списки оцінок. */
export function compareTakes(groups) {
  return groups.map((list) =>
    list.map((take) => {
      const others = list.filter((other) => other.file !== take.file).slice(0, OTHERS);
      const sounds = others.map((other) => unlike(take.frames, other.frames));
      return {
        others: others.length,
        unlike: orNone(sounds),
        closest: Math.min(...sounds),
        tone: orNone(others.map((other) => toneGap(take.tones, other.tones))),
        longer: orNone(others.map((other) => Math.log2((take.last - take.first) / (other.last - other.first)))),
        louder: orNone(others.map((other) => take.loud - other.loud)),
      };
    }),
  );
}

/** Чи звучать у частині ті самі слова, що й в окремому записі: [{ x — окремий запис, part: { x, from, to } }] → несхожість. */
export function findWords(jobs) {
  return jobs.map(({ x, part }) => find(features(crop(x, ...soundRange(x)), false), features(crop(part.x, part.from, part.to), false)).cost);
}

/** Складене речення ↔ його цілий запис: [{ joined, whole }] → { cost — несхожість, longer — у скільки разів довше }. */
export function compareSentences(jobs) {
  return jobs.map(({ joined, whole }) => {
    const [made, target] = [joined, whole].map((x) => features(crop(x, ...soundRange(x)), false));
    return { cost: find(made, target).cost, longer: made.n / target.n };
  });
}
