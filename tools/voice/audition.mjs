// Проба на слух (V10c): сторінка voice-samples/audition-<мова>.html — один файл, відкривається подвійним кліком і на телефоні.
//   node tools/voice/audition.mjs [--lang pl|uk]            — лише наявні записи: 0 кредитів, ключ не потрібен
//   node tools/voice/audition.mjs --record --credits 168    — ще й дозаписати, чого бракує (кошторис і «так» перед записом)
// --credits N — межа на ВСЮ пробу, разом з уже витраченим: запис, який міг би її перейти, не починаємо. --yes — без запитання.
// Кожне речення зі шматків — чотирма способами: ціле (зразок) → А: окремі записи → Б: вирізки з інших записаних речень → як гра каже зараз.
// Записане кешується у voice-samples/audition/: повторний запуск удруге не платить.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';
import { auditionPage } from './auditionPage.mjs';
import { PIECES, REPLACE } from './auditionPhrases.mjs';
import { apiKey, CREDITS_PER_CHAR, loadConfig, ROOT, synthesize } from './eleven.mjs';
import { readCuts, readManifest } from './manifest.mjs';

const { values: args } = parseArgs({
  options: { lang: { type: 'string', default: 'pl' }, record: { type: 'boolean', default: false }, credits: { type: 'string' }, yes: { type: 'boolean', default: false } },
});
const lang = args.lang;
const config = loadConfig();
const CACHE = `${ROOT}voice-samples/audition/`;
mkdirSync(CACHE, { recursive: true });

const app = await openApp();
let voiceSentence, clipKey, player;
try {
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  ({ voiceSentence } = await app.load('/src/speech/voice/voicing.ts'));
  ({ clipKey } = await app.load('/src/speech/clips.ts'));
  player = await app.load('/src/speech/webAudioPlayer.ts'); // сторінка обрізає тишу тим самим кодом, що й гра
} finally {
  await app.close();
}
const { clips } = readManifest(lang); // без вирізок (cuts.mjs): проба порівнює саме заміни
const cuts = readCuts(lang);
const audio = {}; // назва → base64: усе вбудовано в сторінку
const existing = (file) => {
  audio[file] ??= readFileSync(`${ROOT}public/audio/${lang}/${file}.mp3`).toString('base64');
  return file;
};

// ---------- Що ще треба записати ----------
const jobs = new Map();
const job = (text, options = {}) => {
  const id = createHash('sha1').update(JSON.stringify([config.voices[lang], config.model, config.voice_settings, text, options])).digest('hex').slice(0, 12);
  jobs.set(id, { id, text, ...options });
  return id;
};
/** Частина речення: { file } — запис гри, { job } — записане для проби. */
const source = ({ clip, take, say, before, after }) => {
  if (!clip) return { job: take ? job(take) : job(say, { context: { previous: before, next: after } }) };
  if (!clips[clip]) throw new Error(`auditionPhrases.mjs: немає запису «${clip}»`);
  return { file: clips[clip] };
};
const pieces = (PIECES[lang] ?? []).map((p) => ({ ...p, ref: clips[clipKey(p.whole)] ? { file: clips[clipKey(p.whole)] } : { job: job(p.whole) }, a: p.a.map(source), b: p.b.map((x) => ({ ...source(x), from: x.from, to: x.to })) }));
const cached = (id) => existsSync(`${CACHE}${id}.json`);
const charsOf = (list) => list.reduce((sum, j) => sum + j.text.length, 0);
const pending = () => [...jobs.values()].filter((j) => !cached(j.id));
/** Усе записане для проби (обидві мови, разом із невдалими варіантами): { text, cost, … } — ціна лежить поруч із кожним записом. */
const takes = () => readdirSync(CACHE).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(CACHE + f, 'utf8')));
const spent = () => takes().reduce((sum, take) => sum + take.cost, 0);
/** Кредитів за стільки символів: за фактичною ціною вже записаного, якщо вона вища за виміряну раніше. */
const credits = (chars) => Math.ceil(chars * Math.max(CREDITS_PER_CHAR, spent() / (charsOf(takes()) || 1)));

