import { afterEach, describe, expect, it } from 'vitest';
import { normalizeSettings } from '../store/normalize';
import { defaultSettings } from '../store/defaults';
import { availableLanguages, getLanguage, pickerLanguages, setLanguage } from './language';
import { LANGS, PICKER_LANGS, isLang } from './langCode';
import { BUTTONS, PL_LINES, PRAISE, gateQuestion, setLineTables, setLineTemplates, thereIs, type LineTemplates } from './lines';
import { OBJECTS, PL_NOUNS, setNounTables } from './nouns';
import { numberWords, setNumberWords } from './numberWords';
import { STORY_INTRO, setStoryTemplates, storyJoin } from './stories';
import { RECORDED_ONLY } from './voicePolicy';

afterEach(() => {
  setLineTables(PL_LINES);
  setLineTemplates(null);
  setNounTables(PL_NOUNS);
  setNumberWords(null);
  setStoryTemplates(null);
  setLanguage('pl');
});

describe('мова гри: польська за замовчуванням', () => {
  it('без вибору — польська, і рядки ті самі', () => {
    expect(getLanguage()).toBe('pl');
    expect(BUTTONS.play).toBe('Graj!');
    expect(PRAISE[0]).toBe('Brawo!');
    expect(numberWords(21)).toBe('dwadzieścia jeden');
    expect(thereIs(3, OBJECTS.biedronka)).toBe('Są trzy biedronki!');
  });

  it('мова, якої ще немає в пакетах, лишає польську', () => {
    const missing = LANGS.filter((l) => !availableLanguages().includes(l));
    for (const lang of missing) {
      setLanguage(lang);
      expect(getLanguage()).toBe('pl');
      expect(BUTTONS.play).toBe('Graj!');
    }
    expect(availableLanguages()[0]).toBe('pl');
  });

  it('перемикач: PL і UA; англійська під капотом — видно лише тоді, коли вона вже обрана', () => {
    expect(availableLanguages()).toContain('en');
    expect(pickerLanguages('pl')).toEqual(['pl', 'uk']);
    expect(pickerLanguages('uk')).toEqual(['pl', 'uk']);
    expect(pickerLanguages('en')).toEqual(['pl', 'en', 'uk']);
  });

  it('у перемикачі — лише мови, які збірка перевіряє на повноту записів: іншого голосу в гри немає', () => {
    expect(PICKER_LANGS.filter((lang) => !RECORDED_ONLY.has(lang))).toEqual([]);
  });

  it('isLang: лише pl, uk, en', () => {
    expect(['pl', 'uk', 'en'].every(isLang)).toBe(true);
    expect(['', 'ua', 'PL', null, 1].some(isLang)).toBe(false);
  });
});

describe('живі прив\'язки: інша мова підміняє таблиці й шаблони, польська повертається без змін', () => {
  it('таблиці рядків', () => {
    setLineTables({ ...PL_LINES, BUTTONS: { ...PL_LINES.BUTTONS, play: 'Play!' } });
    expect(BUTTONS.play).toBe('Play!');
    setLineTables(PL_LINES);
    expect(BUTTONS.play).toBe('Graj!');
  });

  it('шаблони, числа, іменники, історії', () => {
    setLineTemplates({ thereIs: (n: number) => `There are ${numberWords(n)}!` } as unknown as LineTemplates);
    setNumberWords((n) => (n === 3 ? 'three' : String(n)));
    expect(thereIs(3, OBJECTS.biedronka)).toBe('There are three!');
    expect(gateQuestion(3, 4)).toBe('Wpisz wynik: trzy razy cztery'); // мова панелі для дорослих окрема від мови гри
    setNounTables({ ...PL_NOUNS, OBJECTS: { ...PL_NOUNS.OBJECTS, biedronka: { g: 'f', one: 'ladybird', acc1: 'one ladybird', few: 'ladybirds', many: 'ladybirds' } } });
    expect(OBJECTS.biedronka.one).toBe('ladybird');
    setStoryTemplates({ intro: 'Listen.', storyJoin: () => ({ setup: 's', arrival: 'a', question: 'q', full: 'full' }), storyCombine: () => 'c' });
    expect(STORY_INTRO).toBe('Listen.');
    expect(storyJoin('rybka', 2, 3).full).toBe('full');

    setLineTemplates(null);
    setNumberWords(null);
    setNounTables(PL_NOUNS);
    setStoryTemplates(null);
    expect(thereIs(3, OBJECTS.biedronka)).toBe('Są trzy biedronki!');
    expect(STORY_INTRO).toBe('Posłuchaj historyjki.');
    expect(storyJoin('rybka', 2, 3).full).toBe('Posłuchaj historyjki. W stawie pływają dwie rybki. Przypływają jeszcze trzy. Ile rybek jest teraz w stawie?');
  });
});

describe('налаштування мови', () => {
  it('за замовчуванням — польська; старі дані без поля — польська', () => {
    expect(defaultSettings().language).toBe('pl');
    expect(normalizeSettings({ sessionMinutes: 15 }).language).toBe('pl');
    expect(normalizeSettings({ language: 'xx' }).language).toBe('pl');
  });

  it('pl, uk, en зберігаються; мова панелі — теж три', () => {
    for (const lang of ['pl', 'uk', 'en'] as const) {
      expect(normalizeSettings({ language: lang }).language).toBe(lang);
      expect(normalizeSettings({ panelLanguage: lang }).panelLanguage).toBe(lang);
    }
    expect(normalizeSettings({ panelLanguage: 'de' }).panelLanguage).toBe('pl');
  });
});
