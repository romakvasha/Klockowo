// Сторінка «було / стало» для прослуховування перезаписаних і нових речень: node tools/voice/compare.mjs [--lang pl] [--since HEAD]
// Старі записи береться з git (--since), нові — з public/audio/<мова>/. Результат — voice-samples/compare-<мова>.html (не комітиться).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ROOT } from './eleven.mjs';
import { manifestPath, readManifest } from './manifest.mjs';

const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, since: { type: 'string', default: 'HEAD' } } });
const show = (path) => execFileSync('git', ['show', `${args.since}:${path}`], { cwd: ROOT, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
/** До V10h (грудень 2026) маніфест лежав поруч із записами. */
function manifestThen() {
  try {
    return show(manifestPath(args.lang));
  } catch {
    return show(`public/audio/${args.lang}/manifest.json`);
  }
}
const now = readManifest(args.lang).clips;
const before = JSON.parse(manifestThen().toString('utf8')).clips;
const out = `${ROOT}voice-samples/`;
mkdirSync(`${out}old-${args.lang}`, { recursive: true });
const rows = [];
for (const [key, file] of Object.entries(now)) {
  if (before[key] === file) continue;
  let old = '';
  if (before[key]) {
    writeFileSync(`${out}old-${args.lang}/${before[key]}.mp3`, show(`public/audio/${args.lang}/${before[key]}.mp3`));
    old = `<audio controls preload="none" src="old-${args.lang}/${before[key]}.mp3"></audio>`;
  }
  const esc = key.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  rows.push(`<tr><td>${esc}</td><td>${old || '<i>нове</i>'}</td><td><audio controls preload="none" src="../public/audio/${args.lang}/${file}.mp3"></audio></td></tr>`);
}
rows.sort((a, b) => (b.includes('<i>нове') ? 0 : 1) - (a.includes('<i>нове') ? 0 : 1));
writeFileSync(
  `${out}compare-${args.lang}.html`,
  `<!doctype html><meta charset="utf-8"><title>Було / стало (${args.lang})</title><style>body{font:16px system-ui;margin:24px}td{padding:6px 10px;border-bottom:1px solid #ddd}audio{height:32px}</style>
<h1>Було / стало — ${rows.length} речень (${args.lang})</h1><p>Спершу перезаписані (вимова), далі нові. Погане речення: <code>node tools/voice/generate.mjs --lang ${args.lang} --redo "…"</code></p>
<table><tr><th>Речення</th><th>Було</th><th>Стало</th></tr>${rows.join('\n')}</table>\n`,
);
console.log(`${rows.length} речень → voice-samples/compare-${args.lang}.html`);
