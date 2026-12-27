// Пісенька на «Czas na przerwę!» (слова, час рядків і файли — docs/SONG.md): «Kubik liczy do dziesięciu» або «Кубик лічить до десяти» (≈ 2:30).
// Чиста логіка: який запис звучить мовою гри, яка сцена (село → цифри → мама-качка → космос → свято) і які цифри на екрані на секунді t.
// Слів на екрані немає: діти 4–5 років ще не читають.
import type { Lang } from '../speech/langCode';

export type SongScene = 'village' | 'numbers' | 'duck' | 'space' | 'party';

/** Сцени за порядком появи — для смужки значків. */
export const SONG_SCENES: readonly SongScene[] = ['village', 'numbers', 'duck', 'space', 'party'];

export interface SongFile {
  /** public/audio/song; офлайн — кеш голосу `klockowo-voice` (vite.config.ts), докачується разом із записами мови (speech/voicePack.ts).
   *  Браузери тримають файл рік (vercel.json), тож новий запис — лише під новою назвою. */
  file: string;
  /** Вага файла — для «скільки ще завантажити» у Strefa rodzica; звіряє `npm run voice:verify`. */
  bytes: number;
}

const POLISH: SongFile = { file: 'audio/song/kubik-liczy-do-dziesieciu.mp3', bytes: 3_618_073 };
const UKRAINIAN: SongFile = { file: 'audio/song/kubik-lichyt-do-desiaty-2.m4a', bytes: 3_633_547 };

/** Пісенька мовою гри. Англійською її не записано — звучить польська. */
export const songFor = (lang: Lang): SongFile => (lang === 'uk' ? UKRAINIAN : POLISH);

export interface SongPart {
  scene: SongScene;
  /** Секунда, з якої сцена на екрані. */
  start: number;
  /** Приспів: секунда, з якої замість 1…5 стоять 6…10 — «raz, dwa, trzy, cztery, pięć» уже проспівано, а «Sześć i siedem…» ще ні
   *  (власник: 6…10 мають стояти заздалегідь). */
  six?: number;
}

/** Розділи — спільні для обох записів: українську пісеньку записано на той самий програш, рядки обох мов розходяться щонайбільше на 0,6 с. */
export const SONG_PARTS: readonly SongPart[] = [
  { scene: 'village', start: 0 },
  { scene: 'numbers', start: 38, six: 46 },
  { scene: 'duck', start: 60 },
  { scene: 'numbers', start: 81, six: 88.75 },
  { scene: 'space', start: 102.5 },
  { scene: 'numbers', start: 122.9, six: 131 },
  { scene: 'party', start: 138.5 },
];

/** Розділ, що звучить на секунді t. */
export const songPart = (t: number): SongPart => SONG_PARTS.findLast((p) => t >= p.start) ?? SONG_PARTS[0]!;

/** Яка п'ятірка цифр у приспіві на секунді t: 0 — 1…5, 1 — 6…10. */
export const chorusFive = (t: number): 0 | 1 => (t >= (songPart(t).six ?? Infinity) ? 1 : 0);

/** Частка пісні, що минула (0–1), для смужки. */
export const songProgress = (t: number, duration: number): number => (duration > 0 ? Math.min(1, Math.max(0, t / duration)) : 0);

/** Танець: поза Kubika на такті k (кожні DANCE_BEAT_MS) — стрибок, оплески, радість, тупання по колу. */
export const DANCE_BEAT_MS = 900;
export const DANCE_POSES = ['break-jump', 'break-clap', 'happy', 'break-stomp'] as const;
export const dancePose = (beat: number): (typeof DANCE_POSES)[number] => DANCE_POSES[((beat % DANCE_POSES.length) + DANCE_POSES.length) % DANCE_POSES.length] ?? 'happy';
