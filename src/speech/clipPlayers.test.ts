import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchClip } from './clipCache';
import { ClipError, createClipPlayer, isAppleTouch, type ClipPlayer, type SoundPiece } from './clipPlayer';
import { CLIP_SILENCE_MS, clipWatchdogMs, elementPlayer, type AudioElementLike } from './elementPlayer';
import { FakeClip } from './ttsFakes';
import { soundBounds, webAudioPlayer } from './webAudioPlayer';

const flush = () => vi.advanceTimersByTimeAsync(0);
const NORMAL = { volume: 0.8, rate: 1 };
const reasonOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e instanceof ClipError ? e.reason : String(e)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(vi.getRealSystemTime() + 3_600_000 * Math.ceil(Math.random() * 1000)); // «повільна мережа» попереднього тесту вже минула
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createClipPlayer: два програвачі', () => {
  const fake = (name: string, log: string[]) => {
    const clips: FakeClip[] = [];
    const player: ClipPlayer = {
      play: (url, o) => {
        log.push(name);
        const c = new FakeClip(url, o.volume, o.rate);
        clips.push(c);
        return c;
      },
      preload: () => log.push(`${name}-preload`),
      unlock: () => log.push(`${name}-unlock`),
    };
    return { player, clips };
  };
  const both = (apple = false) => {
    const log: string[] = [];
    const web = fake('web', log);
    const element = fake('audio', log);
    const joins: { pieces: readonly SoundPiece[]; ready: (url: string) => void; fail: (e: Error) => void }[] = [];
    const join = (pieces: readonly SoundPiece[]) => new Promise<string>((ready, fail) => void joins.push({ pieces, ready, fail }));
    return { log, web, element, joins, player: createClipPlayer(web.player, element.player, () => apple, join) };
  };
  const PIECES: SoundPiece[] = [{ url: 'a.mp3', cut: [0, 0.5], gapMs: 110 }, { url: 'b.mp3', gapMs: 0 }];

  it('Web Audio перший; не зіграв — той самий запис грає <audio>', async () => {
    const t = both();
    const p = t.player.play('a.mp3', NORMAL);
    t.web.clips[0]?.fail('clip-rejected');
    await flush();
    t.element.clips[0]?.end(CLIP_SILENCE_MS);
    await expect(p.done).resolves.toBe(CLIP_SILENCE_MS);
    expect(t.log).toEqual(['web', 'audio']);
  });

  it('iPhone і незвичний темп — спершу <audio>', () => {
    const apple = both(true);
    void apple.player.play('a.mp3', NORMAL);
    expect(apple.log).toEqual(['audio']);
    const slow = both();
    void slow.player.play('a.mp3', { volume: 1, rate: 0.8 });
    expect(slow.log).toEqual(['audio']);
  });

  it('файл не завантажився вчасно — другий програвач не чекає ще стільки ж; обидва не змогли — виняток', async () => {
    const t = both();
    const p = reasonOf(t.player.play('a.mp3', NORMAL).done);
    t.web.clips[0]?.fail('clip-timeout');
    await expect(p).resolves.toBe('clip-timeout');
    expect(t.log).toEqual(['web']);
    const q = reasonOf(t.player.play('b.mp3', NORMAL).done);
    t.web.clips[1]?.fail('clip-error');
    await flush();
    t.element.clips[0]?.fail('clip-rejected');
    await expect(q).resolves.toBe('clip-rejected');
  });

  it('зупинили — другий програвач уже не починає', async () => {
    const t = both();
    const p = t.player.play('a.mp3', NORMAL);
    p.stop();
    await p.done;
    expect(t.web.clips[0]?.paused).toBe(true);
    expect(t.log).toEqual(['web']);
  });

  it('речення зі шматків: спершу складає, далі грає як звичайний запис — і другим програвачем, якщо перший не зміг', async () => {
    const t = both();
    const p = t.player.play(PIECES, NORMAL);
    expect(p.leftMs()).toBe(Infinity);
    expect(t.log).toEqual([]);
    expect(t.joins[0]?.pieces).toBe(PIECES);
    t.joins[0]?.ready('blob:1');
    await flush();
    expect(t.web.clips[0]?.url).toBe('blob:1');
    t.web.clips[0]?.fail('clip-rejected');
    await flush();
    expect(t.element.clips[0]?.url).toBe('blob:1');
    t.element.clips[0]?.end();
    await p.done;
  });

  it('речення зі шматків: не склалося — виняток; зупинили, поки складалося, — мовчить; наперед — складає й віддає програвачу', async () => {
    const t = both();
    const failed = reasonOf(t.player.play(PIECES, NORMAL).done);
    t.joins[0]?.fail(new ClipError('clip-timeout', 'мережа'));
    await expect(failed).resolves.toBe('clip-timeout');
    const p = t.player.play(PIECES, NORMAL);
    p.stop();
    t.joins[1]?.ready('blob:2');
    await p.done;
    expect(t.log).toEqual([]);
    t.player.preload(PIECES);
    t.player.preload('c.mp3');
    t.joins[2]?.ready('blob:3');
    await flush();
    expect(t.log).toEqual(['web-preload', 'web-preload']);
  });

  it('isAppleTouch: iPhone, iPad, iPad «як Mac»; Mac, Android, Windows — ні', () => {
    const nav = (userAgent: string, maxTouchPoints = 0) => isAppleTouch({ userAgent, maxTouchPoints });
    expect(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(false);
    expect(nav('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false);
  });
});

describe('elementPlayer (<audio>)', () => {
  const setup = (play: () => Promise<void> = () => Promise.resolve()) => {
    const el = { src: '', volume: 1, muted: false, playbackRate: 1, duration: NaN, currentTime: 0, paused: true, onended: null, onerror: null, onplaying: null } as unknown as AudioElementLike & { paused: boolean; duration: number };
    let plays = 0;
    el.play = () => {
      plays++;
      el.paused = false;
      return play();
    };
    el.pause = () => {
      el.paused = true;
    };
    return { el, player: elementPlayer(() => el, () => 'silence'), plays: () => plays };
  };
  const fire = (handler: unknown) => (handler as (() => void) | null)?.();

  it('грає з гучністю й темпом; дограв — каже, скільки тиші вже прозвучало', async () => {
    const { el, player } = setup();
    const p = player.play('a.mp3', { volume: 0.5, rate: 0.8 });
    expect(el).toMatchObject({ src: 'a.mp3', volume: 0.5, playbackRate: 0.8 });
    await flush();
    el.duration = 2;
    el.currentTime = 1.2;
    expect(p.leftMs()).toBeCloseTo(1000);
    fire(el.onended);
    await expect(p.done).resolves.toBe(CLIP_SILENCE_MS);
  });

  it('«Mowa 0%» — без звуку й на iPhone, де volume не діє; беззвучне відтворення ще не дозвіл грати без дотику', () => {
    const { el, player, plays } = setup();
    player.play('a.mp3', { volume: 0, rate: 1 }).stop();
    expect(el.muted).toBe(true);
    fire(el.onplaying);
    player.unlock();
    expect(el).toMatchObject({ src: 'silence', muted: false });
    expect(plays()).toBe(2);
    fire(el.onplaying);
    player.play('b.mp3', NORMAL).stop();
    expect(el.muted).toBe(false);
    player.unlock(); // тепер дозволено: зайвої тиші немає
    expect(plays()).toBe(3);
  });

  it('без дотику (iOS) — clip-rejected; зіпсований файл — clip-error', async () => {
    const denied = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    await expect(reasonOf(setup(() => Promise.reject(denied)).player.play('a.mp3', NORMAL).done)).resolves.toBe('clip-rejected');
    const bad = setup();
    const p = reasonOf(bad.player.play('a.mp3', NORMAL).done);
    fire(bad.el.onerror);
    await expect(p).resolves.toBe('clip-error');
  });

  it('не почав грати за 6 с — clip-timeout, а наступні пів хвилини чекаємо лише 1,5 с', async () => {
    const { player } = setup(() => new Promise(() => undefined));
    const first = reasonOf(player.play('a.mp3', NORMAL).done);
    await vi.advanceTimersByTimeAsync(6000);
    await expect(first).resolves.toBe('clip-timeout');
    const second = reasonOf(player.play('b.mp3', NORMAL).done);
    await vi.advanceTimersByTimeAsync(1500);
    await expect(second).resolves.toBe('clip-timeout');
  });

  it('уже грає: сторож — за тривалістю, довге речення не обривається', async () => {
    const { el, player } = setup();
    el.duration = 14;
    const p = reasonOf(player.play('a.mp3', NORMAL).done);
    let result: string | undefined;
    void p.then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(17_000);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000); // 14 с + 4 с запасу: подія ended загубилась
    expect(result).toBe('clip-timeout');
    expect(clipWatchdogMs(2, 0.5)).toBe(8000);
    expect(clipWatchdogMs(NaN, 1)).toBe(30000);
  });

  it('елемент один: новий запис знімає попередній, його пізні події нічого не ламають', async () => {
    const { el, player } = setup();
    const a = player.play('a.mp3', NORMAL);
    const late = el.onended;
    const b = player.play('b.mp3', NORMAL);
    await expect(a.done).resolves.toBe(0);
    fire(late);
    expect(el).toMatchObject({ src: 'b.mp3', paused: false });
    b.stop();
    expect(el.paused).toBe(true);
    await expect(b.done).resolves.toBe(0);
  });

  it('unlock(): тиша на кожному дотику, доки елемент справді не зіграв; запис, що звучить, не чіпає', () => {
    const { el, player, plays } = setup();
    player.unlock();
    expect(el.src).toBe('silence');
    player.unlock(); // ще грає
    expect(plays()).toBe(1);
    el.pause();
    player.unlock(); // перша спроба не вдалася
    expect(plays()).toBe(2);
    fire(el.onplaying);
    el.pause();
    player.unlock();
    expect(plays()).toBe(2);
  });
});

