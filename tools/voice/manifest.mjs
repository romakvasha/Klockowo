// Маніфести записів — src/speech/voice/manifests/<мова>.json (частина збірки, V10h); самі mp3 — public/audio/<мова>/.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ROOT } from './eleven.mjs';

export const audioDir = (lang) => `${ROOT}public/audio/${lang}/`;
/** Шлях від кореня проєкту (для git). */
export const manifestPath = (lang) => `src/speech/voice/manifests/${lang}.json`;

/** null — записів цієї мови ще немає. */
export function readManifest(lang) {
  const file = ROOT + manifestPath(lang);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

export function writeManifest(lang, { clips, ...head }) {
  const sorted = Object.fromEntries(Object.entries(clips).sort(([a], [b]) => a.localeCompare(b, lang)));
  const text = `${JSON.stringify({ ...head, clips: sorted }, null, 1)}\n`;
  // Windows буває на мить блокує файл (антивірус, npm run dev) — кілька спроб із паузою
  for (let attempt = 1; ; attempt++) {
    try {
      return writeFileSync(ROOT + manifestPath(lang), text);
    } catch (error) {
      if (attempt >= 20) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}
