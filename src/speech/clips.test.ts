// Маніфест мови й вирізки поруч із ним (V10h, V10c2): один перелік для гри; без файла вирізок голос працює, як працював.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isCuts, loadClipManifest } from './clips';

const RECORDED = { voice: 'v', core: ['b1'], clips: { brawo: 'b1', osiem: 'n8' } };
const CUTS = { '…dodać trzy…': ['b1', 0.4, 1] };

/** Мережа: «pl.json» і «pl.cuts.json» → відповідь; null — HTTP 503. */
function serve(files: { manifest: unknown; cuts: unknown }): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    const body = url.includes('.cuts') ? files.cuts : files.manifest;
    return { ok: body !== null, status: body === null ? 503 : 200, json: async () => body };
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe('loadClipManifest', () => {
  it('записи й вирізки — одним переліком', async () => {
    const asked = serve({ manifest: RECORDED, cuts: CUTS });
    expect(await loadClipManifest('pl')).toEqual({ ...RECORDED, clips: { ...RECORDED.clips, ...CUTS } });
    expect(asked).toHaveLength(2);
  });

  it('вирізки не завантажились чи зіпсовані → самі записи: гра каже те саме коротше', async () => {
    for (const cuts of [null, 'не те', { '…dodać trzy…': 'b1' }, { '…dodać trzy…': ['b1', 0.4] }]) {
      serve({ manifest: RECORDED, cuts });
      expect((await loadClipManifest('pl'))?.clips).toEqual(RECORDED.clips);
    }
  });

  it('маніфест не завантажився чи зіпсований → виняток: manifestLoader спробує ще', async () => {
    serve({ manifest: null, cuts: CUTS });
    await expect(loadClipManifest('pl')).rejects.toThrow('HTTP 503');
    serve({ manifest: { clips: { brawo: 7 } }, cuts: CUTS });
    await expect(loadClipManifest('pl')).rejects.toThrow('зіпсований');
  });

  it('мова без записів → null і жодного запиту', async () => {
    const asked = serve({ manifest: RECORDED, cuts: CUTS });
    expect(await loadClipManifest('de')).toBeNull();
    expect(asked).toEqual([]);
  });

  it('isCuts: файл і два числа', () => {
    expect([isCuts(CUTS), isCuts({}), isCuts(null), isCuts({ a: ['f', '0', 1] })]).toEqual([true, true, false, false]);
  });
});
