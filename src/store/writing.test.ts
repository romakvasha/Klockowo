import { describe, expect, it } from 'vitest';
import { DIGITS, PATHS, pack } from '../writing/strokes';
import type { WrittenDigit } from '../writing/written';
import { createAppStore, memoryStorage, STORAGE_KEY } from './appStore';
import { emptyProgress } from './defaults';
import { normalizeProgress } from './normalize';
import { MAX_SAMPLES, crownSample, digitCost, emptyWriting, normalizeWriting, recordWriting } from './writing';

const DAY = '2026-12-28';
const seven = (over: Partial<WrittenDigit> = {}): WrittenDigit => ({ digit: 7, started: 'road', done: 'road', ink: 'paint', lines: [], ms: 5000, ...over });

describe('написані цифри в прогресі', () => {
  it('рівень цифри росте крок за кроком; по доріжці зразка немає, по крапках — є', () => {
    let writing = recordWriting(emptyWriting(), seven(), DAY);
    expect(writing.digits[7]).toEqual({ level: 1, times: 1, samples: [], crown: null });
    writing = recordWriting(writing, seven({ started: 'dots', done: 'dots', ink: 'chalk', lines: pack(PATHS[7]) }), DAY);
    expect(writing.digits[7]).toMatchObject({ level: 2, times: 2, samples: [{ ink: 'chalk', day: DAY }] });
    expect(writing.digits[3]).toBeUndefined();
  });

  it('зразків — не більше ліміту, найновіші', () => {
    let writing = emptyWriting();
    for (let i = 0; i < MAX_SAMPLES + 3; i++) writing = recordWriting(writing, seven({ started: 'dots', done: 'dots', lines: [[i, 0, i, 9]] }), DAY);
    expect(writing.digits[7]!.samples.map(({ lines }) => lines[0]![0])).toEqual([3, 4, 5, 6]);
  });

  it('ціна цифри: рідше писана — дешевша, щойно написана — трохи дорожча за рівну', () => {
    let writing = emptyWriting();
    expect(DIGITS.map((digit) => digitCost(writing, digit))).toEqual(DIGITS.map(() => 0));
    writing = recordWriting(writing, seven(), DAY);
    writing = recordWriting(writing, seven({ digit: 2 }), DAY);
    expect(digitCost(writing, 5)).toBeLessThan(digitCost(writing, 7));
    expect(digitCost(writing, 7)).toBeLessThan(digitCost(writing, 2));
  });

  it('повний альбом займає небагато місця', () => {
    let writing = emptyWriting();
    for (const digit of DIGITS) for (let i = 0; i < MAX_SAMPLES; i++) writing = recordWriting(writing, seven({ digit, started: 'dots', done: 'dots', lines: pack(PATHS[digit]) }), DAY);
    expect(JSON.stringify(writing).length).toBeLessThan(40_000);
  });
});

describe('збереження', () => {
  it('старе збереження без писання відкривається: решта прогресу ціла, писання порожнє', () => {
    const { writing: _writing, ...old } = emptyProgress();
    expect(normalizeProgress({ ...old, minutesByDay: { '2026-10-01': 12 } })).toEqual({ ...emptyProgress(), minutesByDay: { '2026-10-01': 12 } });
  });

  it('сміття відкидається, добре лишається, вдруге нічого не змінюється', () => {
    const raw = {
      ink: 'gold', last: 12,
      digits: {
        1: { level: 9, times: 2.4, samples: 'x' },
        2: { level: 1, times: 0, samples: [] },
        7: { level: 2, times: 3, samples: [{ ink: 'paws', day: DAY, lines: [[1, 2, 3, 4, 5], ['a', 1], [], [9999, 1, 2, 3]] }, { ink: 'paws', day: 'вчора', lines: [[1, 2]] }, null] },
        12: { level: 1, times: 1, samples: [] },
      },
    };
    const once = normalizeWriting(raw);
    expect(once).toEqual({
      ink: 'paint', last: null,
      digits: { 1: { level: 3, times: 2, samples: [], crown: null }, 7: { level: 2, times: 3, samples: [{ ink: 'paws', day: DAY, lines: [[1, 2, 3, 4], [200, 1, 2, 3]] }], crown: null } },
    });
    expect(normalizeWriting(once)).toEqual(once);
    for (const junk of [undefined, null, 5, 'x', []]) expect(normalizeWriting(junk)).toEqual(emptyWriting());
  });

  it('корона: збереження до альбому відкривається без неї, а вибрана переживає збереження й нові цифри', () => {
    const sample = { ink: 'chalk', day: DAY, lines: [[1, 2, 3, 4]] };
    const old = { ink: 'paint', last: 7, digits: { 7: { level: 2, times: 3, samples: [sample] } } };
    const writing = normalizeWriting(old);
    expect(writing.digits[7]).toEqual({ level: 2, times: 3, samples: [sample], crown: null });
    let crowned = crownSample(writing, 7, writing.digits[7]!.samples[0]!);
    for (let i = 0; i < MAX_SAMPLES + 1; i++) crowned = recordWriting(crowned, seven({ started: 'dots', done: 'dots', lines: [[i, 0, i, 9]] }), DAY);
    expect(normalizeWriting(JSON.parse(JSON.stringify(crowned))).digits[7]!.crown).toEqual(sample);
    expect(crownSample(writing, 3, writing.digits[7]!.samples[0]!)).toBe(writing);
    expect(normalizeWriting({ ...old, digits: { 7: { ...old.digits[7], crown: { ink: 'x' } } } }).digits[7]!.crown).toBeNull();
  });

  it('стор: пише активному гравцеві, переживає перезавантаження й копію', () => {
    const storage = memoryStorage();
    const store = createAppStore(storage);
    store.getState().recordWriting(seven()); // без гравця — нічого й без помилки
    const id = store.getState().addProfile({ name: 'Ola', pup: 'pudel' })!;
    store.getState().recordWriting(seven());
    store.getState().recordWriting(seven({ started: 'dots', done: 'dots', lines: pack(PATHS[7]) }));
    store.getState().setInk('bricks');
    expect(storage.getItem(STORAGE_KEY)).toContain('"bricks"');
    const { writing } = createAppStore(storage).getState().progress[id]!;
    expect(writing).toMatchObject({ ink: 'bricks', last: 7, digits: { 7: { level: 2, times: 2 } } });
    const copy = store.getState().exportProfile(id)!;
    const imported = store.getState().importProfile(copy, { type: 'new' });
    expect(imported.ok && store.getState().progress[imported.profileId]!.writing).toEqual(writing);
  });
});
