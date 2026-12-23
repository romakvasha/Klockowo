// Перевірка голосу перед кожною збіркою (V10e): `npm run voice:verify`, частина `npm run build`. Без мережі, ключа й кредитів.
// 1) маніфест кожної мови: усі файли на місці, цілі й справді mp3; ключі — як їх шукає гра;
// 2) мови «лише записи» (src/speech/voicePolicy.ts): кожне з усіх можливих речень гри можна сказати записами. Немає чим — збірка зупиняється,
//    а на сайті лишається попередня версія: дитина не почує ні тиші, ні робота.
// `--all` — ще й скільки бракує решті мов.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { openApp } from './app.mjs';
import { ROOT } from './eleven.mjs';

const LANGS = ['pl', 'uk', 'en'];
const SHOW = 12;
const started = performance.now();
const all = process.argv.includes('--all');

/** mp3 починається з мітки ID3 або одразу з кадру (11 одиниць); сторінка помилки, збережена замість звуку, — ні. */
function isMp3(path) {
  const head = Buffer.alloc(3);
  const fd = openSync(path, 'r');
  readSync(fd, head, 0, 3, 0);
  closeSync(fd);
  return head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
}

const app = await openApp();
let failed = false;
const fail = (title, items) => {
  failed = true;
  console.error(`✗ ${title}: ${items.length}`);
  for (const item of items.slice(0, SHOW)) console.error(`    ${item}`);
  if (items.length > SHOW) console.error(`    … і ще ${items.length - SHOW}`);
};

try {
  const { manifestProblems, coverage } = await app.load('/src/dev/voice/verify.ts');
  const { RECORDED_ONLY } = await app.load('/src/speech/voicePolicy.ts');
  const { setLanguage } = await app.load('/src/speech/language.ts');
  const { allSentences } = await app.load('/src/dev/voice/domain.ts');

  for (const lang of LANGS) {
    const dir = `${ROOT}public/audio/${lang}/`;
    const only = RECORDED_ONLY.has(lang);
    if (!existsSync(`${dir}manifest.json`)) {
      if (only) fail(`${lang}: мова «лише записи», а маніфеста немає`, [`${dir}manifest.json`]);
      continue;
    }
    const manifest = JSON.parse(readFileSync(`${dir}manifest.json`, 'utf8'));
    const files = new Map(readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => [f, statSync(dir + f).size]));
    const used = [...new Set(Object.values(manifest.clips))];
    const problems = manifestProblems(manifest, files);
    for (const file of used) if (files.has(`${file}.mp3`) && !isMp3(`${dir}${file}.mp3`)) problems.push(`${file}.mp3 — не mp3`);
    if (problems.length > 0) fail(`${lang}: маніфест і файли не збігаються`, problems);
    else console.log(`✓ ${lang}: ${used.length} записів на місці${files.size > used.length ? ` (і ${files.size - used.length} старих, поза маніфестом)` : ''}`);

    if (!only && !all) continue;
    setLanguage(lang);
    const sentences = [...(await allSentences()).keys()];
    const { grades, unvoiced } = coverage(lang, manifest.clips, sentences);
    const how = `цілим записом ${grades.whole ?? 0}, іншими словами ${grades.same ?? 0}, шматками ${grades.cut ?? 0}, коротше ${grades.short ?? 0}`;
    if (unvoiced.length === 0) console.log(`✓ ${lang}: усі ${sentences.length} речень гри звучать записами (${how})`);
    else if (only) fail(`${lang}: немає чим сказати (дописати: docs/VOICE.md)`, unvoiced);
    else console.log(`· ${lang}: ${unvoiced.length} із ${sentences.length} речень ще каже браузерний голос (${how})`);
  }
} finally {
  await app.close();
}
console.log(`голос перевірено за ${((performance.now() - started) / 1000).toFixed(1)} с`);
if (failed) process.exit(1);
