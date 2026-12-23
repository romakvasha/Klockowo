// Вимірювання записів без слухання (V10c): де в реченні звучить слово, де найтихіше місце для різу, як іде тон.
// Розкодовує mp3 headless Chrome (через tools/shot.mjs), далі — MFCC і DTW. Користується measure.mjs; межі вирізок проби знайдено так само:
//   зразок слова з одного запису → find() в іншому → quietest() поруч із знайденим початком чи кінцем.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './eleven.mjs';

export const SR = 24000;
/** Крок кадрів, с. */
export const HOP_S = 0.005;
const HOP = Math.round(SR * HOP_S);
const WIN = Math.round(SR * 0.025);
const FFT = 1024;

/** Виконати JS на сторінці в headless Chrome; `js` повертає { назва: base64 із 16-бітним звуком }. */
export function pcmFrom(url, js) {
  const out = execFileSync('node', [`${ROOT}tools/shot.mjs`, `--url=${url}`, '--w=400', '--h=300', '--wait=150', `--json=${js}`], { maxBuffer: 1 << 29, encoding: 'utf8' });
  const samples = (base64) => {
    const bytes = Buffer.from(base64, 'base64');
    return Float32Array.from(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), (v) => v / 32768);
  };
  return Object.fromEntries(Object.entries(JSON.parse(out)).map(([name, base64]) => [name, samples(base64)]));
}
/** JS для сторінки: Float32Array → base64 із 16-бітним звуком. */
export const TO_BASE64 = `const toBase64=(d)=>{const u=new Uint8Array(Int16Array.from(d,(v)=>Math.max(-32768,Math.min(32767,Math.round(v*32767)))).buffer);let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode(...u.subarray(k,k+32768));return btoa(s)};`;

