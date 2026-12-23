// Перевірка розкладки ВСІХ пресетів міні-ігор (dev/games/presets.ts) на одному розмірі екрана — виконується на сторінці через tools/shot.mjs --json.
// Для кожного: предмети й кнопки не виходять за дошку, кнопки, плитки, Kubik і хмаринка — за екран, і ніщо не накладається. Дошка не менша за 120×120.
//   npm run dev, далі:
//   node tools/shot.mjs --url="http://localhost:5173/#/start" --w=360 --h=640 --touch --wait=900 --json="$(cat tools/games-audit.js)"
// Розміри, на яких це має бути чисто: телефон у браузері (видно адресний рядок) 360×640, 390×664, 375×553, боком 740×300, 667×331; встановлена гра
// 390×844, 844×390, iPhone з вирізом (--insets=0,47,21,47 боком); планшет 768×1024, 1024×768; ПК 1280×720.
// Швидше — частинами: "window.__part=[0,2];$(cat …)" і "window.__part=[1,2];$(cat …)" у двох процесах; лише деякі — window.__ids=['pack-loose'].
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const { tts } = await import('/src/speech/tts.ts');
  tts.setHidden(true); // голос мовчить, завдання одразу готове
  const { PRESETS } = await import('/src/dev/games/presets.ts');
  const style = document.createElement('style');
  style.textContent = '*{animation-duration:0s!important;transition-duration:0s!important;animation-delay:0s!important}';
  document.head.append(style);

  const [part, parts] = window.__part ?? [0, 1];
  const list = PRESETS.filter((p) => !window.__ids || window.__ids.includes(p.id)).filter((_, i) => i % parts === part);
  const W = innerWidth, H = innerHeight;
  const visible = (el) => {
    const s = getComputedStyle(el), b = el.getBoundingClientRect();
    return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && b.width > 3 && b.height > 3;
  };
  const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('class')?.split(' ')[0] || el.tagName).slice(0, 26);
  const bad = {};
  let board = '';
  for (const p of list) {
    location.hash = `#/dev/games?preset=${p.id}&seed=${window.__seed ?? 7}&panel=0`;
    await sleep(window.__wait ?? 420);
    const main = document.querySelector('main[data-kind]');
    if (!main) {
      bad[p.id] = 'немає гри';
      continue;
    }
    const zone = (c) => main.querySelector(`:scope > [class*="_${c}_"]`);
    const scene = zone('scene'), area = scene.getBoundingClientRect(), issues = [];
    board = `${Math.round(area.width)}×${Math.round(area.height)}`;
    if (area.width < 120 || area.height < 120) issues.push(`мала дошка ${board}`);
    for (const el of scene.querySelectorAll('button, img, svg, [role="img"]')) {
      if (!visible(el)) continue;
      const b = el.getBoundingClientRect();
      const out = Math.max(area.left - b.left, area.top - b.top, b.right - area.right, b.bottom - area.bottom);
      if (out > 4) {
        issues.push(`за дошкою: ${name(el)} ${Math.round(out)} px`);
        break;
      }
    }
    const boxes = [...main.querySelectorAll('button, [data-layout] > *, [class*="_tray_"] > *')].filter(visible).map((el) => [el, el.getBoundingClientRect()]);
    for (const [el, b] of boxes) {
      if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) issues.push(`за екраном: ${name(el)} ${[b.left, b.top, b.right, b.bottom].map(Math.round).join(',')}`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, A] = boxes[i], [c, C] = boxes[j];
        if (a.contains(c) || c.contains(a) || (scene.contains(a) && scene.contains(c))) continue; // усередині сцени гра відповідає сама (тести)
        const w = Math.min(A.right, C.right) - Math.max(A.left, C.left), h = Math.min(A.bottom, C.bottom) - Math.max(A.top, C.top);
        if (w > 2 && h > 2) issues.push(`накладання: ${name(a)} × ${name(c)} ${Math.round(w)}×${Math.round(h)}`);
      }
    }
    if (issues.length) bad[p.id] = issues.slice(0, 5);
  }
  return { board, checked: list.length, bad: Object.keys(bad).length ? bad : 'ok' };
})();
