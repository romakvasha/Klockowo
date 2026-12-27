// Перевірка голосу перед кожною збіркою (V10e): `npm run voice:verify`, частина `npm run build`. Без мережі, ключа й кредитів.
// 1) маніфест кожної мови: усі файли на місці, цілі й справді mp3; ключі — як їх шукає гра;
// 2) вирізки (<мова>.cuts.json): кожна — відрізок запису з маніфеста;
// 3) мови з RECORDED_ONLY (src/speech/voicePolicy.ts): кожне з усіх можливих речень гри можна сказати записами. Немає чим — збірка зупиняється,
//    а на сайті лишається попередня версія: дитина не почує тиші замість голосу;
// 4) пісенька перерви: файл кожної мови на місці й важить стільки, скільки каже src/session/breakSong.ts.
// `--all` — ще й скільки бракує мовам, яким записи лише починають робити.
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { openApp } from './app.mjs';
import { ROOT } from './eleven.mjs';
import { audioDir, manifestPath, readCuts, readManifest } from './manifest.mjs';
import { mp3Seconds } from './mp3.mjs';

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
  const { manifestProblems, cutProblems, coverage } = await app.load('/src/dev/voice/verify.ts');
  const { RECORDED_ONLY } = await app.load('/src/speech/voicePolicy.ts');
  const { setLanguage } = await app.load('/src/speech/language.ts');
  const { allSentences } = await app.load('/src/dev/voice/domain.ts');

  for (const lang of LANGS) {
    const dir = audioDir(lang);
    const manifest = readManifest(lang);
    const only = RECORDED_ONLY.has(lang);
    if (!manifest) {
      if (only) fail(`${lang}: мова з RECORDED_ONLY, а маніфеста записів немає`, [manifestPath(lang)]);
      continue;
    }
    const files = new Map(readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => [f, statSync(dir + f).size]));
    const used = [...new Set(Object.values(manifest.clips))];
    const problems = manifestProblems(manifest, files);
    for (const file of used) if (files.has(`${file}.mp3`) && !isMp3(`${dir}${file}.mp3`)) problems.push(`${file}.mp3 — не mp3`);
    if (problems.length > 0) fail(`${lang}: маніфест і файли не збігаються`, problems);
    else console.log(`✓ ${lang}: ${used.length} записів на місці${files.size > used.length ? ` (і ${files.size - used.length} старих, поза маніфестом)` : ''}`);

    const cuts = readCuts(lang);
    const broken = cutProblems(cuts, manifest.clips, (file) => (files.has(`${file}.mp3`) ? mp3Seconds(readFileSync(`${dir}${file}.mp3`)) : 0));
    if (broken.length > 0) fail(`${lang}: вирізки не збігаються із записами (зробити наново: node tools/voice/cuts.mjs --lang ${lang})`, broken);
    else if (Object.keys(cuts).length > 0) console.log(`✓ ${lang}: ${Object.keys(cuts).length} вирізок — у межах своїх записів`);

    if (!only && !all) continue;
    setLanguage(lang);
    const sentences = [...(await allSentences()).keys()];
    const { grades, unvoiced } = coverage(lang, { ...cuts, ...manifest.clips }, sentences);
    const how = `цілим записом ${grades.whole ?? 0}, іншими словами ${grades.same ?? 0}, з вирізок ${grades.cut ?? 0}, коротше ${grades.short ?? 0}`;
    if (unvoiced.length === 0) console.log(`✓ ${lang}: усі ${sentences.length} речень гри звучать записами (${how})`);
    else if (only) fail(`${lang}: немає чим сказати (дописати: docs/VOICE.md)`, unvoiced);
    else console.log(`· ${lang}: ${unvoiced.length} із ${sentences.length} речень сказати ще нічим (${how})`);
  }

  const { songFor } = await app.load('/src/session/breakSong.ts');
  const songs = [...new Set(LANGS.map(songFor))];
  const wrong = songs.flatMap(({ file, bytes }) => {
    const size = statSync(`${ROOT}public/${file}`, { throwIfNoEntry: false })?.size ?? 0;
    return size === bytes ? [] : [`${file}: ${size} байтів, а в грі записано ${bytes}`];
  });
  if (wrong.length > 0) fail('пісенька перерви: файл не той', wrong);
  else console.log(`✓ пісенька перерви: записів ${songs.length}, усі на місці`);
} finally {
  await app.close();
}
console.log(`голос перевірено за ${((performance.now() - started) / 1000).toFixed(1)} с`);
if (failed) process.exit(1);
