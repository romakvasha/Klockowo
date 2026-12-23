import { describe, expect, it } from 'vitest';
import type { ClipManifest } from '../../speech/clips';
import { coverage, cutProblems, manifestProblems, MIN_CLIP_BYTES } from './verify';

const files = new Map([['a1.mp3', 5000], ['b2.mp3', 4000], ['cut.mp3', MIN_CLIP_BYTES - 1], ['old.mp3', 5000]]);

describe('voice:verify', () => {
  it('маніфест і тека збігаються — проблем немає; зайві файли (старі записи для ще не оновлених телефонів) — не помилка', () => {
    const manifest: ClipManifest = { clips: { brawo: 'a1', 'ile to jest?': 'b2' }, core: ['a1'] };
    expect(manifestProblems(manifest, files)).toEqual([]);
  });

  it('немає файла, обірваний файл, ключ не такий, як його шукає гра, core без файла', () => {
    const manifest: ClipManifest = { clips: { brawo: 'gone', super: 'cut', 'Świetnie!': 'a1' }, core: ['lost'] };
    expect(manifestProblems(manifest, files)).toEqual([
      '«brawo»: немає файла gone.mp3',
      `«super»: файл cut.mp3 обірваний (${MIN_CLIP_BYTES - 1} байтів)`,
      '«Świetnie!»: гра шукає «świetnie» — цього запису вона не знайде',
      'core (докачується на старті): немає файла lost.mp3',
    ]);
  });

  it('вирізки: файл записаний, межі — всередині запису', () => {
    const clips: ClipManifest['clips'] = { brawo: 'a1', super: 'b2' };
    const seconds = (file: string) => (file === 'a1' ? 1.5 : 2);
    expect(cutProblems({ '…dodać pięć…': ['a1', 0.4, 1.1], 'trzy,…': ['b2', -0.02, 2] }, clips, seconds)).toEqual([]);
    expect(cutProblems({ '…to pięć': ['gone', 0, 1], 'trzy,…': ['a1', 0.4, 1.6], '…cztery,…': ['a1', 0.9, 0.9], pięć: ['a1', 0, 1] }, clips, seconds)).toEqual([
      '«…to pięć»: запису gone.mp3 у маніфесті вже немає',
      '«trzy,…»: межі 0.4–1.6 с поза записом a1.mp3 (1.50 с)',
      '«…cztery,…»: межі 0.9–0.9 с поза записом a1.mp3 (1.50 с)',
      '«pięć»: ключ вирізки має «…» там, де речення триває',
    ]);
    expect(cutProblems({ '…to pięć': ['a1', 0] }, clips, seconds)).toHaveLength(1);
  });

  it('coverage: чим сказано кожне речення і що сказати нічим', () => {
    const clips = { brawo: 'a', osiem: 'b' };
    expect(coverage('pl', clips, ['Brawo!', 'Pięć dodać trzy równa się osiem.', 'Policz rybki.'])).toEqual({
      grades: { whole: 1, short: 1 },
      unvoiced: ['Policz rybki.'],
    });
  });
});
