// Звук без слухання (V10c, V10c2): ознаки звучання (MFCC), гучність, тон, пошук однієї вимови в іншій (DTW), найтихіше місце для різу.
// Звук — Float32Array, моно, SR (розкодовує decode.mjs). Без залежностей: ці ж функції працюють у потоках (pool.mjs).
export const SR = 24000;
/** Крок кадрів, с. */
export const HOP_S = 0.005;
/** Коефіцієнтів MFCC у кадрі. */
export const CEPS = 13;
const HOP = Math.round(SR * HOP_S);
const WIN = Math.round(SR * 0.025);
const FFT = 1024;
const BANDS = 32;

// ---------- Спектр ----------
const HANN = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)));
const COS = Float64Array.from({ length: FFT / 2 }, (_, k) => Math.cos((-2 * Math.PI * k) / FFT));
const SIN = Float64Array.from({ length: FFT / 2 }, (_, k) => Math.sin((-2 * Math.PI * k) / FFT));
const BITS = Math.log2(FFT);
const REVERSED = Uint16Array.from({ length: FFT }, (_, i) => Array.from({ length: BITS }, (_, b) => ((i >> b) & 1) << (BITS - 1 - b)).reduce((a, b) => a | b, 0));
const mel = (hz) => 2595 * Math.log10(1 + hz / 700);
const EDGES = Array.from({ length: BANDS + 2 }, (_, i) => (700 * (10 ** ((mel(80) + ((mel(8000) - mel(80)) * i) / (BANDS + 1)) / 2595) - 1) * FFT) / SR);
const FILTERS = Array.from({ length: BANDS }, (_, b) => {
  const [lo, mid, hi] = [EDGES[b], EDGES[b + 1], EDGES[b + 2]];
  const from = Math.floor(lo);
  return { from, weights: Array.from({ length: Math.ceil(hi) - from + 1 }, (_, i) => Math.max(0, from + i <= mid ? (from + i - lo) / (mid - lo) : (hi - from - i) / (hi - mid))) };
});
const DCT = Array.from({ length: CEPS }, (_, c) => Float64Array.from({ length: BANDS }, (_, b) => Math.cos((Math.PI * (c + 1) * (b + 0.5)) / BANDS)));
const re = new Float64Array(FFT);
const im = new Float64Array(FFT);
const logs = new Float64Array(BANDS);

/** MFCC одного кадру — у `out` з місця `at`. */
function mfcc(x, start, out, at) {
  for (let i = 0; i < FFT; i++) {
    const j = REVERSED[i];
    re[i] = j < WIN && start + j < x.length ? x[start + j] * HANN[j] : 0;
    im[i] = 0;
  }
  for (let len = 2; len <= FFT; len <<= 1) {
    const half = len >> 1;
    const step = FFT / len;
    for (let i = 0; i < FFT; i += len) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step];
        const s = SIN[k * step];
        const p = i + k;
        const q = p + half;
        const xr = re[q] * c - im[q] * s;
        const xi = re[q] * s + im[q] * c;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
      }
    }
  }
  for (let b = 0; b < BANDS; b++) {
    const { from, weights } = FILTERS[b];
    let sum = 0;
    for (let i = 0, k = from; i < weights.length; i++, k++) sum += weights[i] * (re[k] * re[k] + im[k] * im[k]);
    logs[b] = Math.log(sum + 1e-7);
  }
  for (let c = 0; c < CEPS; c++) {
    let sum = 0;
    for (let b = 0; b < BANDS; b++) sum += logs[b] * DCT[c][b];
    out[at + c] = sum;
  }
}

/** Висота тону, Гц, або 0 (автокореляція, 110–420 Гц, вікно 30 мс). */
function pitchAt(x, at) {
  const size = Math.round(SR * 0.03);
  if (at + size + SR / 110 > x.length) return 0;
  let best = 0;
  let lag = 0;
  for (let l = Math.floor(SR / 420); l <= Math.ceil(SR / 110); l++) {
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = at; i < at + size; i += 2) {
      const a = x[i];
      const b = x[i + l] ?? 0;
      ab += a * b;
      aa += a * a;
      bb += b * b;
    }
    const r = ab / Math.sqrt(aa * bb + 1e-12);
    if (r > best + 0.02) {
      best = r;
      lag = l;
    }
  }
  return best > 0.6 ? SR / lag : 0;
}

/** Кадри кожні HOP_S: n — скільки, mfcc — n × CEPS, db — гучність, hz — тон (0 — немає; рахувати його найдовше, тож `pitch` = false — без нього). */
export function features(x, pitch = true) {
  const n = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1);
  const frames = { n, mfcc: new Float32Array(n * CEPS), db: new Float32Array(n), hz: new Float32Array(n) };
  for (let f = 0; f < n; f++) {
    let energy = 0;
    for (let i = f * HOP; i < f * HOP + WIN; i++) energy += x[i] ** 2;
    frames.db[f] = 10 * Math.log10(energy / WIN + 1e-9);
    mfcc(x, f * HOP, frames.mfcc, f * CEPS);
  }
  if (!pitch) return frames;
  const top = frames.db.reduce((max, v) => Math.max(max, v), -90);
  // тон — через кадр: за 10 мс він майже не змінюється
  for (let f = 0; f < n; f++) if (frames.db[f] > top - 28) frames.hz[f] = f % 2 === 1 && frames.hz[f - 1] ? frames.hz[f - 1] : pitchAt(x, f * HOP);
  return frames;
}
/** Кадри від `a` до `b` (без копіювання). */
export const cropFrames = ({ mfcc, db, hz }, a, b) => ({ n: b - a, mfcc: mfcc.subarray(a * CEPS, b * CEPS), db: db.subarray(a, b), hz: hz.subarray(a, b) });

