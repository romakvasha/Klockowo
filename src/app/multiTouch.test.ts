import { afterEach, describe, expect, it } from 'vitest';
import { installMultiTouch } from './multiTouch';

// У Vitest (node) немає DOM: «кнопка» — об'єкт із closest і click, події — справжні Event з потрібними полями.
interface FakeButton {
  name: string;
  closest(selector: string): FakeButton | null;
  click(): void;
}

let off: () => void = () => undefined;
afterEach(() => off());

function setup() {
  const target = new EventTarget();
  off = installMultiTouch(target as unknown as Window);
  /** Що натиснулося насправді: слухач гри стоїть після нашого. */
  const pressed: string[] = [];
  target.addEventListener('click', (e) => pressed.push((e.target as unknown as FakeButton).name));
  let now = 0;
  const fire = (type: string, on: unknown, props: object = {}) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({ target: on, timeStamp: now, pointerType: 'touch', clientX: 0, clientY: 0, ...props })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
  };
  const button = (name: string, tag = 'button'): FakeButton => {
    const el: FakeButton = { name, closest: (selector) => (selector.split(', ').includes(tag) ? el : null), click: () => fire('click', el) };
    return el;
  };
  const background = { closest: () => null };
  return {
    pressed, button, background,
    wait: (ms: number) => void (now += ms),
    down: (on: unknown, pointerId: number, props: object = {}) => fire('pointerdown', on, { pointerId, isPrimary: pointerId === 1, ...props }),
    up: (on: unknown, pointerId: number, props: object = {}) => fire('pointerup', on, { pointerId, ...props }),
    cancel: (on: unknown, pointerId: number) => fire('pointercancel', on, { pointerId }),
    browserClick: (on: unknown) => fire('click', on),
  };
}

describe('кілька пальців на екрані', () => {
  it('один палець — усе робить браузер, другого натискання немає', () => {
    const t = setup();
    const duck = t.button('качечка');
    t.down(duck, 1);
    t.up(duck, 1);
    expect(t.pressed).toEqual([]);
    t.browserClick(duck);
    expect(t.pressed).toEqual(['качечка']);
  });

  it('два пальці внахлест чи разом: натиснуто обидві кнопки, кожну раз', () => {
    const t = setup();
    const [a, b] = [t.button('перша'), t.button('друга')];
    t.down(a, 1);
    t.wait(60);
    t.down(b, 2);
    t.wait(50);
    t.up(a, 1);
    t.wait(50);
    t.up(b, 2);
    expect(t.pressed).toEqual(['перша', 'друга']);
  });

  it('великий палець лежить на екрані — інший натискає скільки треба; сам він, хоч і на кнопці, нічого не натискає', () => {
    const t = setup();
    const [map, tile] = [t.button('Mapa'), t.button('плитка')];
    t.down(map, 1);
    for (const id of [2, 3]) {
      t.wait(800);
      t.down(tile, id);
      t.wait(70);
      t.up(tile, id);
    }
    t.up(map, 1);
    expect(t.pressed).toEqual(['плитка', 'плитка']);
  });

  it('місце для предметів (DropZone: div із role="button") натискається так само', () => {
    const t = setup();
    const plate = t.button('тарілка', '[role="button"]');
    t.down(t.background, 1);
    t.down(plate, 2);
    t.up(plate, 2);
    expect(t.pressed).toEqual(['тарілка']);
  });

  it('рух, гортання (pointercancel), дотик повз кнопку й миша — не натискання', () => {
    const t = setup();
    const [a, b] = [t.button('a'), t.button('b')];
    t.down(t.background, 1);
    t.down(a, 2);
    t.up(a, 2, { clientX: 30 });
    t.down(b, 3);
    t.cancel(b, 3);
    t.up(b, 3);
    t.up(t.background, 1);
    t.down(a, 1, { pointerType: 'mouse' });
    t.down(b, 2, { pointerType: 'mouse' });
    t.up(b, 2, { pointerType: 'mouse' });
    expect(t.pressed).toEqual([]);
  });

  it('браузер запізнився з click обох пальців — нічого не подвоїлось; давній дотик новому click не заважає', () => {
    const t = setup();
    const [a, b] = [t.button('a'), t.button('b')];
    t.down(a, 1);
    t.down(b, 2);
    t.up(a, 1);
    t.up(b, 2);
    t.wait(20);
    t.browserClick(a);
    t.browserClick(b);
    expect(t.pressed).toEqual(['a', 'b']);
    t.down(a, 1);
    t.down(b, 2);
    t.up(a, 1);
    t.up(b, 2);
    t.wait(2000);
    t.browserClick(a); // напр., клавіатура чи екранний диктор
    expect(t.pressed).toEqual(['a', 'b', 'a', 'b', 'a']);
  });

  it('браузер таки зробив click з того самого дотику — вдруге не натискаємо; новий дотик — знову його', () => {
    const t = setup();
    const a = t.button('a');
    t.down(t.background, 1);
    t.down(a, 2);
    t.up(a, 2);
    t.wait(30);
    t.browserClick(a);
    expect(t.pressed).toEqual(['a']);
    t.up(t.background, 1);
    t.down(a, 1);
    t.up(a, 1);
    t.browserClick(a);
    expect(t.pressed).toEqual(['a', 'a']);
  });

  it('палець «загубився» (його кнопка зникла) — наступний дотик одним пальцем звичайний', () => {
    const t = setup();
    const a = t.button('a');
    t.down(t.button('зникла'), 1);
    t.down(a, 1);
    t.up(a, 1);
    expect(t.pressed).toEqual([]);
  });
});
