import { useGameLanguage } from '../../app/useGameLanguage';
import { LANG_BCP47, LANG_CODES, LANG_NATIVE_NAMES } from '../../speech/langCode';
import styles from './LanguagePicker.module.css';

/** Вибір мови гри на Start: «PL», «UA», «EN» — круглі кнопки, як шестерня батьків (дорослий елемент, 64 px); обрана — заливка й галочка
 *  (не лише колір). Дотик перемикає мову гри й мову панелі батьків; голос називає мову.
 *  Видно лише мови із записаним голосом (PICKER_LANGS: «PL», «UA»); англійська — під капотом. Якщо мова одна, перемикача не видно. */
export function LanguagePicker() {
  const { current, langs, choose } = useGameLanguage();
  if (langs.length < 2) return null;

  return (
    <div className={styles.picker} role="group" aria-label={langs.map((l) => LANG_NATIVE_NAMES[l]).join(' · ')}>
      {langs.map((lang) => (
        <button
          key={lang}
          type="button"
          className={styles.chip}
          lang={LANG_BCP47[lang]}
          aria-label={LANG_NATIVE_NAMES[lang]}
          aria-pressed={lang === current}
          onClick={() => choose(lang, true)}
        >
          <span aria-hidden="true">{LANG_CODES[lang]}</span>
          {lang === current && (
            <svg className={styles.check} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="11" />
              <path d="M6.5 12.5 L10.5 16.5 L17.5 8" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
}