describe('webAudioPlayer', () => {
  interface Source { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended: (() => void) | null }
  const setup = (state = 'running', resumed = true) => {
    const sources: Source[] = [];
    const node = () => ({ connect: vi.fn() });
    // 1 с при 1000 Гц: звук від 0,2 до 0,7 с
    const samples = Float32Array.from({ length: 1000 }, (_, i) => (i >= 200 && i < 700 ? 0.5 : 0));
    const ctx = {
      state, currentTime: 10, destination: {},
      resume: vi.fn(() => {
        if (resumed) ctx.state = 'running';
        return resumed ? Promise.resolve() : new Promise<void>(() => undefined);
      }),
      decodeAudioData: vi.fn(() => Promise.resolve({ sampleRate: 1000, getChannelData: () => samples })),
      createGain: () => ({ ...node(), gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } }),
      createBufferSource: () => {
        const s = { ...node(), buffer: null, start: vi.fn(), stop: vi.fn(), onended: null };
        sources.push(s);
        return s;
      },
    };
    const load = vi.fn((_url: string) => Promise.resolve(new ArrayBuffer(8)));
    return { ctx, sources, load, player: webAudioPlayer({ context: () => ctx as unknown as AudioContext, fetchClip: load }) };
  };

  it('грає лише звук, без тиші на краях; розкодовує раз', async () => {
    const { ctx, sources, load, player } = setup();
    player.preload('a.mp3');
    const p = player.play('a.mp3', NORMAL);
    expect(p.leftMs()).toBe(Infinity);
    await flush();
    const [at, from, seconds] = sources[0]!.start.mock.calls[0] as [number, number, number];
    expect(at).toBe(0);
    expect(from).toBeCloseTo(0.18);
    expect(from + seconds).toBeCloseTo(0.769);
    ctx.currentTime += 0.1;
    expect(p.leftMs()).toBeCloseTo((seconds - 0.1) * 1000);
    sources[0]?.onended?.();
    await expect(p.done).resolves.toBe(0);
    void player.play('a.mp3', NORMAL);
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it('контекст заснув: будимо; не прокинувся за 0,4 с — clip-rejected (заграє <audio>)', async () => {
    const ok = setup('suspended');
    void ok.player.play('a.mp3', NORMAL);
    await flush();
    expect(ok.sources).toHaveLength(1);
    const dead = setup('interrupted', false);
    const p = reasonOf(dead.player.play('a.mp3', NORMAL).done);
    await vi.advanceTimersByTimeAsync(400);
    await expect(p).resolves.toBe('clip-rejected');
    expect(dead.sources).toHaveLength(0);
    await expect(reasonOf(webAudioPlayer({ context: () => undefined, fetchClip: dead.load }).play('a.mp3', NORMAL).done)).resolves.toBe('clip-rejected');
  });

  it('контекст заснув посеред запису — clip-rejected; майже дограв — вважаємо сказаним', async () => {
    const t = setup();
    const early = reasonOf(t.player.play('a.mp3', NORMAL).done);
    await vi.advanceTimersByTimeAsync(3000);
    await expect(early).resolves.toBe('clip-rejected');
    const late = reasonOf(t.player.play('a.mp3', NORMAL).done);
    await flush();
    t.ctx.currentTime += 0.5;
    await vi.advanceTimersByTimeAsync(3000);
    await expect(late).resolves.toBe('ok');
  });

  it('stop(): м’яко замовкає; зупинили до початку — не починає; збій завантаження не запам’ятовується', async () => {
    const { sources, load, player } = setup();
    const p = player.play('a.mp3', NORMAL);
    await flush();
    p.stop();
    await expect(p.done).resolves.toBe(0);
    expect(sources[0]?.stop).toHaveBeenCalled();
    const q = player.play('b.mp3', NORMAL);
    q.stop();
    await flush();
    expect(sources).toHaveLength(1);
    load.mockRejectedValueOnce(new ClipError('clip-error', 'HTTP 503'));
    await expect(reasonOf(player.play('c.mp3', NORMAL).done)).resolves.toBe('clip-error');
    void player.play('c.mp3', NORMAL);
    await flush();
    expect(sources).toHaveLength(2);
  });

  it('soundBounds: суцільна тиша — як є', () => {
    expect(soundBounds(new Float32Array(500), 1000)).toEqual({ from: 0, to: 0.5 });
  });
});

describe('fetchClip', () => {
  const answer = (status: number) => ({ ok: status === 200, status, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) });

  it('збій мережі чи 5xx — ще одна спроба; 404 — ні', async () => {
    const net = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(answer(200));
    vi.stubGlobal('fetch', net);
    const p = fetchClip('a.mp3');
    await vi.advanceTimersByTimeAsync(250);
    await expect(p).resolves.toBeInstanceOf(ArrayBuffer);
    const missing = vi.fn().mockResolvedValue(answer(404));
    vi.stubGlobal('fetch', missing);
    await expect(reasonOf(fetchClip('a.mp3'))).resolves.toBe('clip-error');
    expect(missing).toHaveBeenCalledTimes(1);
  });

  it('мережа «висить» — clip-timeout за 6 с', async () => {
    vi.stubGlobal('fetch', (_: string, { signal }: { signal: AbortSignal }) => new Promise((_ok, fail) => signal.addEventListener('abort', () => fail(new Error('aborted')))));
    const p = reasonOf(fetchClip('a.mp3'));
    await vi.advanceTimersByTimeAsync(6000);
    await expect(p).resolves.toBe('clip-timeout');
  });
});
