// Де в записі звучить кожне слово (V10c2): вирівнювання за звуками мови. Модель — приховані марковські стани, по три на звук, і тиша між словами;
// вчиться вона тут-таки, на самих записах цієї мови (навчання за найкращим шляхом Вітербі), тож ні готових моделей, ні бібліотек не треба.
import { phonesOf } from './phones.mjs';
import { CEPS, features, HOP_S, soundRange } from './sound.mjs';

const STATES = 3; // початок, середина й кінець звуку
const D = 2 * (CEPS + 1); // MFCC і гучність, а ще їхня зміна
const SILENCE = 0; // номер стану тиші
const DELTA = 3; // зміна — різниця кадрів ±15 мс

const wordsIn = (text) => text.replace(/[,.!?—–]/g, ' ').split(/\s+/).filter(Boolean);

// ---------- У потоках ----------
/** Записи цього потоку: { group — яка модель на ньому вчиться, first — номер першого кадру, n, frames: n × D, rows — стани речення по порядку }. */
let mine = [];

/** Кадри від першого звуку до останнього. */
function observe(x) {
  const f = features(x, false);
  const [a, z] = soundRange(x);
  const first = Math.max(0, Math.round(a / HOP_S - 4));
  const n = Math.min(f.n, Math.round(z / HOP_S - 2)) - first;
  const top = f.db.reduce((max, v) => Math.max(max, v), -90);
  const value = (t, c) => {
    const at = Math.max(0, Math.min(f.n - 1, t));
    return c < CEPS ? f.mfcc[at * CEPS + c] : Math.max(-60, f.db[at] - top);
  };
  const frames = new Float32Array(n * D);
  for (let t = 0; t < n; t++) {
    for (let c = 0; c <= CEPS; c++) {
      frames[t * D + c] = value(first + t, c);
      frames[t * D + CEPS + 1 + c] = value(first + t + DELTA, c) - value(first + t - DELTA, c);
    }
  }
  return { first, n, frames };
}

/** Стани речення: { state, word } — звуки кожного слова, а між словами — необов'язкова тиша (word = −1). */
function statesOf(text, lang, ids) {
  return wordsIn(text).flatMap((word, w) => [
    ...(w > 0 ? [{ state: SILENCE, word: -1 }] : []),
    ...phonesOf(lang, word).flatMap((phone, p) => Array.from({ length: STATES }, (_, s) => ({ state: ids.get(phone) + s, word: w, starts: p === 0 && s === 0 }))),
  ]);
}

export function load(items, lang, ids) {
  mine = items.map(({ text, x, group }) => ({ group, ...observe(x), rows: statesOf(text, lang, ids) }));
  return items.map(() => true);
}

/** Найкращий шлях: у якому стані кожен кадр. Тишу між словами можна й перестрибнути. */
function viterbi({ n, frames, rows }, model) {
  const costs = new Map();
  const costOf = (state) => {
    let cost = costs.get(state);
    if (cost) return cost;
    cost = new Float64Array(n);
    for (let t = 0; t < n; t++) {
      let sum = 0;
      for (let d = 0, p = t * D, q = state * D; d < D; d++, p++, q++) sum += (frames[p] - model.mean[q]) ** 2 * model.inverse[q];
      cost[t] = 0.5 * sum + model.base[state];
    }
    costs.set(state, cost);
    return cost;
  };
  const back = [];
  let [before, last] = [null, null]; // суми двох попередніх рядків
  for (const [r, { state, starts }] of rows.entries()) {
    const cost = costOf(state);
    const now = new Float64Array(n);
    const from = new Uint8Array(n); // 0 — той самий стан, 1 — попередній, 2 — через тишу
    const skip = starts && rows[r - 1]?.state === SILENCE ? before : null;
    for (let t = 0; t < n; t++) {
      let best = r === 0 && t === 0 ? 0 : Infinity;
      if (t > 0) {
        if (now[t - 1] < best) best = now[t - 1];
        if (last && last[t - 1] < best) [best, from[t]] = [last[t - 1], 1];
        if (skip && skip[t - 1] < best) [best, from[t]] = [skip[t - 1], 2];
      }
      now[t] = best + cost[t];
    }
    back.push(from);
    [before, last] = [last, now];
  }
  const path = new Int32Array(n);
  for (let t = n - 1, r = rows.length - 1; t >= 0; t--) {
    path[t] = r;
    r -= back[r][t];
  }
  return path;
}

