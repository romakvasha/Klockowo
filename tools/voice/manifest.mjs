// Маніфести записів — src/speech/voice/manifests/<мова>.json (частина збірки, V10h); самі mp3 — public/audio/<мова>/.
// Поруч <мова>.cuts.json — частини речень, вирізані з цих записів (cuts.mjs): { "…dodać pięć…": ["<файл>", від, до] }, секунди від першого звуку.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ROOT } from './eleven.mjs';

export const audioDir = (lang) => `${ROOT}public/audio/${lang}/`;
/** Шляхи від кореня проєкту (для git). */
export const manifestPath = (lang) => `src/speech/voice/manifests/${lang}.json`;
export const cutsPath = (lang) => `src/speech/voice/manifests/${lang}.cuts.json`;

const read = (path) => (existsSync(ROOT + path) ? JSON.parse(readFileSync(ROOT + path, 'utf8')) : null);
/** null — записів цієї мови ще немає. */
export const readManifest = (lang) => read(manifestPath(lang));
export const readCuts = (lang) => read(cutsPath(lang)) ?? {};

/** Windows буває на мить блокує файл (антивірус, npm run dev) — кілька спроб із паузою. */
function write(path, text) {
  for (let attempt = 1; ; attempt++) {
    try {
      return writeFileSync(ROOT + path, text);
    } catch (error) {
      if (attempt >= 20) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}
const sorted = (entries, lang) => Object.entries(entries).sort(([a], [b]) => a.localeCompare(b, lang));

export function writeManifest(lang, { clips, ...head }) {
  write(manifestPath(lang), `${JSON.stringify({ ...head, clips: Object.fromEntries(sorted(clips, lang)) }, null, 1)}\n`);
}
/** По вирізці в рядку: так у git видно, що змінилося. */
export function writeCuts(lang, cuts) {
  const lines = sorted(cuts, lang).map(([key, cut]) => ` ${JSON.stringify(key)}: ${JSON.stringify(cut)}`);
  write(cutsPath(lang), lines.length > 0 ? `{\n${lines.join(',\n')}\n}\n` : '{}\n');
}
