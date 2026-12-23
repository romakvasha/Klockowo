// Записаний голос (ElevenLabs, tools/voice/generate.mjs): по одному mp3 на речення в public/audio/<мова>/, а перелік — voice/manifests/<мова>.json:
//   { "voice": "…", "model": "…", "complete": false, "clips": { "<ключ речення>": "<файл без .mp3>" } }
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

export interface ClipManifest {
  voice?: string;
  model?: string;
  /** Записами можна сказати все, що є в грі цією мовою. */
  complete?: boolean;
  /** Скільки важать усі записи, байтів. */
  bytes?: number;
  /** Найчутніші записи (файли) — гра докачує їх для офлайну першими (voicePack.ts). */
  core?: readonly string[];
  clips: Readonly<Record<string, string>>;
}

function isManifest(data: unknown): data is ClipManifest {
  if (typeof data !== 'object' || data === null) return false;
  const clips = (data as { clips?: unknown }).clips;
  return typeof clips === 'object' && clips !== null && Object.values(clips).every((v) => typeof v === 'string');
}

/** Маніфести — частина збірки: файл із хешем у назві, у кеші service worker разом із кодом (V10h). */
const MANIFESTS = import.meta.glob<string>('./voice/manifests/*.json', { query: '?url', import: 'default', eager: true });

/** null — записів цієї мови немає. Збій мережі, 5xx, обірваний файл — виняток: це тимчасово, manifestLoader.ts спробує ще. */
export async function loadClipManifest(lang: string): Promise<ClipManifest | null> {
  const url = MANIFESTS[`./voice/manifests/${lang}.json`];
  if (!url) return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data: unknown = await res.json();
  if (!isManifest(data)) throw new Error(`manifests/${lang}.json: зіпсований файл`);
  return data;
}

export function clipUrl(baseUrl: string, lang: string, file: string): string {
  return `${baseUrl}audio/${lang}/${file}.mp3`;
}
