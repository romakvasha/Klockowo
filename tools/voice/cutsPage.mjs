// Послухати складені речення (V10c2): node tools/voice/cutsPage.mjs [--lang pl|uk] [--count 10] [--seed 7]
// Сторінка voice-samples/cuts-<мова>.html — один файл, відкривається подвійним кліком і на телефоні: випадкові речення, яких немає серед записів, —
// складені кодом гри з вирізок (cuts.mjs), поруч — як гра казала їх досі. Щоразу інші; --seed повторює ту саму добірку. 0 кредитів.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';
import { decode } from './decode.mjs';
import { ROOT } from './eleven.mjs';
import { audioDir, readCuts, readManifest } from './manifest.mjs';
import { ANSWER, answerScript, esc, STYLE, vote } from './page.mjs';
import { SR } from './sound.mjs';

const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, count: { type: 'string', default: '10' }, seed: { type: 'string', default: String(Date.now() % 10000) } } });
const { lang } = args;
const KINDS = { numberList: 'ряд чисел', addSentence: 'приклад', pairSum: 'пара', neighborAnswer: 'сусід числа', feedAnimal: 'підказка з тваринкою', animalHas: 'підказка з тваринкою', compareAnswer: 'порівняння' };
const GRADES = { same: 'те саме іншими словами', short: 'коротше: решту видно на екрані' };

const app = await openApp();
try {
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  const game = {};
  for (const file of ['speech/clips', 'speech/cutSound', 'speech/wav', 'speech/voice/templates', 'speech/voice/voicing', 'dev/voice/journey', 'dev/voice/domain']) Object.assign(game, await app.load(`/src/${file}.ts`));
  const { createRng } = await app.load('/src/games/engine/rng.ts');
  const rng = createRng(Number(args.seed));
  const { clips } = readManifest(lang);
  const all = { ...readCuts(lang), ...clips };

  // ---------- Добірка: по черзі з кожного виду речень ----------
  const said = [...(await game.allSentences()).keys(), ...[...(await game.playJourneys()).keys()].flatMap(game.splitSentences)];
  const composed = [...new Set(said)].filter((text) => game.voiceSentence(lang, all, text)?.grade === 'cut');
  const kinds = Object.values(Object.groupBy(composed, (text) => KINDS[game.templateOf(lang, game.clipKey(text))?.id] ?? 'інше'));
  const chosen = [];
  for (let i = 0; chosen.length < Math.min(Number(args.count), composed.length); i++) {
    const list = kinds[i % kinds.length];
    if (list.length > 0) chosen.push(...list.splice(Math.floor(rng.next() * list.length), 1));
  }

  // ---------- Звук ----------
  const ways = chosen.map((text) => ({ text, now: game.voiceSentence(lang, all, text), before: game.voiceSentence(lang, clips, text) }));
  const files = [...new Set(ways.flatMap(({ now, before }) => [now, before].flatMap((v) => v?.parts ?? [])).flatMap((part) => part.pieces.map(({ file }) => file)))];
  const sound = await decode(files.map((file) => [file, `${audioDir(lang)}${file}.mp3`]));
  const keyOf = Object.fromEntries(Object.entries(clips).map(([key, file]) => [file, key]));
  /** Усе речення одним звуком: шматки — як складає гра, окремі записи — з паузами гри. */
  const wav = ({ parts }) => {
    const slices = parts.flatMap(({ pieces, gapMs }) => pieces.map(({ file, cut, gapMs: inner }, i) => ({ data: sound[file], cut, gapMs: i === pieces.length - 1 ? gapMs : inner })));
    return `data:audio/wav;base64,${Buffer.from(game.wavOf(game.joinSlices(slices, SR), SR)).toString('base64')}`;
  };
  const says = ({ parts }) => parts.flatMap(({ pieces }) => pieces.map(({ file }) => `«${keyOf[file]}»`)).join(' + ');
  const cards = ways.map(({ text, now, before }) => `<li><h3>${KINDS[game.templateOf(lang, game.clipKey(text))?.id] ?? ''}</h3><p class="t">${esc(text)}</p>
    <button data-src="${wav(now)}">▶ складене з вирізок</button>${vote(text)}<small>вирізано з: ${esc(says(now))}</small>
    ${before ? `<button data-src="${wav(before)}">▶ як було досі</button><small>${esc(says(before))} — ${GRADES[before.grade] ?? ''}</small>` : ''}</li>`);

  const name = lang === 'pl' ? 'польська' : 'українська';
  const out = `voice-samples/cuts-${lang}.html`;
  writeFileSync(`${ROOT}${out}`, `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Klockowo — речення з вирізок (${name})</title><style>${STYLE}</style>
<h1>Речення з вирізок — ${name}</h1>
<p>${chosen.length} випадкових речень із ${composed.length}, які гра тепер складає з уже записаних. Чи звучать вони як одне речення? Позначте, унизу натисніть «Скласти відповідь» і вставте текст у чат. Не чути — додайте гучність; на iPhone ще вимкніть беззвучний режим.</p>
<ol>${cards.join('\n')}</ol>
${ANSWER}
<script>
const player=new Audio();let on=null;
const off=()=>{on?.classList.remove('on');on=null};
player.onended=off;
document.addEventListener('click',(e)=>{const b=e.target.closest('[data-src]');if(!b)return;off();on=b;b.classList.add('on');player.src=b.dataset.src;player.play()});
${answerScript(`'Речення з вирізок (${lang}, добірка ${args.seed})'`)}
</script></html>\n`);
  console.log(`Сторінка: ${out} (добірка ${args.seed})`);
  for (const { text, now } of ways) console.log(`  ${text}   ← ${says(now)}`);
} finally {
  await app.close();
}
