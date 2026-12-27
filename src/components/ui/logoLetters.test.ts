import { afterEach, describe, expect, it } from 'vitest';
import type { Lang } from '../../speech/langCode';
import { setLanguage } from '../../speech/language';
import { SITE_NAME } from '../../speech/lines';
import { logoLetters } from './logoLetters';

const logoIn = (lang: Lang) => {
  setLanguage(lang);
  return logoLetters(SITE_NAME);
};
const word = (lang: Lang) => logoIn(lang).map((l) => l.letter).join('');

afterEach(() => setLanguage('pl'));

describe('логотип', () => {
  it('назва на кубиках — мовою гри, без літер чужої абетки (А, І, К, О на вигляд однакові)', () => {
    expect(word('pl')).toBe('LAPIKO');
    expect(word('en')).toBe('LAPIKO');
    expect(word('uk')).toBe('ЛАПІКО');
    expect(word('pl')).toMatch(/^[A-Z]+$/);
    expect(word('uk')).toMatch(/^[А-ЯІЇЄҐ]+$/);
  });

  it('кожна літера має свій контур', () => {
    for (const lang of ['pl', 'uk', 'en'] as const) {
      const shapes = logoIn(lang).map((l) => l.d);
      expect(shapes.every((d) => /^M.+Z$/.test(d)), lang).toBe(true);
      expect(new Set(shapes).size, lang).toBe(6);
    }
  });

  it('кольори кубиків — ті, що вибрав власник, у кожній мові', () => {
    for (const lang of ['pl', 'uk', 'en'] as const) {
      expect(logoIn(lang).map((l) => l.color), lang).toEqual(['red', 'yellow', 'green', 'blue', 'purple', 'orange']);
    }
  });
});