/** Перше коло: звуки порівну на весь запис, а що тихіше −40 дБ — тиша. */
function evenly({ n, frames, rows }) {
  const spoken = rows.flatMap((row, r) => (row.state === SILENCE ? [] : [r]));
  const silent = rows.findIndex((row) => row.state === SILENCE);
  return Int32Array.from({ length: n }, (_, t) => (silent >= 0 && frames[t * D + CEPS] < -40 ? silent : spoken[Math.floor((t * spoken.length) / n)]));
}

/** Одне коло навчання на записах `group`: суми для кожного стану (null — ще без моделі). */
export function learn(model, size, group) {
  const sums = { n: new Float64Array(size), x: new Float64Array(size * D), xx: new Float64Array(size * D) };
  for (const item of mine) {
    if (item.group !== group) continue;
    const path = model ? viterbi(item, model) : evenly(item);
    for (let t = 0; t < item.n; t++) {
      const { state } = item.rows[path[t]];
      sums.n[state]++;
      for (let d = 0, p = t * D, q = state * D; d < D; d++, p++, q++) {
        sums.x[q] += item.frames[p];
        sums.xx[q] += item.frames[p] ** 2;
      }
    }
  }
  return sums;
}

/** Межі слів кожного запису за кожною моделлю: [{ from, to }], с. */
export function spans(_, models) {
  return mine.map((item) =>
    models.map((model) => {
      const words = [];
      viterbi(item, model).forEach((r, t) => {
        const { word } = item.rows[r];
        if (word < 0) return;
        words[word] ??= { from: (item.first + t) * HOP_S, to: 0 };
        words[word].to = (item.first + t + 1) * HOP_S;
      });
      return words;
    }),
  );
}

// ---------- Головний потік ----------
/** Середні й розкид кожного стану; рідкісному стану — загальний розкид. */
function modelOf(parts, size) {
  const total = (pick) => parts.reduce((sum, part) => sum.map((v, i) => v + pick(part)[i]), new Float64Array(pick(parts[0]).length));
  const [n, x, xx] = [total((p) => p.n), total((p) => p.x), total((p) => p.xx)];
  const all = n.reduce((a, b) => a + b, 0);
  const overall = Array.from({ length: D }, (_, d) => {
    let [sum, squares] = [0, 0];
    for (let s = 0; s < size; s++) {
      sum += x[s * D + d];
      squares += xx[s * D + d];
    }
    return { mean: sum / all, spread: squares / all - (sum / all) ** 2 };
  });
  const model = { mean: new Float64Array(size * D), inverse: new Float64Array(size * D), base: new Float64Array(size) };
  for (let s = 0; s < size; s++) {
    for (let d = 0; d < D; d++) {
      const i = s * D + d;
      const mean = n[s] > 0 ? x[i] / n[s] : overall[d].mean;
      const spread = n[s] > 5 ? Math.max(xx[i] / n[s] - mean * mean, overall[d].spread * 0.02) : overall[d].spread;
      model.mean[i] = mean;
      model.inverse[i] = 1 / spread;
      model.base[s] += 0.5 * Math.log(spread);
    }
  }
  return model;
}

/** Межі слів у записах `items` ([{ text, x }]) — за двома моделями, навченими на різних половинах записів: де вони згодні, там межа певна.
 *  → для кожного запису [[{ from, to }, …], [{ from, to }, …]], с. */
export async function alignWords(pool, lang, items, { rounds = 12, models = 2 } = {}) {
  const ids = new Map();
  for (const { text } of items) for (const word of wordsIn(text)) for (const phone of phonesOf(lang, word)) if (!ids.has(phone)) ids.set(phone, 1 + ids.size * STATES);
  const size = 1 + ids.size * STATES;
  await pool.map(import.meta.url, 'load', items.map(({ text, x }, i) => ({ text, x, group: i % models })), lang, ids);
  const learned = [];
  for (let group = 0; group < models; group++) {
    let model = null;
    for (let i = 0; i < rounds; i++) model = modelOf(await pool.each(import.meta.url, 'learn', () => [model, size, group]), size);
    learned.push(model);
  }
  return pool.map(import.meta.url, 'spans', items.map(() => 0), learned);
}
