// Речення з вирізок (V10c2): відрізки записів стають в один звук — з точними паузами й м'якими краями. Готовий звук (WAV у пам'яті) грають обидва
// програвачі як звичайний запис, тож на iPhone (<audio>) і з іншим «Tempo mowy» речення таке саме, а тиші на завантаження між шматками немає.
import { ClipError, type SoundPiece } from './clipPlayer';
import { keepRecent } from './recent';
import { wavOf } from './wav';
import { LEAD_S, soundRange, TAIL_S } from './webAudioPlayer';

export interface Slice {
  data: Float32Array;
  /** Межі, с, від першого звуку запису; немає — запис цілком. */
  cut?: readonly [from: number, to: number];
  /** Пауза до наступного, мс, від звуку до звуку. */
  gapMs: number;
}

const FADE_IN_S = 0.006;
const FADE_OUT_S = 0.012;
/** Різ просто посеред звуку (число перед «dodać») — згасання довше, щоб не клацнуло. */
const FADE_CUT_S = 0.04;

/** Один звук із відрізків; усі записи — однієї частоти. */
export function joinSlices(slices: readonly Slice[], sampleRate: number): Float32Array {
  let next = LEAD_S; // коли має озватися перший звук наступного відрізка
  let length = 0;
  const placed = slices.map(({ data, cut, gapMs }) => {
    const end = data.length / sampleRate;
    const zero = cut ? soundRange(data, sampleRate).first : 0;
    const from = cut ? Math.max(0, zero + cut[0]) : 0;
    const to = cut ? Math.min(end, zero + cut[1]) : end;
    const { first, last } = soundRange(data, sampleRate, from, to);
    const start = Math.max(from, first - LEAD_S);
    const stop = Math.min(to, last + TAIL_S);
    const at = Math.max(0, next - (first - start));
    next += last - first + gapMs / 1000;
    length = Math.max(length, at + stop - start);
    return { data, start, stop, at, fadeOut: to - last < 0.01 ? FADE_CUT_S : FADE_OUT_S };
  });
  const out = new Float32Array(Math.ceil(length * sampleRate));
  for (const { data, start, stop, at, fadeOut } of placed) {
    const [source, target, n] = [start, at, stop - start].map((s) => Math.round(s * sampleRate)) as [number, number, number];
    for (let i = 0; i < n && target + i < out.length; i++) {
      const gain = Math.min(1, i / (FADE_IN_S * sampleRate), (n - 1 - i) / (fadeOut * sampleRate));
      out[target + i] = (out[target + i] ?? 0) + (data[source + i] ?? 0) * gain;
    }
  }
  return out;
}

export interface CutJoinerDeps {
  /** Спільний AudioContext гри: лише розкодовує, тож може ще й «спати». */
  context(): BaseAudioContext | undefined;
  /** Байти mp3 (з кешу service worker, якщо є); виняток — ClipError. */
  fetchClip(url: string): Promise<ArrayBuffer>;
  toUrl?(wav: Uint8Array<ArrayBuffer>): string;
  forget?(url: string): void;
}

/** ≈ 3 с моно — 0,3 МБ. */
const MAX_JOINED = 16;

/** Складає речення: шматки → адреса готового звуку. Повторне прохання (наперед, а потім заграти) удруге не складає. */
export function cutJoiner({
  context,
  fetchClip,
  toUrl = (wav) => URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })),
  forget = (url) => URL.revokeObjectURL(url),
}: CutJoinerDeps): (pieces: readonly SoundPiece[]) => Promise<string> {
  const join = keepRecent(
    MAX_JOINED,
    async (key) => {
      const pieces = JSON.parse(key) as SoundPiece[];
      const ctx = context();
      if (!ctx) throw new ClipError('clip-rejected', 'немає AudioContext');
      const files = await Promise.all(pieces.map(({ url }) => fetchClip(url)));
      try {
        const buffers = await Promise.all(files.map((data) => ctx.decodeAudioData(data)));
        const rate = ctx.sampleRate; // decodeAudioData зводить усі записи до частоти контексту
        return toUrl(wavOf(joinSlices(buffers.map((b, i) => ({ ...pieces[i]!, data: b.getChannelData(0) })), rate), rate));
      } catch (error) {
        throw new ClipError('clip-error', `не складено: ${String(error)}`);
      }
    },
    forget,
  );
  return (pieces) => join(JSON.stringify(pieces));
}
