// Сторінка проби (audition.mjs): усі записи вбудовано, програвач — Web Audio, як у грі. Без мережі.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const GRADE = { same: 'те саме іншими словами', cut: 'зі шматків', short: 'коротше: решту видно на екрані' };

const button = (label, play, hint = '') => (play ? `<button data-play="${esc(JSON.stringify(play))}">▶ ${label}</button>${hint ? `<small>${esc(hint)}</small>` : ''}` : `<button disabled>${label} — ще не записано</button>`);
const vote = (id) => `<fieldset data-id="${esc(id)}">${['природно', 'терпимо', 'погано'].map((v) => `<label><input type="radio" name="${esc(id)}" value="${v}"> ${v}</label>`).join('')}</fieldset>`;

export function auditionPage(data) {
  const replace = data.replace.map((r) => `<li><p class="t">${esc(r.text)}</p>${r.whole ? button('ціле речення', r.whole) : ''}
    ${r.now ? button('як скаже гра', r.now.play, `«${r.now.says}» — ${GRADE[r.now.grade]}`) : '<em>сказати нічим</em>'}${vote(`заміна: ${r.text}`)}</li>`).join('\n');
  const pieces = data.pieces.map((p) => `<li><h3>${esc(p.title)}</h3><p class="t">${esc(p.text)}</p>
    <div>${button('ціле речення', p.whole)}</div>
    <div>${button('А: шматок, озвучений окремо', p.piece)}${p.piece ? vote(`А: ${p.title}`) : ''}</div>
    <div>${button('Б: шматок, вирізаний з іншого речення', p.cut)}${p.cut ? vote(`Б: ${p.title}`) : ''}</div>
    ${p.now ? `<div>${button('зараз, без шматків', p.now.play, `«${p.now.says}»`)}</div>` : ''}</li>`).join('\n');
  return `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Klockowo — проба голосу (${data.lang})</title>
<style>
body{font:17px/1.5 system-ui,sans-serif;margin:0 auto;padding:16px;max-width:820px;color:#2d2a4a;background:#fff7e8}
ol{padding:0;list-style:none}li{background:#fff;border-radius:14px;padding:14px 16px;margin:12px 0;box-shadow:0 1px 4px #0002}
.t{font-weight:700;margin:0 0 8px}h3{margin:0;font-size:15px;color:#6a5f8a}small{display:block;color:#555;margin:2px 0 6px}
button{font:inherit;min-height:44px;padding:6px 16px;margin:4px 8px 4px 0;border-radius:999px;border:2px solid #b4500f;background:#c85a14;color:#fff}
button:disabled{background:#e8e3da;border-color:#d5cec2;color:#6b6457}button.on{background:#1f7a4d;border-color:#175c3a}
fieldset{border:0;padding:0;margin:4px 0}label{display:inline-block;padding:6px 12px 6px 0}
.bar{position:sticky;top:0;background:#fff7e8;padding:8px 0;border-bottom:2px solid #e6d9bd}input[type=range]{width:220px;vertical-align:middle}
textarea{width:100%;height:160px;font:14px monospace;box-sizing:border-box}
</style>
<h1>Проба голосу — ${data.lang === 'pl' ? 'польська' : 'українська'}</h1>
<p>Послухайте й позначте. Унизу натисніть «Скласти відповідь» і вставте текст у чат.</p>
${data.pieces.length ? `<div class="bar"><label>Пауза між шматками: <input id="gap" type="range" min="0" max="450" step="10" value="180"> <output id="gapv">180</output> мс</label></div>
<h2>1. Шматки: чи чути шов?</h2><ol>${pieces}</ol>` : ''}
<h2>${data.pieces.length ? '2. ' : ''}Заміни, які працюють без нових записів</h2><ol>${replace}</ol>
<button id="sum">Скласти відповідь</button><textarea id="out" readonly aria-label="Відповідь для чату"></textarea>
<script>
const AUDIO=${JSON.stringify(data.audio)};
let ctx,playing=[],buffers={},run=0;
const load=async f=>buffers[f]??=await ctx.decodeAudioData(Uint8Array.from(atob(AUDIO[f]),c=>c.charCodeAt(0)).buffer);
// межа шматка — у найтихішому місці поруч із міткою (±60 мс): мітка й декодований звук трохи зсунуті
const quiet=(b,t)=>{const d=b.getChannelData(0),r=b.sampleRate,w=Math.round(r*.008);let best=t,min=1e9;for(let x=Math.max(0,t-.06);x<=Math.min(b.duration-.01,t+.06);x+=.004){let s=0;const i=Math.round(x*r);for(let k=0;k<w;k++)s+=Math.abs(d[i+k]||0);if(s<min){min=s;best=x}}return best};
const stop=()=>{for(const s of playing)try{s.stop()}catch{}playing=[];document.querySelectorAll('.on').forEach(b=>b.classList.remove('on'))};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-play]');if(!b)return;ctx??=new AudioContext();await ctx.resume();stop();const me=++run;b.classList.add('on');
 const parts=JSON.parse(b.dataset.play),bufs=await Promise.all(parts.map(p=>load(p.file)));if(me!==run)return;
 let at=ctx.currentTime+.05;const slider=document.getElementById('gap');
 parts.forEach((p,i)=>{const buf=bufs[i],a=p.from===undefined?0:quiet(buf,p.from),z=p.to===undefined?buf.duration:quiet(buf,p.to),g=ctx.createGain(),s=ctx.createBufferSource();
  s.buffer=buf;s.connect(g).connect(ctx.destination);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(1,at+.006);g.gain.setValueAtTime(1,at+z-a-.012);g.gain.linearRampToValueAtTime(0,at+z-a);
  s.start(at,a,z-a);playing.push(s);at+=z-a+(p.gapMs??(slider?+slider.value:180))/1000;if(i===parts.length-1)s.onended=()=>me===run&&stop()})});
const gap=document.getElementById('gap');if(gap)gap.oninput=()=>gapv.value=gap.value;
sum.onclick=()=>{out.value='Проба голосу (${data.lang})'+(gap?', пауза '+gap.value+' мс':'')+'\\n'+[...document.querySelectorAll('input:checked')].map(i=>i.value+' — '+i.name).join('\\n');out.select()};
</script></html>\n`;
}
