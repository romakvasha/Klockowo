// Записаний голос (ElevenLabs, tools/voice/generate.mjs): по одному mp3 на речення в public/audio/<мова>/, а перелік — voice/manifests/<мова>.json:
//   { "voice": "…", "model": "…", "complete": false, "clips": { "<ключ речення>": "<файл без .mp3>" } }
// Поруч — voice/manifests/<мова>.cuts.json: частини, вирізані з цих записів (tools/voice/cuts.mjs): { "…dodać pięć…": ["<файл>", від, до] }.
// Чим сказати висловлювання (і речення без власного запису) — voice/voicing.ts. Ключ — речення без регістру й без крапки чи знака оклику
// в кінці: «Siedem.» і «siedem» — один файл.

/** Речення висловлювання: «Brawo! Pięć jabłek.» → [«Brawo!», «Pięć jabłek.»]. */
export function splitSentences(text: string): string[] {
  // Без регулярного виразу з lookbehind (?<=…): Safari до 16.4 (старі iPad/iPhone) його не знає — модуль не завантажився б.
  const out: string[] = [];
  let words: string[] = [];
  for (const w of text.split(/\s+/u)) {
    if (!w) continue;
    words.push(w);
    if (/[.!?…]$/u.test(w)) {
      out.push(words.join(' '));
      words = [];
    }
  }
  if (words.length > 0) out.push(words.join(' '));
  return out;
}

/** Ключ запису речення: малі літери, один пробіл, без «.», «!», «…» у кінці (знак питання лишається — інша інтонація). */
export function clipKey(sentence: string): string {
  return sentence
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!…]+$/u, '')
    .trim();
}

/** Вирізка з цілого запису: файл і межі, с, від першого звуку запису (тиша на початку mp3 у різних браузерах різна). */
export type Cut = readonly [file: string, from: number, to: number];
/** Чим сказати ключ: запис цілком (файл без .mp3) або вирізка з іншого запису. */
export type Clip = string | Cut;
export type Clips = Readonly<Record<string, Clip>>;

export const clipFile = (clip: Clip): string => (typeof clip === 'string' ? clip : clip[0]);

export interface ClipManifest {
  voice?: string;
  model?: string;
  /** Записами можна сказати все, що є в грі цією мовою. */
  complete?: boolean;
  /** Скільки важать усі записи, байтів. */
  bytes?: number;
  /** Найчутніші записи (файли) — гра докачує їх для офлайну першими (voicePack.ts). */
  core?: readonly string[];
  /** Записи й вирізки разом: у вирізок ключ із «…», тож вони не плутаються. */
  clips: Clips;
}

function isManifest(data: unknown): data is ClipManifest {
  if (typeof data !== 'object' || data === null) return false;
  const clips = (data as { clips?: unknown }).clips;
  return typeof clips === 'object' && clips !== null && Object.values(clips).every((v) => typeof v === 'string');
}

export function isCuts(data: unknown): data is Record<string, Cut> {
  if (typeof data !== 'object' || data === null) return false;
  return Object.values(data).every((v) => Array.isArray(v) && v.length === 3 && typeof v[0] === 'string' && typeof v[1] === 'number' && typeof v[2] === 'number');
}

/** Маніфести — частина збірки: файл із хешем у назві, у кеші service worker разом із кодом (V10h). */
const MANIFESTS = import.meta.glob<string>('./voice/manifests/*.json', { query: '?url', import: 'default', eager: true });

async function loadJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Без вирізок гра каже те саме окремими записами, тож збій цього файла голосу не зупиняє. */
async function loadCuts(lang: string): Promise<Readonly<Record<string, Cut>>> {
  const url = MANIFESTS[`./voice/manifests/${lang}.cuts.json`];
  const data = url ? await loadJson(url).catch(() => null) : null;
  return isCuts(data) ? data : {};
}

/** null — записів цієї мови немає. Збій мережі, 5xx, обірваний файл — виняток: це тимчасово, manifestLoader.ts спробує ще. */
export async function loadClipManifest(lang: string): Promise<ClipManifest | null> {
  const url = MANIFESTS[`./voice/manifests/${lang}.json`];
  if (!url) return null;
  const [data, cuts] = await Promise.all([loadJson(url), loadCuts(lang)]);
  if (!isManifest(data)) throw new Error(`manifests/${lang}.json: зіпсований файл`);
  return { ...data, clips: { ...cuts, ...data.clips } };
}

export function clipUrl(baseUrl: string, lang: string, file: string): string {
  return `${baseUrl}audio/${lang}/${file}.mp3`;
}
