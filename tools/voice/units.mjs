// Кошторис записів V10 (docs/VOICE_V10.md «Кошторис»): які записи дописати, скільки це символів і кредитів і як після цього звучатиме гра.
// Нічого не записує й кредитів не витрачає.  node tools/voice/units.mjs [--lang pl|uk] [--list whole]
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';
import { CREDITS_PER_CHAR } from './eleven.mjs';
import { cutsPath, readCuts, readManifest } from './manifest.mjs';

const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, list: { type: 'string' }, children: { type: 'string', default: '24' } } });
const num = (x, digits = 0) => x.toLocaleString('uk-UA', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const app = await openApp();
try {
  (await app.load('/src/speech/language.ts')).setLanguage(args.lang);
  const { recordingPacks, heardShares, withUnits, PACKS, PACK_IDS } = await app.load('/src/dev/voice/units.ts');
  const heard = await (await app.load('/src/dev/voice/journey.ts')).playJourneys({ children: Number(args.children) });
  const cuts = readCuts(args.lang);
  let clips = { ...cuts, ...readManifest(args.lang).clips };
  if (Object.keys(cuts).length === 0) console.warn(`Немає ${cutsPath(args.lang)}: спершу — node tools/voice/cuts.mjs --lang ${args.lang}, інакше пакет donors завеликий.\n`);
  const packs = await recordingPacks(args.lang, clips, heard);
  if (args.list) {
    for (const u of packs[args.list]) console.log(`${u.text}${u.before || u.after ? `   [${u.before ?? ''} ▸ ${u.after ?? ''}]` : ''}`);
  } else {
    const line = (name, units, chars, sum) => {
      const s = heardShares(args.lang, clips, heard);
      console.log(`| ${name} | ${units} | ${chars} | ${sum} | ${num(s.whole, 2)} | ${num(s.same, 2)} | ${num(s.cut, 2)} | ${num(s.short, 2)} | ${num(s.none, 2)} |`);
    };
    console.log('| Пакет (додаються по черзі) | Записів | Символів | Кредитів, разом | Цілим, % | Іншими словами, % | З вирізок, % | Коротше, % | Нічим, % |\n|---|--:|--:|--:|--:|--:|--:|--:|--:|');
    line('Зараз', 0, 0, 0);
    let total = 0;
    for (const id of PACK_IDS) {
      const chars = packs[id].reduce((a, u) => a + u.text.length, 0);
      total += chars * CREDITS_PER_CHAR;
      clips = withUnits(clips, packs[id]);
      line(`\`${id}\` — ${PACKS[id]}`, num(packs[id].length), num(chars), `${num(chars * CREDITS_PER_CHAR)} → ${num(total)}`);
    }
  }
} finally {
  await app.close();
}
