// Вирізки для речень, яких немає серед записів (V10c2): node tools/voice/cuts.mjs [--lang pl|uk] [--dry]
// Знаходить у записаних реченнях їхні частини («…dodać pięć…») і пише src/speech/voice/manifests/<мова>.cuts.json. 0 кредитів, без ключа, ≈ 1 хв.
// Запускайте після кожного запису (generate.mjs): нові речення дають нові частини. На які частини ділити — вирішують правила гри (speech/voice/rules*.ts).
//  1) межі слів — align.mjs (дві незалежні моделі), різ — у найтихішому місці поруч;
//  2) з кількох вимов тієї самої частини — найзвичніша; сумнівні (LIMITS) не беремо: такі речення гра каже, як досі, — іншими словами чи коротше;
//  3) перевірка без слухання: записані речення складаємо кодом гри з вирізок ІНШИХ речень і порівнюємо з їхніми цілими записами.
// Послухати — node tools/voice/cutsPage.mjs. --dry — нічого не писати.
import { parseArgs } from 'node:util';
import { alignWords } from './align.mjs';
import { openApp } from './app.mjs';
import { toneGap } from './cutting.mjs';
import { decode } from './decode.mjs';
import { audioDir, cutsPath, readManifest, writeCuts, writeManifest } from './manifest.mjs';
import { openPool } from './pool.mjs';
import { median, SR } from './sound.mjs';

const { values: args } = parseArgs({ options: { lang: { type: 'string', default: 'pl' }, dry: { type: 'boolean', default: false } } });
const { lang } = args;
const CUTTING = new URL('./cutting.mjs', import.meta.url).href;

/** Коли вирізка сумнівна (калібровано на польських записах, docs/VOICE_V10.md «Вирізки в грі»). */
const LIMITS = {
  unsure: 0.025, // с: дві моделі чують межу в різних місцях
  edge: -5, // дБ: різ просто посеред гучного звуку
  length: 0.45, // log2: на третину коротша чи довша за решту вимов
  // чи ті самі слова: досить схожості або з іншим реченням (та сама частина — 95 % до 31, чужа — від 31), або з окремим записом (96 % до 24, чужий — від 21)
  unlike: 31,
  alone: 24,
};
const LEAD = 0.02; // с, запас до першого звуку й після останнього — як у грі (webAudioPlayer.ts)
const TAIL = 0.07;
const CHECKED = 120; // скільки речень кожного шаблону перевіряти
const pct = (values, p) => [...values].sort((a, b) => a - b)[Math.floor(p * (values.length - 1))] ?? NaN;
const num = (x, digits = 1) => x.toFixed(digits).replace('.', ',').replace('-', '−');
const started = performance.now();
const step = (text) => console.log(`${num((performance.now() - started) / 1000, 0).padStart(3)} с · ${text}`);

