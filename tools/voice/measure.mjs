// Наскільки складене речення схоже на ціле — без слухання (0 кредитів, ≈ 20 с). Бере точний звук кнопок сторінки проби (audition.mjs):
//   node tools/voice/measure.mjs [--lang pl]
// «Несхожість» — середня відстань звучання (менше — ближче). «Тон» — на скільки півтонів кожна частина вища чи нижча, ніж у цілому реченні.
// Природність однаково вирішує вухо: це лише підказка, де щось не так.
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { ROOT } from './eleven.mjs';
import { crop, features, find, median, pcmFrom, semitones, soundRange, SR, TO_BASE64 } from './sound.mjs';

const { lang } = parseArgs({ options: { lang: { type: 'string', default: 'pl' } } }).values;
const page = `${ROOT}voice-samples/audition-${lang}.html`;
if (!existsSync(page)) throw new Error(`Спершу зробіть сторінку: node tools/voice/audition.mjs --lang ${lang}`);

/** Кнопка грає не в колонки, а в OfflineAudioContext: та сама черга, паузи й згасання. Кожну частину — ще й окремо, щоб порівняти тон. */
const js = `(async()=>{${TO_BASE64}
const render=async(b,parts)=>{ctx=new OfflineAudioContext(1,${SR}*8,${SR});ctx.resume=async()=>{};b.dataset.play=JSON.stringify(parts);b.click();await new Promise((r)=>setTimeout(r,60));return toBase64((await ctx.startRendering()).getChannelData(0))};
const out={};
for(const li of document.querySelectorAll('li:has(h3)'))for(const [i,b] of [...li.querySelectorAll('[data-play]')].slice(0,3).entries()){
const parts=JSON.parse(b.dataset.play),name=li.querySelector('.t').textContent+'|'+['ціле','А','Б'][i];
out[name]=await render(b,parts);if(i)for(const [k,p] of parts.entries())out[name+'|'+k]=await render(b,[p]);
}return out})()`;
const sounds = pcmFrom(pathToFileURL(page).href, js);

const framesOf = (name) => features(crop(sounds[name], ...soundRange(sounds[name])));
const tone = (frames) => median(frames.filter((f) => f.hz).map((f) => f.hz));
const show = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1).replace('.', ',')}`;
for (const text of new Set(Object.keys(sounds).map((name) => name.split('|')[0]))) {
  const whole = framesOf(`${text}|ціле`);
  console.log(`\n${text}`);
  for (const way of ['А', 'Б'].filter((w) => sounds[`${text}|${w}`])) {
    const parts = Object.keys(sounds).filter((name) => name.startsWith(`${text}|${way}|`)).map(framesOf);
    const tones = parts.map((part) => {
      const at = find(part, whole);
      return show(semitones(tone(part), tone(whole.slice(at.from, at.to + 1))));
    });
    console.log(`  ${way}: несхожість ${find(framesOf(`${text}|${way}`), whole).cost.toFixed(1).replace('.', ',')}; тон частин ${tones.join(' | ')}`);
  }
}
