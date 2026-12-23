// Усі речення, які гра може сказати мовою --lang (src/dev/voice/domain.ts), у JSON: [{ text, places, heard }] — для вичитки граматики (без ключа й кредитів).
// heard — скільки разів їх почули «діти» моделі (journey.ts). node tools/voice/dump.mjs --lang pl --out voice-dump.json
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';

const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, out: { type: 'string', default: 'voice-dump.json' } } });
const app = await openApp();
try {
  (await app.load('/src/speech/language.ts')).setLanguage(args.lang);
  const { clipKey, splitSentences } = await app.load('/src/speech/clips.ts');
  const { allSentences } = await app.load('/src/dev/voice/domain.ts');
  const { playJourneys } = await app.load('/src/dev/voice/journey.ts');
  const heard = new Map();
  for (const [text, times] of await playJourneys()) {
    for (const sentence of splitSentences(text)) heard.set(clipKey(sentence), (heard.get(clipKey(sentence)) ?? 0) + times);
  }
  const rows = [...(await allSentences())].map(([text, places]) => ({ text, places: [...places], heard: heard.get(clipKey(text)) ?? 0 }));
  writeFileSync(args.out, JSON.stringify(rows, null, 1));
  console.log(`${rows.length} речень → ${args.out}`);
} finally {
  await app.close();
}
