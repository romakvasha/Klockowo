import { describe, expect, it } from 'vitest';
import { LEVELS } from '../curriculum/levels';
import { AWAY_MS, LEFT, LEVEL_DONE, OPENED, SOON_MS, body, cameFrom, createStatistics, levelPage, type StatEvent } from './statistics';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  const sent: { event: StatEvent; visit: string | undefined }[] = [];
  const env = { on: true, time: 1_000_000, answer: async (): Promise<string | undefined> => 'visit-1' };
  const stats = createStatistics({
    allowed: () => env.on,
    now: () => env.time,
    send: (event, visit) => {
      sent.push({ event, visit });
      return env.answer();
    },
  });
  return { env, sent, stats, names: () => sent.map(({ event }) => event.name ?? event.title) };
}

describe('підписи для звіту', () => {
  it('рівень названо так, як його бачить власник', () => {
    expect(levelPage('w1-3')).toEqual({ url: '/острів-1/рівень-3', title: 'Острів 1, рівень 3' });
    expect(levelPage('w2-s1')).toEqual({ url: '/острів-2/додатковий-1', title: 'Острів 2, додатковий рівень 1' });
    expect(levelPage('nope')).toBeNull();
  });

  it('кожен рівень гри має свою сторінку', () => {
    expect(new Set(LEVELS.map(({ id }) => levelPage(id)?.url)).size).toBe(LEVELS.length);
  });

  it('звідки прийшли: лише сайт, без шляху й параметрів', () => {
    expect(cameFrom('https://l.facebook.com/l.php?u=secret', 'lapiko.vercel.app')).toBe('https://l.facebook.com');
    expect(cameFrom('https://lapiko.vercel.app/?app=uk', 'lapiko.vercel.app')).toBeUndefined();
    expect(cameFrom('android-app://com.facebook.katana/', 'lapiko.vercel.app')).toBeUndefined();
    expect(cameFrom('', 'lapiko.vercel.app')).toBeUndefined();
  });
});

describe('що й коли надсилається', () => {
  it('відкриття, початок і кінець рівня; мітка візиту йде в наступні події', async () => {
    const { sent, stats, names } = setup();
    stats.opened('https://lapiko-gra.vercel.app');
    await settle();
    stats.levelStarted('w1-1');
    stats.levelDone('w1-1');
    expect(names()).toEqual([OPENED.title, 'Острів 1, рівень 1', LEVEL_DONE]);
    expect(sent.map(({ visit }) => visit)).toEqual([undefined, 'visit-1', 'visit-1']);
    expect(sent[0]?.event.referrer).toBe('https://lapiko-gra.vercel.app');
    expect(sent[2]?.event.data).toEqual({ рівень: 'Острів 1, рівень 1' });
  });

  it('тіло запиту: лише дозволені поля', () => {
    const keys = Object.keys(body({ ...OPENED, name: LEVEL_DONE, data: {}, referrer: 'https://a.pl' }, 'lapiko.vercel.app', 'uk').payload);
    expect(keys.sort()).toEqual(['data', 'hostname', 'language', 'name', 'referrer', 'title', 'url', 'website']);
  });

  it('вимкнено — жодного запиту', () => {
    const { env, sent, stats } = setup();
    env.on = false;
    stats.opened();
    stats.levelStarted('w1-1');
    stats.levelDone('w1-1');
    env.time += AWAY_MS;
    stats.hidden();
    env.time += AWAY_MS;
    stats.shown();
    expect(sent).toEqual([]);
  });

  it('гру згорнули посеред рівня — подія закриває час; одразу після іншої події вона зайва', () => {
    const { env, sent, stats, names } = setup();
    stats.levelStarted('w1-2');
    env.time += SOON_MS - 1;
    stats.hidden();
    stats.shown();
    expect(names()).toEqual(['Острів 1, рівень 2']);
    env.time += 60_000;
    stats.hidden();
    expect(sent[1]?.event).toMatchObject({ name: LEFT, url: '/острів-1/рівень-2' });
  });

  it('повернулися за пів години чи пізніше — новий візит; раніше — той самий', () => {
    const { env, stats, names } = setup();
    stats.opened();
    stats.hidden();
    env.time += AWAY_MS - 1;
    stats.shown();
    expect(names()).toEqual([OPENED.title]);
    stats.hidden();
    env.time += AWAY_MS;
    stats.shown();
    expect(names()).toEqual([OPENED.title, LEFT, OPENED.title]);
  });

  it('без інтернету гра нічого не помічає', async () => {
    const { env, sent, stats } = setup();
    env.answer = () => Promise.reject(new TypeError('Failed to fetch'));
    stats.opened();
    await settle();
    stats.levelStarted('w1-1');
    expect(sent[1]?.visit).toBeUndefined();
  });
});