async function record(todo) {
  const limit = args.credits === undefined ? spent() + credits(charsOf(todo) * 1.1) : Number(args.credits);
  if (!(limit > 0)) throw new Error(`--credits: потрібне число, а не «${args.credits}»`);
  console.log(`Записати ${todo.length} фраз, ${charsOf(todo)} символів ≈ ${credits(charsOf(todo))} кредитів; уже витрачено ${spent()}, межа на всю пробу — ${limit}.`);
  if (!args.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Продовжити? Напишіть «так»: ');
    rl.close();
    if (!/^(так|tak|yes|y|т)$/i.test(answer.trim())) return;
  }
  const key = apiKey();
  for (const j of todo) {
    if (spent() + credits(j.text.length) > limit) {
      console.log(`Зупинився: «${j.text}» (≈ ${credits(j.text.length)}) перейшло б межу ${limit}.`);
      break;
    }
    const r = await synthesize({ key, voiceId: config.voices[lang], text: j.text, lang, config, context: j.context });
    // ціна невідома — рахуємо найдорожче: 1 кредит за символ
    const cost = r.cost ?? j.text.length;
    writeFileSync(`${CACHE}${j.id}.json`, JSON.stringify({ text: j.text, cost, audio: r.audio.toString('base64') }));
    console.log(`  ${String(cost).padStart(3)} · ${j.text}`);
  }
  console.log(`Усього на пробу витрачено ${spent()} кредитів.`);
}
if (args.record && pending().length > 0) {
  try {
    await record(pending());
  } catch (error) {
    console.error(`Запис зупинено: ${error.message}\nУже записане збережено, повторний запуск за нього не платить.`);
    process.exitCode = 1;
  }
}

// ---------- Сторінка ----------
/** Частина для сторінки або null, якщо її ще не записано. */
const playable = ({ file, job: id, ...cut }) => {
  if (file) return { file: existing(file), ...cut };
  if (!cached(id)) return null;
  audio[id] = JSON.parse(readFileSync(`${CACHE}${id}.json`, 'utf8')).audio;
  return { file: id, ...cut };
};
/** Усе речення зі шматків; pauseMs — тиша після шматка. */
const joined = (parts, pauses) => {
  const ready = parts.map(playable);
  return ready.every(Boolean) ? ready.map((part, i) => ({ ...part, pauseMs: pauses[i] ?? 0 })) : null;
};
const without = (key) => Object.fromEntries(Object.entries(clips).filter(([k]) => k !== key));
const ruled = (text) => {
  const v = voiceSentence(lang, without(clipKey(text)), text);
  const names = Object.fromEntries(Object.entries(clips).map(([k, f]) => [f, k]));
  return v && { grade: v.grade, says: v.parts.map((p) => names[p.pieces[0].file]).join(' · '), play: v.parts.map((p) => ({ file: existing(p.pieces[0].file), gapMs: p.gapMs })) };
};
/** Гра вже складає це речення з вирізок — воно не заміна, його слухають на сторінці cutsPage.mjs. */
const composed = (text) => voiceSentence(lang, { ...cuts, ...without(clipKey(text)) }, text)?.grade === 'cut';
const whole = (text) => (clips[clipKey(text)] ? [{ file: existing(clips[clipKey(text)]) }] : null);

const data = {
  lang,
  replace: REPLACE[lang].filter((text) => !composed(text)).map((text) => ({ text, whole: whole(text), now: ruled(text) })),
  pieces: pieces.map((p) => ({
    title: p.title,
    text: p.whole,
    whole: joined([p.ref], []),
    now: ruled(p.whole),
    a: joined(p.a, p.pauses),
    b: joined(p.b, p.pauses),
  })),
  audio,
};
const out = `voice-samples/audition-${lang}.html`;
writeFileSync(`${ROOT}${out}`, auditionPage(data, player));
console.log(`Сторінка: ${out}`);
const left = pending();
if (left.length > 0) console.log(`Ще не записано: ${left.length} фраз, ${charsOf(left)} символів ≈ ${credits(charsOf(left))} кредитів → node tools/voice/audition.mjs --lang ${lang} --record`);