/** { назва: mp3 у base64 } → { назва: Float32Array, моно, SR }. */
export function decode(clips) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kl-sound-'));
  try {
    const page = path.join(dir, 'clips.html');
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><script>const CLIPS=${JSON.stringify(clips)}</script>`);
    return pcmFrom(
      pathToFileURL(page).href,
      `(async()=>{${TO_BASE64}const out={};for(const [name,b] of Object.entries(CLIPS)){const buffer=await new OfflineAudioContext(1,1,${SR}).decodeAudioData(Uint8Array.from(atob(b),(c)=>c.charCodeAt(0)).buffer);out[name]=toBase64(buffer.getChannelData(0))}return out})()`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------- Ознаки ----------
const HANN = Float64Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)));
function spectrum(frame) {
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  re.set(frame);
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= FFT; len <<= 1) {
    for (let i = 0; i < FFT; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos((-2 * Math.PI * k) / len);
        const s = Math.sin((-2 * Math.PI * k) / len);
        const [p, q] = [i + k, i + k + len / 2];
        const [xr, xi] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c];
        [re[q], im[q], re[p], im[p]] = [re[p] - xr, im[p] - xi, re[p] + xr, im[p] + xi];
      }
    }
  }
  return re.slice(0, FFT / 2).map((v, i) => v * v + im[i] * im[i]);
}
const BANDS = 32;
const mel = (hz) => 2595 * Math.log10(1 + hz / 700);
const EDGES = Array.from({ length: BANDS + 2 }, (_, i) => (700 * (10 ** ((mel(80) + ((mel(8000) - mel(80)) * i) / (BANDS + 1)) / 2595) - 1) * FFT) / SR);
function mfccOf(power) {
  const logs = Array.from({ length: BANDS }, (_, b) => {
    const [lo, mid, hi] = [EDGES[b], EDGES[b + 1], EDGES[b + 2]];
    let sum = 0;
    for (let k = Math.floor(lo); k <= Math.ceil(hi); k++) sum += Math.max(0, k <= mid ? (k - lo) / (mid - lo) : (hi - k) / (hi - mid)) * power[k];
    return Math.log(sum + 1e-7);
  });
  return Array.from({ length: 13 }, (_, c) => logs.reduce((sum, v, b) => sum + v * Math.cos((Math.PI * (c + 1) * (b + 0.5)) / BANDS), 0));
}
/** Висота тону, Гц, або 0 (автокореляція, 110–420 Гц, вікно 30 мс). */
function pitchAt(x, at) {
  const size = Math.round(SR * 0.03);
  if (at + size + SR / 110 > x.length) return 0;
  let best = 0;
  let lag = 0;
  for (let l = Math.floor(SR / 420); l <= Math.ceil(SR / 110); l++) {
    let [ab, aa, bb] = [0, 0, 0];
    for (let i = 0; i < size; i += 2) {
      const [a, b] = [x[at + i], x[at + i + l] ?? 0];
      ab += a * b;
      aa += a * a;
      bb += b * b;
    }
    const r = ab / Math.sqrt(aa * bb + 1e-12);
    if (r > best + 0.02) [best, lag] = [r, l];
  }
  return best > 0.6 ? SR / lag : 0;
}
/** Кадри кожні HOP_S: { mfcc, db, hz } (hz = 0 — тону немає). */
export function features(x) {
  const frames = [];
  for (let at = 0; at + WIN <= x.length; at += HOP) {
    const frame = HANN.map((w, i) => w * x[at + i]);
    const energy = frame.reduce((sum, _, i) => sum + x[at + i] ** 2, 0) / WIN;
    frames.push({ mfcc: mfccOf(spectrum(frame)), db: 10 * Math.log10(energy + 1e-9), hz: 0 });
  }
  const top = frames.reduce((max, f) => Math.max(max, f.db), -90);
  frames.forEach((f, i) => f.db > top - 28 && (f.hz = pitchAt(x, i * HOP)));
  return frames;
}

// ---------- Пошук і межі ----------
const distance = (a, b) => Math.sqrt(a.mfcc.reduce((sum, v, i) => sum + (v - b.mfcc[i]) ** 2, 0));
/** Де в `hay` звучить `needle` (DTW із вільними краями): { from, to } — кадри, cost — несхожість (менше — ближче). */
export function find(needle, hay) {
  const width = hay.length;
  let cost = Float64Array.from(hay, (h) => distance(needle[0], h));
  let start = Int32Array.from(hay, (_, j) => j);
  for (const frame of needle.slice(1)) {
    const next = new Float64Array(width);
    const origin = new Int32Array(width);
    for (let j = 0; j < width; j++) {
      let [best, from] = [cost[j], start[j]];
      if (j > 0 && cost[j - 1] <= best) [best, from] = [cost[j - 1], start[j - 1]];
      if (j > 0 && next[j - 1] < best) [best, from] = [next[j - 1], origin[j - 1]];
      next[j] = best + distance(frame, hay[j]);
      origin[j] = from;
    }
    [cost, start] = [next, origin];
  }
  const perFrame = (j) => cost[j] / (needle.length + j - start[j]);
  let to = 0;
  for (let j = 1; j < width; j++) if (perFrame(j) < perFrame(to)) to = j;
  return { from: start[to], to, cost: perFrame(to) };
}
/** Перший і останній звук, с: поріг гри (2 % піка), без запасу. */
export function soundRange(x) {
  const threshold = Math.max(0.006, x.reduce((max, v) => Math.max(max, Math.abs(v)), 0) * 0.02);
  const loud = (v) => Math.abs(v) >= threshold;
  return [x.findIndex(loud) / SR, x.findLastIndex(loud) / SR];
}
/** Найтихіші 8 мс між `from` і `to`, с — тут і різати. */
export function quietest(x, from, to) {
  const size = Math.round(SR * 0.008);
  let [best, least] = [from, Infinity];
  for (let t = Math.max(0, from); t <= to; t += 0.002) {
    const at = Math.round(t * SR);
    const sum = x.subarray(at, at + size).reduce((s, v) => s + Math.abs(v), 0);
    if (sum < least) [best, least] = [t + 0.004, sum];
  }
  return best;
}
export const crop = (x, from, to) => x.slice(Math.max(0, Math.round(from * SR)), Math.round(to * SR));
export const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? NaN;
/** Наскільки `a` вище за `b`, півтони. */
export const semitones = (a, b) => 12 * Math.log2(a / b);
