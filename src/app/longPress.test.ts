import { describe, expect, it, vi } from 'vitest';
import { onContextMenu } from './longPress';

const press = (pointerType: string | undefined, inside: string | null) => {
  const preventDefault = vi.fn();
  const target = { closest: (selector: string) => (inside !== null && selector.split(', ').includes(inside) ? {} : null) };
  onContextMenu({ pointerType, preventDefault, target: target as unknown as EventTarget });
  return preventDefault.mock.calls.length > 0;
};

describe('довгий дотик', () => {
  it('палець і стилус на картинці — без меню браузера', () => {
    expect(press('touch', null)).toBe(true);
    expect(press('pen', null)).toBe(true);
  });

  it('права кнопка миші й старі браузери без pointerType — меню як завжди', () => {
    expect(press('mouse', null)).toBe(false);
    expect(press(undefined, null)).toBe(false);
  });

  it('поля вводу й посилання (Strefa rodzica) меню зберігають: вставити текст копії', () => {
    for (const el of ['input', 'textarea', 'a[href]']) expect(press('touch', el)).toBe(false);
  });
});
