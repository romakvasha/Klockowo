import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** Іконка на екрані телефона: назва й літера на кубику — мовою гри в ту мить, коли її додають (app/pageName.ts підставляє потрібний маніфест).
 *  Різний start_url робить їх для телефона двома різними застосунками, тож уже додана іконка не проситиме «оновити назву». */
const manifest = (lang: 'pl' | 'uk'): Partial<ManifestOptions> => {
  const uk = lang === 'uk';
  const icons = uk ? 'icons/uk' : 'icons';
  return {
    name: uk ? 'Лапіко' : 'Lapiko',
    short_name: uk ? 'Лапіко' : 'Lapiko',
    description: uk ? 'Лічимо до ста разом із песиком Кубиком.' : 'Zabawa w liczenie do stu z blokowym pieskiem Kubikiem.',
    lang,
    start_url: uk ? './?app=uk' : './',
    scope: './',
    display: 'standalone',
    orientation: 'any',
    background_color: '#FFF7E8',
    theme_color: '#FFF7E8',
    icons: [
      { src: `${icons}/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${icons}/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${icons}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
};

/** Польський маніфест кладе у збірку VitePWA, український — ми. */
const ukrainianManifest: Plugin = {
  name: 'ukrainian-manifest',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'manifest.uk.webmanifest', source: JSON.stringify(manifest('uk')) });
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ukrainianManifest,
    // Офлайн і встановлення на телефон (M24): service worker кешує всю збірку (код, шрифти, картинки), записаний голос — поступово (V5), маніфест додає іконку гри на екран. У тестах плагін не потрібен.
    mode !== 'test' &&
      VitePWA({
        registerType: 'prompt', // нову версію вмикаємо самі — лише на Ładowanie і Start (app/registerOffline.ts)
        injectRegister: false, // реєструємо самі в main.tsx — лише в production
        includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
        manifest: manifest('pl'),
        workbox: {
          // webp — картинки v2, які імпортує код (персонажі, тваринки, острови, скрині, споруди). Фони світів і доріжок (bg-*, path-*, ≈ 3 МБ) —
          // не в першому завантаженні: кешуються, коли з'являються, а світ, у який дитина заходить, підвантажується наперед (map/art.ts prefetchWorldArt)
          // (старі .woff не потрібні: де є service worker, там є й woff2)
          globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json}', 'manifest.uk.webmanifest'],
          // Записаний голос (тисячі mp3, десятки МБ) — не в першому завантаженні: файли кешуються, коли звучать, а найчутніші
          // тихо докачуються після старту (speech/clipCache.ts). Маніфест записів — частина збірки (assets/pl-*.json, V10h), тож завжди відповідає коду.
          globIgnores: ['audio/**', 'assets/bg-*.webp', 'assets/path-*.webp'],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/assets\/(bg|path)-[^/]+\.webp$/.test(url.pathname),
              handler: 'CacheFirst',
              options: { cacheName: 'klockowo-world', cacheableResponse: { statuses: [200] } },
            },
            {
              urlPattern: ({ url }) => /\/audio\/.+\.(mp3|m4a)$/.test(url.pathname), // m4a — українська пісенька перерви
              handler: 'CacheFirst',
              // <audio> просить шматки (Range): з кешу їх вирізає rangeRequests; у кеш ідуть лише повні відповіді (200)
              options: { cacheName: 'klockowo-voice', rangeRequests: true, cacheableResponse: { statuses: [200] } },
            },
          ],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          clientsClaim: true, // уже перший візит — під service worker: голос кешується одразу
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
        devOptions: { enabled: false },
      }),
  ],
  // HashRouter + відносні шляхи: сайт працює з будь-якої теки чи піддомену (GitHub Pages тощо)
  base: './',
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // tokens.css, brick.css і global.css читають тести узгодженості (кольори світів, пресети цеглинок, щипок); решту CSS Vitest замінює порожнім рядком
    css: { include: [/styles[\\/](tokens|brick|global)\.css/] },
  },
}));
