import { describe, expect, it } from 'vitest';
import parentZone from '../screens/ParentZone.tsx?raw';
import globalCss from '../styles/global.css?raw';
import { installPinchGuard } from './pinch';

describe('щипок на екранах гри', () => {
  it('збільшений екран позначено, доки його не повернуть: інакше після Strefa rodzica гра лишилась би збільшеною назавжди', () => {
    const view = Object.assign(new EventTarget(), { scale: 1 });
    const attributes = new Set<string>();
    installPinchGuard(view as unknown as VisualViewport, { toggleAttribute: (name, on) => (on ? attributes.add(name) : attributes.delete(name), on === true) });
    const zoom = (scale: number) => {
      view.scale = scale;
      view.dispatchEvent(new Event('resize'));
      return [...attributes];
    };
    expect([...attributes]).toEqual([]);
    expect(zoom(2.4)).toEqual(['data-zoomed']);
    expect(zoom(1.0004)).toEqual([]);
  });

  it('стилі: щипок — лише у Strefa rodzica й на вже збільшеному екрані', () => {
    expect(globalCss).toMatch(/:root \{\s*--kl-touch: pan-x pan-y;/);
    expect(globalCss).toMatch(/:root:has\(\[data-adult\]\),\s*:root\[data-zoomed\] \{\s*--kl-touch: manipulation;/);
    expect(parentZone).toContain('<main className={styles.zone} lang={lang} data-adult>');
  });
});