const app = await openApp();
const pool = openPool();
try {
  const game = {};
  for (const file of ['speech/clips', 'speech/cutSound', 'speech/voice/templates', 'speech/voice/voicing', 'dev/voice/cuts', 'dev/voice/recording', 'dev/voice/units']) {
    Object.assign(game, await app.load(`/src/${file}.ts`));
  }
  (await app.load('/src/speech/language.ts')).setLanguage(lang);
  const heard = await (await app.load('/src/dev/voice/journey.ts')).playJourneys();
  const sentences = [...(await (await app.load('/src/dev/voice/domain.ts')).allSentences()).keys()];
  const manifest = readManifest(lang);
  const { clips } = manifest;
  const idOf = (key) => game.templateOf(lang, key)?.id;
  const needed = game.neededCuts(lang, clips, sentences, heard);

  // ---------- Частини записаних речень ----------
  const sources = Object.entries(clips).flatMap(([key, file]) => {
    const parts = game.partsIn(lang, key);
    return parts ? [{ key, file, id: idOf(key), parts: parts.map((part) => ({ key: part, words: game.wordsOf(part).length })) }] : [];
  });
  /** Окремий запис тих самих слів («trzydzieści dziewięć», «pięć jabłek»): за ним видно, що у вирізці все на місці. */
  const aloneKey = (key) => game.wordsOf(key).map((_, i, words) => words.slice(i).join(' ')).find((words) => words in clips);
  const singles = [...new Set([...needed.keys()].map(aloneKey).filter(Boolean))].map((key) => ({ key, file: clips[key] }));
  const items = [...sources, ...singles];
  step(`потрібно вирізок ${needed.size}; речень, які діляться на частини, — ${sources.length}`);
  const sound = await decode(items.map(({ file }) => [file, `${audioDir(lang)}${file}.mp3`]));
  step('записи розкодовано');
  const spans = await alignWords(pool, lang, items.map(({ key, file }) => ({ text: key, x: sound[file] })));
  step('межі слів знайдено');
  (await pool.map(CUTTING, 'takesOf', sources.map(({ file, parts }, i) => ({ file, x: sound[file], spans: spans[i], parts })))).forEach((list, i) => {
    const { id, key } = sources[i];
    const place = (nth) => (id === 'numberList' ? (nth === 0 ? 'перше' : nth === list.length - 1 ? 'останнє' : 'посередині') : nth);
    sources[i].takes = list.map((take, nth) => ({ ...take, id, sentence: key, slot: `${id} ${place(nth)}` }));
  });
  const takes = sources.flatMap((source) => source.takes);
  /** Звична мелодія кожного місця в реченні: складене речення звучить рівно, коли кожна частина — з типовим для свого місця тоном. */
  const usual = Object.fromEntries(Object.entries(Object.groupBy(takes, ({ slot }) => slot)).map(([slot, list]) => [slot, [0, 1, 2].map((i) => median(list.map(({ tones }) => tones[i]).filter(Number.isFinite)))]));
  const groups = Object.values(Object.groupBy(takes.filter(({ key }) => game.isCutKey(key)), ({ key }) => key));
  (await pool.map(CUTTING, 'compareTakes', groups)).forEach((list, g) => list.forEach((versus, i) => (groups[g][i].versus = versus)));

  // ---------- Найзвичніша вимова ----------
  const flaws = ({ unsure, edges, versus }) =>
    [
      unsure > LIMITS.unsure && `межа непевна (±${num(unsure * 1000, 0)} мс)`,
      Math.max(...edges) > LIMITS.edge && 'різ посеред гучного звуку',
      Math.abs(versus.longer) > LIMITS.length && 'інша довжина',
    ].filter(Boolean);
  const above = (value, limit) => Math.max(0, value - limit);
  const score = (take) =>
    100 * flaws(take).length +
    (take.versus.others > 0 ? take.versus.unlike + 1.2 * take.versus.tone + 8 * Math.abs(take.versus.longer) + 0.5 * above(Math.abs(take.versus.louder), 1) : 24) +
    toneGap(take.tones, usual[take.slot]) + take.edges.reduce((sum, edge) => sum + 0.12 * above(edge, -40), 0) + 100 * above(take.unsure, 0.01) + 500 * above(take.shaky, 0.003) +
    (!needed.has(take.key) || needed.get(take.key).has(take.id) ? 0 : 6); // «…to pięć» у «сусідах» і в «діжечках» звучить по-різному
  const ranked = new Map(groups.map((list) => [list[0].key, list.sort((a, b) => score(a) - score(b))]));
  const best = [...ranked].filter(([key]) => needed.has(key)).map(([, [take]]) => take);

  const known = best.filter(({ key }) => aloneKey(key));
  (await pool.map(CUTTING, 'findWords', known.map(({ key, file, first, last }) => ({ x: sound[clips[aloneKey(key)]], part: { x: sound[file], from: first, to: last } })))).forEach((cost, i) => (known[i].alone = cost));
  const doubts = (take) => [...flaws(take), ...(take.versus.closest <= LIMITS.unlike || take.alone <= LIMITS.alone ? [] : ['слова не підтверджено іншим записом'])];
  const doubtful = best.flatMap((take) => (doubts(take).length > 0 ? [{ take, why: doubts(take).join(', ') }] : []));
  const bad = new Set(doubtful.map(({ take }) => take));
  const ms = (s) => Math.round(s * 1000) / 1000;
  const cutOf = (take) => [take.file, ms(Math.max(take.from, take.first - LEAD) - take.zero), ms(Math.min(take.to, take.last + TAIL) - take.zero)];
  const cuts = Object.fromEntries(best.filter((take) => !bad.has(take)).map((take) => [take.key, cutOf(take)]));
  step(`вирізок ${Object.keys(cuts).length}, сумнівних ${doubtful.length}, немає звідки взяти ${needed.size - best.length}`);
  for (const { take, why } of doubtful) console.log(`      «${take.key}» з «${take.sentence}»: ${why}`);

  // ---------- Перевірка: складене ↔ ціле ----------
  /** Речення з вирізок інших речень — так, як його складе гра; null — інших джерел для якоїсь частини немає. */
  const rebuild = ({ key, file }) => {
    const { parts, gapMs } = game.waysOf(lang, key).find((way) => way.grade === 'cut');
    const pieces = parts.map((part, i) => {
      const take = game.keysOf(part).map((k) => ranked.get(k)?.find((t) => t.file !== file && flaws(t).length === 0)).find(Boolean);
      const whole = take ? null : game.keysOf(part).map((k) => clips[k]).find(Boolean);
      return take || whole ? { data: sound[take?.file ?? whole], cut: take && cutOf(take).slice(1), gapMs: i === parts.length - 1 ? 0 : typeof gapMs === 'number' ? gapMs : gapMs[i], take } : null;
    });
    return pieces.every((piece) => piece?.data) ? pieces : null;
  };
  const wanted = new Set([...needed.values()].flatMap((ids) => [...ids]));
  const checks = Object.values(Object.groupBy(sources.filter(({ id }) => wanted.has(id)), ({ id }) => id)).flatMap((list) =>
    list.map((source) => ({ source, pieces: rebuild(source) })).filter(({ pieces }) => pieces).slice(0, CHECKED),
  );
  (await pool.map(CUTTING, 'compareSentences', checks.map(({ source, pieces }) => ({ joined: game.joinSlices(pieces, SR), whole: sound[source.file] })))).forEach((result, i) => {
    const { source, pieces } = checks[i];
    const tones = pieces.map(({ take }, nth) => (take ? take.tones[0] - source.takes[nth].tones[0] : NaN));
    Object.assign(checks[i], result, { tones, tone: Math.max(0, ...tones.map((t) => Math.abs(t)).filter(Number.isFinite)) });
  });
  step('складені речення порівняно з цілими (несхожість: медіана / 90 % / найбільша · різниця тону, півтони: медіана / 90 %):');
  for (const [id, list] of Object.entries(Object.groupBy(checks, ({ source }) => source.id))) {
    const costs = list.map(({ cost }) => cost);
    const tones = list.map(({ tone }) => tone);
    console.log(`      ${id.padEnd(16)} ${String(list.length).padStart(4)} речень · ${num(median(costs))} / ${num(pct(costs, 0.9))} / ${num(Math.max(...costs))} · ${num(median(tones))} / ${num(pct(tones, 0.9))}`);
  }

  // ---------- Підсумок ----------
  const all = { ...cuts, ...clips };
  const share = (have) => {
    const s = game.heardShares(lang, have, heard);
    return `цілим записом ${num(s.whole, 2)} %, іншими словами ${num(s.same, 2)} %, з вирізок ${num(s.cut, 2)} %, коротше ${num(s.short, 2)} %, нічим ${num(s.none, 2)} %`;
  };
  step(`без вирізок: ${share(clips)}`);
  step(`з вирізками: ${share(all)}`);
  if (args.dry) step(`--dry: ${cutsPath(lang)} не змінено`);
  else {
    writeCuts(lang, cuts);
    writeManifest(lang, { ...manifest, core: game.coreFiles(lang, all, heard, game.CORE_SIZE) });
    step(`записано: ${cutsPath(lang)}`);
  }
} finally {
  await Promise.all([pool.close(), app.close()]);
}
