// Каталог реплік (docs/VOICE_V10.md): кожен шаблон — скільки речень можливо, скільки записано, як часто дитина його чує. Кредитів не витрачає.
//   node tools/voice/catalog.mjs [--lang pl|uk] [--children 24]
import { readFileSync } from 'node:fs';
import { openApp } from './app.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const lang = arg('lang', 'pl');
const children = Number(arg('children', 24));
const num = (x, digits = 0) => x.toLocaleString('uk-UA', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const app = await openApp();
try {
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  const { clips } = JSON.parse(readFileSync(new URL(`../../public/audio/${lang}/manifest.json`, import.meta.url), 'utf8'));
  const heard = await (await app.load('/src/dev/voice/journey.ts')).playJourneys({ children });
  const { catalog, brokenUtterances } = await app.load('/src/dev/voice/catalog.ts');
  const rows = await catalog(clips, heard);
  console.log(`мова ${lang}: речень ${num(rows.reduce((a, r) => a + r.total, 0))}, без запису ${num(rows.reduce((a, r) => a + r.missing, 0))};`
    + ` почуто без запису ${num(rows.reduce((a, r) => a + r.heardMissing, 0), 2)} % речень, ${num(brokenUtterances(clips, heard), 2)} % висловлювань`);
  console.log('| Шаблон | Приклад | Речень | Без запису | Символів | Чує, % | Без запису, % | Де |\n|---|---|--:|--:|--:|--:|--:|---|');
  for (const r of rows.sort((a, b) => b.heard - a.heard)) {
    console.log(`| ${r.id} | ${r.missingExample || r.example} | ${num(r.total)} | ${num(r.missing)} | ${num(r.missingChars)} | ${num(r.heard, 2)} | ${num(r.heardMissing, 3)} | ${r.places.join('; ')} |`);
  }
} finally {
  await app.close();
}
