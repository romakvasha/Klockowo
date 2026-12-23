// Проба на слух (V10c): сторінка voice-samples/audition-<мова>.html — один файл, відкривається подвійним кліком і на телефоні.
//   node tools/voice/audition.mjs [--lang pl|uk]            — лише наявні записи: 0 кредитів, ключ не потрібен
//   node tools/voice/audition.mjs --record                  — ще й шматки двома способами (кошторис і «так» перед записом)
// Кожне речення — трьома-чотирма способами: ціле → з наявних записів → шматок, озвучений із контекстом → шматок, вирізаний з іншого
// цілого речення за часовими мітками. Записане кешується у voice-samples/audition/: повторний запуск удруге не платить.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';
import { auditionPage } from './auditionPage.mjs';
import { PIECES, REPLACE } from './auditionPhrases.mjs';
import { apiKey, loadConfig, ROOT, synthesize } from './eleven.mjs';

const CREDITS_PER_CHAR = 0.43;
const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, record: { type: 'boolean', default: false }, yes: { type: 'boolean', default: false } } });
const lang = args.lang;
const config = loadConfig();
const CACHE = `${ROOT}voice-samples/audition/`;
mkdirSync(CACHE, { recursive: true });

const app = await openApp();
let voiceSentence, clipKey;
try {
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  ({ voiceSentence } = await app.load('/src/speech/voice/voicing.ts'));
  ({ clipKey } = await app.load('/src/speech/clips.ts'));
} finally {
  await app.close();
}
const { clips } = JSON.parse(readFileSync(`${ROOT}public/audio/${lang}/manifest.json`, 'utf8'));
const audio = {}; // назва → base64: усе вбудовано в сторінку
const existing = (file) => {
  audio[file] ??= readFileSync(`${ROOT}public/audio/${lang}/${file}.mp3`).toString('base64');
  return file;
};

// ---------- Що ще треба записати ----------
const jobs = new Map();
const job = (text, options = {}) => {
  const id = createHash('sha1').update(JSON.stringify([config.voices[lang], config.model, text, options])).digest('hex').slice(0, 12);
  jobs.set(id, { id, text, ...options });
  return id;
};
const pieces = (PIECES[lang] ?? []).map((p) => {
  const file = clips[clipKey(p.whole)];
  return {
    ...p,
    wholeFile: file,
    wholeJob: file ? undefined : job(p.whole),
    parts: p.parts.map((part) => {
      if (part.clip) return { file: clips[clipKey(part.clip)] };
      return { ...part, piece: job(part.after ? `${part.say}…` : `${part.say}.`, { context: { previous: part.before, next: part.after } }), source: job(part.from, { timestamps: true }) };
    }),
  };
});
const cached = (id) => existsSync(`${CACHE}${id}.json`);
const todo = [...jobs.values()].filter((j) => !cached(j.id));
const chars = todo.reduce((sum, j) => sum + j.text.length, 0);

if (args.record && todo.length > 0) {
  console.log(`Записати ${todo.length} фраз, ${chars} символів ≈ ${Math.round(chars * CREDITS_PER_CHAR)} кредитів (не більше ${chars}).`);
  if (!args.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('Продовжити? Напишіть «так»: ');
    rl.close();
    if (!/^(так|tak|yes|y|т)$/i.test(answer.trim())) process.exit(0);
  }
  const key = apiKey();
  let spent = 0;
  for (const j of todo) {
    const r = await synthesize({ key, voiceId: config.voices[lang], text: j.text, lang, config, context: j.context, timestamps: j.timestamps });
    writeFileSync(`${CACHE}${j.id}.json`, JSON.stringify({ text: j.text, audio: r.audio.toString('base64'), alignment: r.alignment ?? null }));
    spent += r.cost ?? j.text.length;
    process.stdout.write('.');
  }
  console.log(` готово, витрачено ≈ ${Math.round(spent)} кредитів.`);
}

// ---------- Сторінка ----------
const recorded = (id) => {
  if (!cached(id)) return null;
  const data = JSON.parse(readFileSync(`${CACHE}${id}.json`, 'utf8'));
  audio[id] = data.audio;
  return data;
};
/** Межі шматка в цілому реченні за мітками символів, с. */
function cutOf(id, say) {
  const data = recorded(id);
  if (!data?.alignment) return null;
  const { characters, character_start_times_seconds: start, character_end_times_seconds: end } = data.alignment;
  const at = characters.join('').toLocaleLowerCase().indexOf(say.toLocaleLowerCase());
  return at < 0 ? null : { file: id, from: start[at], to: end[at + say.length - 1] };
}
const seq = (parts) => (parts.every(Boolean) ? parts : null);
const without = (key) => Object.fromEntries(Object.entries(clips).filter(([k]) => k !== key));
const ruled = (text) => {
  const v = voiceSentence(lang, without(clipKey(text)), text);
  const names = Object.fromEntries(Object.entries(clips).map(([k, f]) => [f, k]));
  return v && { grade: v.grade, says: v.parts.map((p) => names[p.file]).join(' · '), play: v.parts.map((p) => ({ file: existing(p.file), gapMs: p.gapMs })) };
};
const whole = (text) => (clips[clipKey(text)] ? [{ file: existing(clips[clipKey(text)]) }] : null);

const data = {
  lang,
  replace: REPLACE[lang].map((text) => ({ text, whole: whole(text), now: ruled(text) })),
  pieces: pieces.map((p) => ({
    title: p.title,
    text: p.whole,
    whole: p.wholeFile ? whole(p.whole) : recorded(p.wholeJob) && [{ file: p.wholeJob }],
    now: ruled(p.whole),
    piece: seq(p.parts.map((x) => (x.file ? { file: existing(x.file) } : recorded(x.piece) && { file: x.piece }))),
    cut: seq(p.parts.map((x) => (x.file ? { file: existing(x.file) } : cutOf(x.source, x.say)))),
  })),
  audio,
};
const out = `voice-samples/audition-${lang}.html`;
writeFileSync(`${ROOT}${out}`, auditionPage(data));
const left = [...jobs.values()].filter((j) => !cached(j.id));
const leftChars = left.reduce((sum, j) => sum + j.text.length, 0);
console.log(`Сторінка: ${out}`);
if (left.length > 0) console.log(`Ще не записано: ${left.length} фраз, ${leftChars} символів ≈ ${Math.round(leftChars * CREDITS_PER_CHAR)} кредитів → node tools/voice/audition.mjs --lang ${lang} --record`);
