// Сторінка проби (audition.mjs): усі записи вбудовано, без мережі. Програвач — Web Audio, як у грі: де в записі звук, визначає та сама функція
// (soundBounds із src/speech/webAudioPlayer.ts). Заміни звучать точно з паузами гри (gapMs), шматки — з природною тишею на стиках (pauseMs).
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const GRADE = { same: 'те саме іншими словами', cut: 'зі шматків', short: 'коротше: решту видно на екрані' };

const button = (label, play, hint = '') => (play ? `<button data-play="${esc(JSON.stringify(play))}">▶ ${label}</button>${hint ? `<small>${esc(hint)}</small>` : ''}` : `<button disabled>${label} — ще не записано</button>`);
const vote = (id) => `<fieldset data-id="${esc(id)}">${['природно', 'терпимо', 'погано'].map((v) => `<label><input type="radio" name="${esc(id)}" value="${v}"> ${v}</label>`).join('')}</fieldset>`;

/** `player` — модуль гри webAudioPlayer.ts: { soundBounds, LEAD_S, TAIL_S }. */
export function auditionPage(data, player) {
  const replace = data.replace.map((r) => `<li><p class="t">${esc(r.text)}</p>${r.whole ? button('ціле речення', r.whole) : ''}
    ${r.now ? button('як скаже гра', r.now.play, `«${r.now.says}» — ${GRADE[r.now.grade]}`) : '<em>сказати нічим</em>'}${vote(`заміна: ${r.text}`)}</li>`).join('\n');
  const pieces = data.pieces.map((p) => `<li><h3>${esc(p.title)}</h3><p class="t">${esc(p.text)}</p>
    <div>${button('ціле речення', p.whole, 'зразок')}</div>
    <div>${button('А: окремі записи', p.a)}${p.a ? vote(`А: ${p.title}`) : ''}</div>
    <div>${button('Б: вирізано з інших речень гри', p.b)}${p.b ? vote(`Б: ${p.title}`) : ''}</div>
    ${p.now ? `<div>${button('як гра каже зараз', p.now.play, `«${p.now.says}»`)}</div>` : ''}</li>`).join('\n');
  return `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Klockowo — проба голосу (${data.lang})</title>
<style>
body{font:17px/1.5 system-ui,sans-serif;margin:0 auto;padding:16px;max-width:820px;color:#2d2a4a;background:#fff7e8}
ol{padding:0;list-style:none}li{background:#fff;border-radius:14px;padding:14px 16px;margin:12px 0;box-shadow:0 1px 4px #0002}
.t{font-weight:700;margin:0 0 8px}h3{margin:0;font-size:15px;color:#6a5f8a}small{display:block;color:#555;margin:2px 0 6px}
button{font:inherit;min-height:44px;padding:6px 16px;margin:4px 8px 4px 0;border-radius:999px;border:2px solid #b4500f;background:#c85a14;color:#fff}
button:disabled{background:#e8e3da;border-color:#d5cec2;color:#6b6457}button.on{background:#1f7a4d;border-color:#175c3a}
fieldset{border:0;padding:0;margin:4px 0}label{display:inline-block;padding:6px 12px 6px 0}
input[type=range]{width:220px;vertical-align:middle}
textarea{width:100%;height:160px;font:14px monospace;box-sizing:border-box}
</style>
<h1>Проба голосу — ${data.lang === 'pl' ? 'польська' : 'українська'}</h1>
<p>Послухайте й позначте — кілька хвилин; можна оцінити й не все. Унизу натисніть «Скласти відповідь» і вставте текст у чат. Не чути? Додайте гучність; на iPhone ще вимкніть беззвучний режим.</p>
${data.pieces.length ? `<h2>1. Речення, складені зі шматків: чи звучать як одне?</h2>
<p>«Ціле речення» — зразок. А і Б — те саме, складене з частин двома способами: чи чути, що воно складене?</p>
<p>Якщо з довшою паузою між частинами краще — посуньте: <label><input id="gap" type="range" min="0" max="300" step="10" value="0"> +<output id="gapv">0</output> мс</label></p>
<ol>${pieces}</ol>` : ''}
<h2>${data.pieces.length ? '2. ' : ''}Що гра каже зараз замість незаписаних речень</h2>
<p>Чи можна так лишити? Предмети й числа дитина водночас бачить на екрані.</p>
<ol>${replace}</ol>
<button id="sum">Скласти відповідь</button> <output id="done"></output><textarea id="out" readonly aria-label="Відповідь для чату"></textarea>
<script>
const AUDIO=${JSON.stringify(data.audio)};
const LEAD_S=${player.LEAD_S},TAIL_S=${player.TAIL_S};
${player.soundBounds.toString()}
const $=id=>document.getElementById(id);
let ctx,playing=[],run=0;
const clips={};
async function load(file){
  if(!clips[file]){
    const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(AUDIO[file]),c=>c.charCodeAt(0)).buffer);
    clips[file]={buffer,...soundBounds(buffer.getChannelData(0),buffer.sampleRate)};
  }
  return clips[file];
}
/** Перший і останній звук відрізка from–to, с. Поле з тиші — щоб soundBounds не впиралась у край. */
function sound({buffer},from=0,to=buffer.duration){
  const r=buffer.sampleRate,part=buffer.getChannelData(0).subarray(Math.round(from*r),Math.round(to*r)),pad=Math.ceil(r*.1),d=new Float32Array(part.length+2*pad);
  d.set(part,pad);const b=soundBounds(d,r);
  return {first:from+b.from+LEAD_S-pad/r,last:from+b.to-TAIL_S-pad/r};
}
/** Що й коли грати: [{ clip, at, from, to, fade }], секунди від початку. gapMs — як у грі: після обрізаного запису; pauseMs — від звуку до звуку. */
function schedule(parts,loaded,extraMs){
  let at=0,next=LEAD_S; // next — коли має озватися перший звук наступної частини
  return parts.map((p,i)=>{
    const clip=loaded[i];
    if(p.pauseMs===undefined){const item={clip,at,from:clip.from,to:clip.to,fade:.012};at+=clip.to-clip.from+(p.gapMs??0)/1000;return item}
    const {first,last}=sound(clip,p.from,p.to),from=Math.max(p.from??0,first-LEAD_S),end=p.to??clip.buffer.duration,to=Math.min(end,last+TAIL_S);
    // запис обривається на голосній (озвучено без крапки) — м'яке згасання замість клацання
    const item={clip,at:Math.max(0,next-(first-from)),from,to,fade:end-last<.01?.04:.012};
    next+=last-first+(p.pauseMs+extraMs)/1000;return item;
  });
}
function stop(){
  for(const s of playing)try{s.stop()}catch{}
  playing=[];document.querySelectorAll('.on').forEach(b=>b.classList.remove('on'));
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-play]');if(!b)return;
  ctx??=new AudioContext();await ctx.resume();stop();
  const me=++run;b.classList.add('on');
  const parts=JSON.parse(b.dataset.play),loaded=await Promise.all(parts.map(p=>load(p.file)));if(me!==run)return;
  const start=ctx.currentTime+.05,items=schedule(parts,loaded,Number($('gap')?.value??0));
  items.forEach(({clip,at,from,to,fade},i)=>{
    const g=ctx.createGain(),s=ctx.createBufferSource(),t=start+at,end=t+to-from;
    s.buffer=clip.buffer;s.connect(g).connect(ctx.destination);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+.006);g.gain.setValueAtTime(1,end-fade);g.gain.linearRampToValueAtTime(0,end);
    s.start(t,from,to-from);playing.push(s);
    if(i===items.length-1)s.onended=()=>me===run&&stop();
  });
});
if($('gap'))$('gap').oninput=()=>{$('gapv').value=$('gap').value};
$('sum').onclick=()=>{
  const votes=[...document.querySelectorAll('input:checked')],all=document.querySelectorAll('fieldset').length;
  $('out').value='Проба голосу (${data.lang})'+(Number($('gap')?.value)?', паузи довші на '+$('gap').value+' мс':'')+', оцінено '+votes.length+' з '+all+'\\n'+votes.map(i=>i.value+' — '+i.name).join('\\n');
  $('out').select();
  let copied=false;try{copied=document.execCommand('copy')}catch{}
  $('done').textContent=copied?'Скопійовано — вставте в чат.':'Скопіюйте текст нижче й вставте в чат.';
};
</script></html>\n`;
}
