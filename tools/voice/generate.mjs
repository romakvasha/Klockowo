// Запис голосу для гри: node tools/voice/generate.mjs --lang pl --pack whole,things [--dry] [--limit 20] [--credits 3000]
// 1) Що записувати — пакети з точного переліку реплік (src/dev/voice/units.ts, кошторис — units.mjs): must, donors, whole, things,
//    stories, answers, sums. Найчутніше — першим: перерваний чи обмежений запуск уже дає найбільше.
// 2) Озвучка ElevenLabs (голос і модель — config.json) у public/audio/<мова>/<хеш>.mp3; маніфест (manifest.mjs) оновлюється після кожного
//    файла: перерваний запуск продовжується з того самого місця, а вже записане вдруге не оплачується.
// 3) Після запису — вирізки (cuts.mjs): нові речення дають нові частини для незаписаних, а перезаписані (--redo) — свої старі втрачають.
// --dry — лише план і кошторис (без ключа й кредитів); --limit N — не більше N записів (проба); --credits N — не більше ≈ N кредитів;
// --yes — без запитання; --workers N — запитів одночасно (Starter дозволяє 3).
// --redo "речення" — записати наново (не той наголос, шум), можна кілька разів; --redo-file шлях — те саме списком (по реченню в рядку,
// # — коментар). Модель щоразу каже так само — інше написання для озвучки в config.json → respell.<мова> (напр. з малої літери).
// Новий запис дістає нове ім'я файла, а старий лишається: ще не оновлений телефон просить саме його. --prune прибирає старі файли й записи
// фраз, яких гра вже не каже, якими правила голосу нічого не замінюють і з яких нічого не вирізано, — запускайте його не раніше ніж за тиждень після оновлення сайту.
// Контекст (V9e): кожне речення озвучуємо із сусідніми реченнями висловлювання (previous_text / next_text — не озвучуються й не оплачуються),
// а одиночні короткі («Zero.», «Sowa!») — з контекстом із config.json → context.<мова>: так модель не читає їх по-англійськи.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { openApp } from './app.mjs';
import { apiKey, CREDITS_PER_CHAR, loadConfig, subscription, synthesize } from './eleven.mjs';
import { audioDir, readCuts, readManifest, writeCuts, writeManifest } from './manifest.mjs';

const { values: args } = parseArgs({
  options: {
    lang: { type: 'string', default: 'pl' },
    pack: { type: 'string', multiple: true, default: [] },
    limit: { type: 'string' },
    credits: { type: 'string' },
    dry: { type: 'boolean', default: false },
    prune: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
    workers: { type: 'string', default: '3' },
    redo: { type: 'string', multiple: true, default: [] },
    'redo-file': { type: 'string' },
  },
});
const { lang } = args;
const fmt = (n) => Math.round(n).toLocaleString('uk-UA');
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const config = loadConfig();
const voiceId = config.voices?.[lang] ?? stop(`Немає голосу для «${lang}»: впишіть voice_id у tools/voice/config.json → voices.${lang}.`);
const old = readManifest(lang);
if (old && Object.keys(old.clips).length > 0 && (old.voice !== voiceId || old.model !== config.model)) {
  stop(`Записи «${lang}» зроблено іншим голосом чи моделлю (${old.voice} · ${old.model}). Два голоси в грі не змішуємо: щоб записати все заново,\nспорожніть "clips" у маніфесті мови (src/speech/voice/manifests/).`);
}
const clips = { ...(old?.clips ?? {}) };
let cuts = readCuts(lang);
/** Усе, чим гра вміє говорити: записи й вирізки з них. */
const voice = () => ({ ...cuts, ...clips });
const DIR = audioDir(lang);
mkdirSync(DIR, { recursive: true });

// ---------- Модулі гри ----------
const app = await openApp();
const game = {};
try {
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  Object.assign(game, await app.load('/src/speech/clips.ts'), await app.load('/src/dev/voice/units.ts'), await app.load('/src/dev/voice/recording.ts'));
  Object.assign(game, await app.load('/src/dev/voice/verify.ts'));
  game.heard = await (await app.load('/src/dev/voice/journey.ts')).playJourneys();
} finally {
  await app.close();
}
const { clipKey, splitSentences, PACKS, heard } = game;

