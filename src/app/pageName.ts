// Назва гри поза самою грою — мовою гри: вкладка браузера, іконка з першою літерою і те, як гра назветься на екрані телефона, коли її туди додають.
// Польські назва й іконки вже стоять в index.html, українські підставляються тут. Додана іконка потім сама не перейменовується.
import { getLanguage, subscribeLanguage } from '../speech/language';
import type { Lang } from '../speech/langCode';
import { SITE_NAME } from '../speech/lines';

export interface PageFiles {
  icon: string;
  /** Іконка для екрана iPhone та iPad. */
  touchIcon: string;
  /** Назва й іконки застосунку для решти (vite.config.ts). */
  manifest: string;
}

/** Файли з «L» і з «Л». */
export const LATIN_FILES: PageFiles = { icon: './favicon.svg', touchIcon: './icons/apple-touch-icon.png', manifest: './manifest.webmanifest' };
export const UK_FILES: PageFiles = { icon: './favicon-uk.svg', touchIcon: './icons/uk/apple-touch-icon.png', manifest: './manifest.uk.webmanifest' };

/** Гру відкрито з іконки «Лапіко»: її маніфест починає гру з адреси «?app=uk». */
export const fromUkrainianIcon = (search: string): boolean => new URLSearchParams(search).get('app') === 'uk';

/** `installed` — гру відкрито з іконки, а не у вкладці: там маніфест лишається той, з яким її додали, щоб зміна мови не викликала в телефона
 *  запитання «оновити назву застосунку?» посеред гри. */
export function pageFiles(lang: Lang, installed: boolean, search: string): PageFiles {
  const files = lang === 'uk' ? UK_FILES : LATIN_FILES;
  if (!installed) return files;
  return { ...files, manifest: (fromUkrainianIcon(search) ? UK_FILES : LATIN_FILES).manifest };
}

function set(selector: string, attribute: string, value: string): void {
  const element = document.querySelector(selector);
  if (element && element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
}

function sync(): void {
  const files = pageFiles(getLanguage(), !matchMedia('(display-mode: browser)').matches, location.search);
  document.title = SITE_NAME;
  set('meta[name="apple-mobile-web-app-title"]', 'content', SITE_NAME);
  set('link[rel="icon"]', 'href', files.icon);
  set('link[rel="apple-touch-icon"]', 'href', files.touchIcon);
  set('link[rel="manifest"]', 'href', files.manifest);
}

/** Один раз при старті: далі назва сама йде за мовою гри. */
export function installPageName(): void {
  sync();
  subscribeLanguage(sync);
}
