// Усе, що гра каже мовою --lang (src/dev/voice/inventory.ts), у JSON: [{ text, kind, weight }] — для аудиту граматики й покриття (без ключа й кредитів).
// node tools/voice/dump.mjs --lang pl --seeds 120 --out voice-dump.json
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';

const { values: args } = parseArgs({
  options: { lang: { type: 'string', default: 'pl' }, seeds: { type: 'string', default: '120' }, out: { type: 'string', default: 'voice-dump.json' } },
});
const app = await openApp();
try {
  const { setLanguage } = await app.load('/src/speech/language.ts');
  const { collectUtterances } = await app.load('/src/dev/voice/inventory.ts');
  setLanguage(args.lang);
  const utterances = await collectUtterances(Number(args.seeds));
  writeFileSync(args.out, JSON.stringify(utterances, null, 1));
  console.log(`${utterances.length} висловлювань → ${args.out}`);
} finally {
  await app.close();
}
