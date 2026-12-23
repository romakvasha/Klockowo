// mp3 → звук: розкодовує headless Chrome (через tools/shot.mjs) — свого декодера в Node немає, а Chrome чує те саме, що й гра.
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ROOT } from './eleven.mjs';
import { SR } from './sound.mjs';

const run = promisify(execFile);

/** Виконати JS на сторінці в headless Chrome; `js` повертає { назва: base64 із 16-бітним звуком } → { назва: Float32Array }.
 *  Пам'ять спільна (SharedArrayBuffer): потоки pool.mjs читають звук без копіювання. */
export async function pcmFrom(url, js) {
  const { stdout } = await run('node', [`${ROOT}tools/shot.mjs`, `--url=${url}`, '--w=400', '--h=300', '--wait=150', `--json=${js}`], { maxBuffer: 1 << 29, encoding: 'utf8' });
  const samples = (base64) => {
    const bytes = Buffer.from(base64, 'base64');
    const out = new Float32Array(new SharedArrayBuffer(bytes.length * 2));
    for (let i = 0; i < out.length; i++) out[i] = bytes.readInt16LE(i * 2) / 32768;
    return out;
  };
  return Object.fromEntries(Object.entries(JSON.parse(stdout)).map(([name, base64]) => [name, samples(base64)]));
}
/** JS для сторінки: Float32Array → base64 із 16-бітним звуком. */
export const TO_BASE64 = `const toBase64=(d)=>{const u=new Uint8Array(Int16Array.from(d,(v)=>Math.max(-32768,Math.min(32767,Math.round(v*32767)))).buffer);let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode(...u.subarray(k,k+32768));return btoa(s)};`;

const DECODE = `(async()=>{${TO_BASE64}const out={};for(const [name,b] of Object.entries(CLIPS)){const buffer=await new OfflineAudioContext(1,1,${SR}).decodeAudioData(Uint8Array.from(atob(b),(c)=>c.charCodeAt(0)).buffer);out[name]=toBase64(buffer.getChannelData(0))}return out})()`;

async function decodeBatch(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'kl-sound-'));
  try {
    const page = path.join(dir, 'clips.html');
    const clips = Object.fromEntries(files.map(([name, file]) => [name, readFileSync(file).toString('base64')]));
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><script>const CLIPS=${JSON.stringify(clips)}</script>`);
    return await pcmFrom(pathToFileURL(page).href, DECODE);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** [[назва, шлях до mp3], …] → { назва: Float32Array, моно, SR }; кілька браузерів одночасно. */
export async function decode(files, { browsers = 5, batch = 120 } = {}) {
  const out = {};
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const from = next;
      next += batch;
      Object.assign(out, await decodeBatch(files.slice(from, from + batch)));
    }
  };
  await Promise.all(Array.from({ length: browsers }, worker));
  return out;
}
