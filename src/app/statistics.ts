// Статистика без імен (рішення власника 2027-01-02): скільки людей відкрили гру, скільки часу грали, які рівні почали й пройшли. Рахує Umami Cloud.
// Чужого коду в грі немає: події надсилаємо самі (https://umami.is/docs/api/sending-stats) і лише ті поля, що в `body`. Імен, відповідей, помилок і розміру екрана там немає,
// на пристрої нічого не зберігається. Час візиту Umami рахує від першої до останньої події, тому згортання гри — теж подія.
// Вимикач — Strefa rodzica → Ustawienia; «не відстежувати» в браузері теж поважаємо. Без інтернету події просто губляться: гра їх не чекає і про це не знає.
import { parseLevelId } from '../curriculum/worlds';
import { getLanguage } from '../speech/language';
import { appStore } from '../store';

const ENDPOINT = 'https://gateway.umami.is/api/send';
const WEBSITE = 'f53f3958-cced-481e-ba84-49719614b5d5';
/** Рахуємо лише справжню гру, а не розробку й пробні збірки. */
const HOSTS: readonly string[] = ['lapiko.vercel.app', 'klockowo.vercel.app'];

/** Після такої паузи Umami починає новий візит, а йому потрібне відкриття. Гра з іконки може днями не перезавантажуватись. */
export const AWAY_MS = 30 * 60_000;
/** Згортання одразу після іншої події до часу нічого не додасть. */
export const SOON_MS = 10_000;

/** Сторінка у звіті Umami. Підписи українською: їх читає власник. */
export interface StatPage {
  url: string;
  title: string;
}

export const OPENED: StatPage = { url: '/', title: 'Відкрили гру' };
export const LEVEL_DONE = 'Рівень пройдено';
export const LEFT = 'Згорнули або закрили гру';

/** «w1-3» → «Острів 1, рівень 3»; «w2-s1» → «Острів 2, додатковий рівень 1». */
export function levelPage(id: string): StatPage | null {
  const level = parseLevelId(id);
  if (!level) return null;
  const island = level.world.slice(1);
  const star = level.kind === 'star';
  return {
    url: `/острів-${island}/${star ? 'додатковий' : 'рівень'}-${level.index}`,
    title: `Острів ${island}, ${star ? 'додатковий рівень' : 'рівень'} ${level.index}`,
  };
}

/** Звідки прийшли — лише сайт, без адреси сторінки. Не веб-адреса (перехід із застосунку) чи сама гра — нічого. */
export function cameFrom(referrer: string, host: string): string | undefined {
  try {
    const { protocol, origin, hostname } = new URL(referrer);
    return /^https?:$/.test(protocol) && hostname !== host ? origin : undefined;
  } catch {
    return undefined;
  }
}

export interface StatEvent extends StatPage {
  name?: string;
  data?: Record<string, string>;
  referrer?: string;
}

export interface StatisticsEnv {
  allowed(): boolean;
  now(): number;
  /** Надіслати подію; `visit` — мітка візиту з попередньої відповіді Umami (живе лише в пам'яті сторінки). Повертає нову мітку. */
  send(event: StatEvent, visit: string | undefined): Promise<string | undefined>;
}

export function createStatistics(env: StatisticsEnv) {
  let page = OPENED;
  let visit: string | undefined;
  let last = -Infinity;
  let hiddenAt: number | null = null;

  const emit = (event: StatEvent): void => {
    if (!env.allowed()) return;
    last = env.now();
    env.send(event, visit).then((next) => { visit = next ?? visit; }, () => undefined);
  };
  const open = (next: StatPage, referrer?: string): void => {
    page = next;
    emit(referrer ? { ...next, referrer } : next);
  };

  return {
    opened: (referrer?: string) => open(OPENED, referrer),
    levelStarted(id: string) {
      const level = levelPage(id);
      if (level) open(level);
    },
    levelDone(id: string) {
      const level = levelPage(id);
      if (level) emit({ ...level, name: LEVEL_DONE, data: { рівень: level.title } });
    },
    hidden() {
      hiddenAt = env.now();
      if (hiddenAt - last >= SOON_MS) emit({ ...page, name: LEFT });
    },
    shown() {
      const away = hiddenAt === null ? 0 : env.now() - hiddenAt;
      hiddenAt = null;
      if (away >= AWAY_MS) open(OPENED);
    },
  };
}

/** Тіло запиту — усе, що дізнається Umami від гри (країну, пристрій і браузер він бачить із самого запиту). */
export const body = (event: StatEvent, hostname: string, language: string) => ({ type: 'event', payload: { website: WEBSITE, hostname, language, ...event } });

async function post(event: StatEvent, visit: string | undefined): Promise<string | undefined> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    keepalive: true, // подія доходить, навіть коли гру саме закривають
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', ...(visit ? { 'x-umami-cache': visit } : {}) },
    body: JSON.stringify(body(event, location.hostname, getLanguage())),
  });
  const answer: unknown = await response.json();
  const cache = (answer as { cache?: unknown } | null)?.cache;
  return typeof cache === 'string' ? cache : undefined;
}

const askedNotToTrack = (): boolean =>
  navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export const statistics = createStatistics({
  allowed: () => import.meta.env.PROD && HOSTS.includes(location.hostname) && appStore.getState().settings.statistics && !askedNotToTrack(),
  now: () => Date.now(),
  send: post,
});

/** Один раз при старті гри. */
export function installStatistics(): void {
  statistics.opened(cameFrom(document.referrer, location.hostname));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') statistics.hidden();
    else statistics.shown();
  });
}
