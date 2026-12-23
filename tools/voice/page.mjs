// Спільне для сторінок прослуховування (auditionPage.mjs, cutsPage.mjs): вигляд, оцінки й «Скласти відповідь». Один файл, без мережі.
export const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const vote = (id) => `<fieldset data-id="${esc(id)}">${['природно', 'терпимо', 'погано'].map((v) => `<label><input type="radio" name="${esc(id)}" value="${v}"> ${v}</label>`).join('')}</fieldset>`;

export const STYLE = `
body{font:17px/1.5 system-ui,sans-serif;margin:0 auto;padding:16px;max-width:820px;color:#2d2a4a;background:#fff7e8}
ol{padding:0;list-style:none}li{background:#fff;border-radius:14px;padding:14px 16px;margin:12px 0;box-shadow:0 1px 4px #0002}
.t{font-weight:700;margin:0 0 8px}h3{margin:0;font-size:15px;color:#6a5f8a}small{display:block;color:#555;margin:2px 0 6px}
button{font:inherit;min-height:44px;padding:6px 16px;margin:4px 8px 4px 0;border-radius:999px;border:2px solid #b4500f;background:#c85a14;color:#fff}
button:disabled{background:#e8e3da;border-color:#d5cec2;color:#6b6457}button.on{background:#1f7a4d;border-color:#175c3a}
fieldset{border:0;padding:0;margin:4px 0}label{display:inline-block;padding:6px 12px 6px 0}
input[type=range]{width:220px;vertical-align:middle}
textarea{width:100%;height:160px;font:14px monospace;box-sizing:border-box}
`;

export const ANSWER = `<button id="sum">Скласти відповідь</button> <output id="done"></output><textarea id="out" readonly aria-label="Відповідь для чату"></textarea>`;
/** JS кнопки «Скласти відповідь»; `title` — JS-вираз із назвою проби. */
export const answerScript = (title) => `document.getElementById('sum').onclick=()=>{
  const votes=[...document.querySelectorAll('input:checked')],all=document.querySelectorAll('fieldset').length,out=document.getElementById('out');
  out.value=(${title})+', оцінено '+votes.length+' з '+all+'\\n'+votes.map(i=>i.value+' — '+i.name).join('\\n');
  out.select();
  let copied=false;try{copied=document.execCommand('copy')}catch{}
  document.getElementById('done').textContent=copied?'Скопійовано — вставте в чат.':'Скопіюйте текст нижче й вставте в чат.';
};`;
