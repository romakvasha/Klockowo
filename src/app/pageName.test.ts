import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import { PL_LINES } from '../speech/lines';
import { LATIN_FILES, UK_FILES, fromUkrainianIcon, pageFiles } from './pageName';

const UK_ICON = '?app=uk';

describe('назва гри на вкладці й на екрані телефона', () => {
  it('у вкладці все за мовою гри: українською — кубик «Л», решта — «L»', () => {
    expect(pageFiles('pl', false, '')).toEqual(LATIN_FILES);
    expect(pageFiles('en', false, '')).toEqual(LATIN_FILES);
    expect(pageFiles('uk', false, '')).toEqual(UK_FILES);
    expect(pageFiles('pl', false, UK_ICON)).toEqual(LATIN_FILES);
  });

  it('гра, відкрита з іконки, лишається тим самим застосунком, якою б мовою в неї не грали', () => {
    expect(pageFiles('uk', true, '').manifest).toBe(LATIN_FILES.manifest);
    expect(pageFiles('pl', true, '').manifest).toBe(LATIN_FILES.manifest);
    expect(pageFiles('uk', true, UK_ICON).manifest).toBe(UK_FILES.manifest);
    expect(pageFiles('pl', true, UK_ICON).manifest).toBe(UK_FILES.manifest);
    expect(pageFiles('uk', true, '').icon).toBe(UK_FILES.icon);
  });

  it('позначка іконки «Лапіко» в адресі', () => {
    expect(fromUkrainianIcon('?app=uk')).toBe(true);
    expect(fromUkrainianIcon('?x=1&app=uk')).toBe(true);
    expect(['', '?', '?app=', '?app=pl', '?uk'].some(fromUkrainianIcon)).toBe(false);
  });

  it('index.html починає з польської — тими самими назвою й файлами', () => {
    expect(html).toContain('<html lang="pl">');
    expect(html).toContain(`<title>${PL_LINES.SITE_NAME}</title>`);
    expect(html).toContain(`name="apple-mobile-web-app-title" content="${PL_LINES.SITE_NAME}"`);
    expect(html).toContain(`rel="icon" type="image/svg+xml" href="${LATIN_FILES.icon}"`);
    expect(html).toContain(`rel="apple-touch-icon" href="${LATIN_FILES.touchIcon}"`);
  });

  it('усі іконки лежать у public/', () => {
    const files = Object.keys(import.meta.glob('../../public/**/*.{svg,png}')).map((path) => path.replace('../../public/', './'));
    for (const { icon, touchIcon } of [LATIN_FILES, UK_FILES]) expect(files).toEqual(expect.arrayContaining([icon, touchIcon]));
  });
});
