// Тривалість mp3 без розкодування — за заголовками кадрів (Layer III): voice:verify перевіряє нею вирізки, браузер для цього не потрібен.
const KBPS = {
  mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const HZ = [44100, 48000, 32000];

/** Секунди, разом із ≈ 0,08 с службової тиші кодера на краях; 0 — це не mp3. */
export function mp3Seconds(bytes) {
  // мітка ID3: 10 байтів і розмір — чотири числа по 7 біт
  let at = bytes.toString('latin1', 0, 3) === 'ID3' ? 10 + [6, 7, 8, 9].reduce((size, i) => size * 128 + (bytes[i] & 127), 0) : 0;
  let seconds = 0;
  while (at + 4 <= bytes.length) {
    const [sync, head, info] = [bytes[at], bytes[at + 1], bytes[at + 2]];
    const version = (head >> 3) & 3; // 3 — MPEG-1, 2 — MPEG-2, 0 — MPEG-2.5
    const layer3 = ((head >> 1) & 3) === 1;
    const kbps = KBPS[version === 3 ? 'mpeg1' : 'mpeg2'][info >> 4];
    const hz = HZ[(info >> 2) & 3] / (version === 3 ? 1 : version === 2 ? 2 : 4);
    if (sync !== 0xff || head < 0xe0 || version === 1 || !layer3 || !kbps || !hz) break;
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / hz;
    at += Math.floor((samples * kbps * 125) / hz) + ((info >> 1) & 1);
  }
  return seconds;
}