// ---------- План ----------
const wanted = args.pack.flatMap((list) => list.split(',')).map((id) => id.trim()).filter(Boolean);
const unknown = wanted.filter((id) => !(id in PACKS));
if (unknown.length > 0) stop(`Немає пакета ${unknown.join(', ')}. Є: ${Object.keys(PACKS).join(', ')}.`);

if (wanted.includes('donors') && Object.keys(cuts).length === 0) {
  stop(`Спершу — вирізки з готових записів: node tools/voice/cuts.mjs --lang ${lang} (0 кредитів). Без них пакет donors записував би й те, що вже є звідки вирізати.`);
}

const redoLines = args['redo-file'] ? readFileSync(args['redo-file'], 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [];
const redo = new Map([...args.redo, ...redoLines].flatMap(splitSentences).map((text) => [clipKey(text), { key: clipKey(text), text }]));
if (redo.size > 0) {
  const useful = await game.usefulKeys(lang);
  for (const key of [...redo.keys()]) {
    if (key in clips || useful.has(key)) continue;
    console.warn(`--redo: гра не каже «${key}» — пропускаю.`);
    redo.delete(key);
  }
}
const packs = wanted.length > 0 ? await game.recordingPacks(lang, voice(), heard) : {};
const fresh = wanted.flatMap((id) => packs[id]).filter((unit) => !redo.has(unit.key));
const around = redo.size + fresh.length > 0 ? await game.contexts(heard) : new Map();
let plan = [[...redo.values()], fresh].flatMap((units) => game.takes(lang, voice(), units, heard, around));
if (args.limit !== undefined) plan = plan.slice(0, Number(args.limit));
if (args.credits !== undefined) {
  let left = Number(args.credits) / CREDITS_PER_CHAR;
  plan = plan.filter((take) => (left -= take.text.length) >= 0);
}
const chars = plan.reduce((sum, take) => sum + take.text.length, 0);

const shares = (have) => {
  const s = game.heardShares(lang, have, heard);
  const pct = (x) => `${x.toFixed(1).replace('.', ',')} %`;
  return `цілим записом ${pct(s.whole)}, іншими словами ${pct(s.same)}, з вирізок ${pct(s.cut)}, коротше ${pct(s.short)}, нічим ${pct(s.none)}`;
};
console.log(`Мова ${lang} · голос ${voiceId} · ${config.model} · записано ${fmt(Object.keys(clips).length)}`);
console.log(`Зараз дитина чує: ${shares(voice())}.`);
if (plan.length > 0) {
  console.log(`План: ${fmt(plan.length)} записів, ${fmt(chars)} символів ≈ ${fmt(chars * CREDITS_PER_CHAR)} кредитів (не більше ${fmt(chars)}).`);
  console.log(`Після запису:     ${shares(game.withUnits(voice(), plan))}.`);
}

/** Одиночному короткому реченню — контекст із config.json (context.<мова>). */
function contextFor(take) {
  if (take.before || take.after) return { previous: take.before, next: take.after };
  const fallback = config.context?.[lang];
  return fallback && take.text.length <= (fallback.maxChars ?? 24) ? { previous: fallback.previous, next: fallback.next } : {};
}

// ---------- Збереження ----------
/** Після кожного файла — лише сам перелік; наприкінці — ще й що докачувати першим, повнота й вага. */
async function save(final) {
  const head = { voice: voiceId, model: config.model, complete: old?.complete ?? false, bytes: old?.bytes ?? 0, core: old?.core ?? [] };
  if (final) {
    // вирізки з файла, який замінено новим записом, більше не годяться
    const files = new Set(Object.values(clips));
    const kept = Object.fromEntries(Object.entries(cuts).filter(([, [file]]) => files.has(file)));
    if (Object.keys(kept).length < Object.keys(cuts).length) writeCuts(lang, (cuts = kept));
    head.complete = await game.isComplete(lang, voice());
    head.core = game.coreFiles(lang, voice(), heard, game.CORE_SIZE);
    head.bytes = [...new Set(Object.values(clips))].reduce((sum, file) => sum + statSync(`${DIR}${file}.mp3`).size, 0);
  }
  writeManifest(lang, { ...head, clips });
  return head;
}

async function prune() {
  const extra = game.unusedKeys(lang, clips, cuts, await game.usefulKeys(lang));
  const gone = new Set(extra);
  const used = new Set(Object.entries(clips).filter(([key]) => !gone.has(key)).map(([, file]) => `${file}.mp3`));
  const files = readdirSync(DIR).filter((file) => file.endsWith('.mp3') && !used.has(file));
  console.log(`--prune: записів, яких гра вже не каже, — ${fmt(extra.length)}; зайвих файлів — ${fmt(files.length)}.`);
  if (args.dry) return;
  for (const key of extra) delete clips[key];
  for (const file of files) unlinkSync(DIR + file);
  rmSync(`${DIR}manifest.json`, { force: true }); // копія для версій до V10h (public/audio/README.md)
}

if (args.prune) await prune();
if (args.dry) {
  console.log('\nПерші в плані (у дужках — контекст, який не озвучується):');
  for (const take of plan.slice(0, redo.size > 0 ? 60 : 15)) {
    const c = contextFor(take);
    const around = [c.previous && `← «${c.previous}»`, c.next && `→ «${c.next}»`].filter(Boolean).join(' ');
    console.log(`  ${take.text}${around ? `   (${around})` : ''}`);
  }
  process.exit(0);
}
if (plan.length === 0) {
  await save(true);
  console.log(wanted.length > 0 || redo.size > 0 ? 'Усе з плану вже записано.' : 'Нічого не озвучую: назвіть пакет (--pack whole) або речення (--redo "…"). Маніфест оновлено.');
  process.exit(0);
}

// ---------- Озвучка ----------
const key = apiKey();
const account = await subscription(key);
if (account) console.log(`Кредити акаунта: лишилось ${fmt(account.limit - account.used)} з ${fmt(account.limit)}.`);
if (!args.yes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Озвучити ${fmt(plan.length)} записів ≈ ${fmt(chars * CREDITS_PER_CHAR)} кредитів? Напишіть «так»: `);
  rl.close();
  if (!/^(так|tak|yes|y|т)$/i.test(answer.trim())) process.exit(0);
}

const sha = (data, size) => createHash('sha1').update(data).digest('hex').slice(0, size);
const respell = config.respell?.[lang] ?? {};
let spent = 0;
let next = 0;
let recorded = 0;
let failure = null;
async function worker() {
  while (!failure && next < plan.length) {
    const take = plan[next++];
    try {
      const result = await synthesize({ key, voiceId, text: respell[take.text] ?? respell[take.key] ?? take.text, lang, config, context: contextFor(take) });
      if (result.audio.length < game.MIN_CLIP_BYTES) throw new Error(`сервіс повернув порожній запис (${result.audio.length} байтів)`);
      const file = clips[take.key] === undefined ? sha(take.key, 12) : `${sha(take.key, 12)}-${sha(result.audio, 6)}`;
      writeFileSync(`${DIR}${file}.mp3`, result.audio);
      clips[take.key] = file;
      spent += result.cost ?? take.text.length;
      recorded++;
      await save(false);
      process.stdout.write(`\r${recorded} / ${plan.length} · ${fmt(spent)} кредитів`);
    } catch (error) {
      failure ??= { text: take.text, message: error.message };
    }
  }
}
await Promise.all(Array.from({ length: Math.max(1, Number(args.workers)) }, worker));
const { complete, bytes } = await save(true);
if (failure) stop(`\nЗупинилось на «${failure.text}»: ${failure.message}\nЗаписане збережено — повторний запуск продовжить із цього місця.`);
console.log(`\nГотово: ${fmt(Object.keys(clips).length)} записів (${fmt(bytes / 1e6)} МБ), витрачено ≈ ${fmt(spent)} кредитів.`);
console.log(`Тепер дитина чує: ${shares(voice())}.`);
console.log(`Далі: вирізки з нових записів — node tools/voice/cuts.mjs --lang ${lang}; послухати — node tools/voice/compare.mjs --lang ${lang}; перевірити — npm run voice:verify; закомітити public/audio/${lang}/ і маніфест.`);
if (complete) console.log(`Записами можна сказати все, що гра каже мовою «${lang}»: їй місце в RECORDED_ONLY (src/speech/voicePolicy.ts) — далі це береже кожна збірка.`);
