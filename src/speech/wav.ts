/** Звук у пам'яті → байти файла WAV (моно, 16 біт): такий файл грає кожен браузер, і в <audio> теж. */
export function wavOf(samples: Float32Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const size = samples.length * 2;
  const bytes = new Uint8Array(44 + size);
  const v = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); // розмір fmt
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // моно
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // байтів за секунду
  v.setUint16(32, 2, true); // байтів на відлік
  v.setUint16(34, 16, true); // біт на відлік
  text(36, 'data');
  v.setUint32(40, size, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x)) * 32767), true));
  return bytes;
}
