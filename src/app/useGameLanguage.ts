// Мова гри для перемикачів — на Start (LanguagePicker) і в Strefa rodzica → Ustawienia: що обрано, з чого вибирати, як перемкнути.
import { useEffect } from 'react';
import { pickerLanguages, useLanguage } from '../speech/language';
import { LANG_NATIVE_NAMES, type Lang } from '../speech/langCode';
import { tts } from '../speech/tts';
import { useAppStore } from '../store';

/** Мова, обрана щойно: після перемикання екран перемонтовується, і вже новий голос вимовляє її назву. */
let greet: Lang | null = null;

export interface GameLanguage {
  current: Lang;
  /** Мови із записаним голосом (PICKER_LANGS: «PL», «UA») і поточна; одна — перемикач не потрібен. */
  langs: Lang[];
  /** `panelToo` — разом із мовою панелі батьків. Обрану вже мову голос просто називає. */
  choose(lang: Lang, panelToo?: boolean): void;
}

export function useGameLanguage(): GameLanguage {
  const current = useLanguage();
  const update = useAppStore((s) => s.updateSettings);

  useEffect(() => {
    if (greet !== current) return;
    greet = null;
    void tts.speak(LANG_NATIVE_NAMES[current], { interrupt: true });
  }, [current]);

  return {
    current,
    langs: pickerLanguages(current),
    choose(lang, panelToo = false) {
      if (lang === current) {
        void tts.speak(LANG_NATIVE_NAMES[lang], { interrupt: true });
        return;
      }
      greet = lang;
      update(panelToo ? { language: lang, panelLanguage: lang } : { language: lang });
    },
  };
}
