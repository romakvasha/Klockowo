// Переходи між екранами з УВІМКНЕНИМИ анімаціями: чи не стає сторінка на мить ширшою за телефон — виконується на сторінці через tools/shot.mjs --json.
// Мобільний Chrome тоді збільшує вікно (innerWidth 390 → 441), і екрани, що рахують масштаб із розміру вікна (useViewport), лишаються з неправильним.
// layout-audit.js і games-audit.js вимикають анімації, тому такого не бачать.
//   node tools/shot.mjs --url="http://localhost:5173/#/start" --w=390 --h=664 --touch --wait=900 --json="$(cat tools/transition-audit.js)"
(async () => {
  const { appStore } = await import('/src/store/index.ts');
  const { mainLevelIds, WORLD_KEYS } = await import('/src/curriculum/worlds.ts');
  const st = () => appStore.getState();
  if (!st().profiles?.length) st().addProfile({ pup: 'pon' });
  for (const w of WORLD_KEYS) for (const id of mainLevelIds(w)) st().completeLevel(id, { firstTry: 6, togetherUsed: false });
  sessionStorage.setItem('klockowo.parentAccess', String(Date.now()));

  const W = document.documentElement.clientWidth;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX) && p.getBoundingClientRect().right <= W + 1) return true;
    }
    return false;
  };
  const routes = window.__routes ?? ['/start', '/pup', '/map', '/world/w1', '/mission/w2-1', '/play/w1-1', '/done/w1-1', '/world-done/w1', '/album', '/badges', '/playground', '/break', '/end', '/parent'];
  const bad = {};
  for (const route of routes) {
    location.hash = '#/start';
    await sleep(250);
    location.hash = `#${route}`;
    const wide = new Map();
    let widest = W;
    for (const t0 = performance.now(); performance.now() - t0 < 1500; ) {
      await new Promise(requestAnimationFrame);
      widest = Math.max(widest, innerWidth);
      for (const el of document.querySelectorAll('body *')) {
        const b = el.getBoundingClientRect();
        if (b.right > W + 2 && b.width > 2 && getComputedStyle(el).position !== 'fixed' && !clipped(el)) wide.set(String(el.getAttribute('class') || el.tagName).slice(0, 30), Math.round(b.right));
      }
    }
    if (widest > W + 1 || wide.size) bad[route] = { вікно: widest, хто: [...wide].slice(0, 5).map(([k, v]) => `${k} → ${v}`) };
  }
  return { екран: W, перевірено: routes.length, погано: Object.keys(bad).length ? bad : 'ok' };
})();
