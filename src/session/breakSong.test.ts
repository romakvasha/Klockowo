import { describe, expect, it } from 'vitest';
import { DANCE_POSES, SONG_PARTS, SONG_SCENES, chorusFive, dancePose, songFor, songPart, songProgress } from './breakSong';

/** Коли в кожному приспіві починається «raz», кінчається «pięć» і починається «Sześć», с — розпізнано зі співу (docs/SONG.md). */
const CHORUSES = {
  pl: [[41.48, 43.5, 46.66], [85.32, 87.32, 90.48], [127.04, 129.06, 132.24]],
  uk: [[41.48, 43.44, 46.68], [85.36, 87.32, 90.54], [127.14, 129.08, 132.32]],
} as const;

describe('пісенька на перерві', () => {
  it('українською — свій запис, польською й англійською — польський', () => {
    expect(songFor('uk').file).not.toBe(songFor('pl').file);
    expect(songFor('en')).toBe(songFor('pl'));
  });

  it('розділи йдуть за часом і сценами: село → цифри → мама-качка → космос → свято, приспів між куплетами', () => {
    const starts = SONG_PARTS.map((p) => p.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(SONG_PARTS.map((p) => p.scene)).toEqual(['village', 'numbers', 'duck', 'numbers', 'space', 'numbers', 'party']);
    expect([...new Set(SONG_PARTS.map((p) => p.scene))]).toEqual(SONG_SCENES);
  });

  it('сцена тримається до початку наступної: від вступу до програшу в кінці', () => {
    expect(songPart(0).scene).toBe('village');
    for (const [k, part] of SONG_PARTS.entries()) {
      expect(songPart(part.start)).toBe(part);
      expect(songPart((SONG_PARTS[k + 1]?.start ?? 151) - 0.01)).toBe(part);
    }
  });

  it.each(['pl', 'uk'] as const)('%s: у кожному приспіві 1…5 стоять, поки співають «раз… п’ять», а 6…10 — ще до «шість»', (lang) => {
    for (const [one, five, six] of CHORUSES[lang]) {
      for (const t of [one, five]) expect([t, songPart(t).scene, chorusFive(t)]).toEqual([t, 'numbers', 0]);
      expect([six, songPart(six).scene, chorusFive(six)]).toEqual([six, 'numbers', 1]);
    }
  });

  it('поза приспівом цифр 6…10 немає', () => {
    for (const part of SONG_PARTS) if (part.scene !== 'numbers') expect(chorusFive(part.start + 1)).toBe(0);
  });

  it('смужка — частка тривалості в межах 0–1', () => {
    expect(songProgress(75, 150)).toBe(0.5);
    expect(songProgress(200, 150)).toBe(1);
    expect(songProgress(10, 0)).toBe(0);
  });

  it('танець іде по колу поз', () => {
    expect(DANCE_POSES.map((_, k) => dancePose(k))).toEqual([...DANCE_POSES]);
    expect(dancePose(DANCE_POSES.length)).toBe(DANCE_POSES[0]);
  });
});