// ---------- Порівняння ----------
function distance(a, i, b, j) {
  let sum = 0;
  for (let c = 0, p = i * CEPS, q = j * CEPS; c < CEPS; c++, p++, q++) sum += (a.mfcc[p] - b.mfcc[q]) ** 2;
  return Math.sqrt(sum);
}

/** Де в `hay` звучить `needle` (DTW із вільними краями): { from, to } — кадри, cost — несхожість (менше — ближче). */
export function find(needle, hay) {
  const width = hay.n;
  let cost = Float64Array.from({ length: width }, (_, j) => distance(needle, 0, hay, j));
  let start = Int32Array.from({ length: width }, (_, j) => j);
  for (let i = 1; i < needle.n; i++) {
    const next = new Float64Array(width);
    const origin = new Int32Array(width);
    for (let j = 0; j < width; j++) {
      let best = cost[j];
      let from = start[j];
      if (j > 0 && cost[j - 1] <= best) [best, from] = [cost[j - 1], start[j - 1]];
      if (j > 0 && next[j - 1] < best) [best, from] = [next[j - 1], origin[j - 1]];
      next[j] = best + distance(needle, i, hay, j);
      origin[j] = from;
    }
    [cost, start] = [next, origin];
  }
  const perFrame = (j) => cost[j] / (needle.n + j - start[j]);
  let to = 0;
  for (let j = 1; j < width; j++) if (perFrame(j) < perFrame(to)) to = j;
  return { from: start[to], to, cost: perFrame(to) };
}

/** Несхожість двох вимов того самого, від краю до краю (DTW), — та сама шкала, лише вдвічі більша: на крок, а не на кадр обох. */
export function unlike(a, b) {
  let cost = new Float64Array(b.n).fill(Infinity);
  let steps = new Float64Array(b.n);
  for (let i = 0; i < a.n; i++) {
    const next = new Float64Array(b.n);
    const count = new Float64Array(b.n);
    for (let j = 0; j < b.n; j++) {
      let best = i === 0 && j === 0 ? 0 : Infinity;
      let len = 0;
      if (cost[j] < best) [best, len] = [cost[j], steps[j]];
      if (j > 0 && next[j - 1] < best) [best, len] = [next[j - 1], count[j - 1]];
      if (j > 0 && cost[j - 1] < best) [best, len] = [cost[j - 1], steps[j - 1]];
      next[j] = best + distance(a, i, b, j);
      count[j] = len + 1;
    }
    [cost, steps] = [next, count];
  }
  return cost[b.n - 1] / steps[b.n - 1];
}

export const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? NaN;
/** Наскільки `a` вище за `b`, півтони. */
export const semitones = (a, b) => 12 * Math.log2(a / b);
/** Звичайна висота голосу, Гц; NaN — тону не чути. */
export const toneOf = ({ hz }) => median([...hz].filter(Boolean));

// ---------- Межі ----------
/** Перший і останній звук між `from` і `to`, с: поріг гри (2 % піка, speech/webAudioPlayer.ts), `strict` — у скільки разів суворіший. */
export function soundRange(x, from = 0, to = x.length / SR, strict = 1) {
  const a = Math.max(0, Math.round(from * SR));
  const z = Math.min(x.length, Math.round(to * SR));
  let peak = 0;
  for (let i = a; i < z; i++) peak = Math.max(peak, Math.abs(x[i]));
  const threshold = Math.max(0.006, peak * 0.02) * strict;
  let first = a;
  while (first < z && Math.abs(x[first]) < threshold) first++;
  let last = z - 1;
  while (last > first && Math.abs(x[last]) < threshold) last--;
  return first < last ? [first / SR, last / SR] : [from, to];
}

/** Гучність, дБ, між `from` і `to`, с. */
export function loudness(x, from, to) {
  const part = x.subarray(Math.max(0, Math.round(from * SR)), Math.max(0, Math.round(to * SR)));
  return 10 * Math.log10(part.reduce((sum, v) => sum + v * v, 0) / Math.max(1, part.length) + 1e-9);
}

/** Найтихіші 8 мс між `from` і `to`, с, — тут і різати. */
export function quietest(x, from, to) {
  const size = Math.round(SR * 0.008);
  let [best, least] = [from, Infinity];
  for (let t = Math.max(0, from); t <= to; t += 0.002) {
    const at = Math.round(t * SR);
    let sum = 0;
    for (let i = at; i < at + size && i < x.length; i++) sum += Math.abs(x[i]);
    if (sum < least) [best, least] = [t + 0.004, sum];
  }
  return best;
}
export const crop = (x, from, to) => x.slice(Math.max(0, Math.round(from * SR)), Math.round(to * SR));
