import { afterEach, describe, expect, it } from 'vitest';
import { installMultiTouch } from './multiTouch';

// У Vitest (node) немає DOM: «кнопка» — об'єкт із closest і click, події — справжні Event з потрібними полями.
interface FakeButton {
  name: string;
  closest(selector: string): FakeButton | null;
  click(): void;
}
interface FakeTouch {
  identifier: number;
  target: unknown;
  clientX: number;
  clientY: number;
}

let off: () => void = () => undefined;
afterEach(() => off());

function setup() {
  const target = new EventTarget();
  off = installMultiTouch(target as unknown as Window);
  /** Що натиснулося насправді: слухач гри стоїть після нашого. */
  const pressed: string[] = [];
  target.addEventListener('click', (e) => pressed.push((e.target as unknown as FakeButton).name));
  let now = 1;
  let screen: FakeTouch[] = [];
  const fire = (type: string, on: unknown, props: object = {}) => {
    const event = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({ target: on, timeStamp: now, ...props })) Object.defineProperty(event, key, { value });
    target.dispatchEvent(event);
  };
  const finger = (identifier: number, on: unknown, clientX = 0): FakeTouch => ({ identifier, target: on, clientX, clientY: 0 });
  const button = (name: string, tag = 'button'): FakeButton => {
    const el: FakeButton = { name, closest: (selector) => (selector.split(', ').includes(tag) ? el : null), click: () => fire('click', el) };
    return el;
  };
  /** Кінець дотику: браузер перелічує всі пальці, що піднялись, у події кожного елемента (так робить Chrome). */
  const end = (type: string, lifted: FakeTouch[]) => {
    screen = screen.filter((t) => !lifted.some((l) => l.identifier === t.identifier));
    for (const on of new Set(lifted.map((l) => l.target))) fire(type, on, { touches: screen, changedTouches: lifted });
  };
  return {
    pressed, button, finger,
    background: { closest: () => null },
    wait: (ms: number) => void (now += ms),
    down: (...touches: FakeTouch[]) => {
      screen = [...screen, ...touches];
      for (const on of new Set(touches.map((t) => t.target))) fire('touchstart', on, { touches: screen, changedTouches: touches });
    },
    up: (...lifted: FakeTouch[]) => end('touchend', lifted),
    cancel: (...lifted: FakeTouch[]) => end('touchcancel', lifted),
    /** Елемент під пальцем зник: його touchend до вікна не доходить. */
    vanish: (identifier: number) => void (screen = screen.filter((t) => t.identifier !== identifier)),
    browserClick: (on: unknown) => fire('click', on),
    settle: () => new Promise((resolve) => setTimeout(resolve, 0)),
  };
}

describe('кілька пальців на екрані', () => {
  it('один палець — усе робить браузер, другого натискання немає', async () => {
    const t = setup();
    const duck = t.button('качечка');
    t.down(t.finger(1, duck));
    t.up(t.finger(1, duck));
    await t.settle();
    expect(t.pressed).toEqual([]);
    t.browserClick(duck);
    expect(t.pressed).toEqual(['качечка']);
  });

  it('два пальці внахлест: натиснуто обидві кнопки, кожну раз', async () => {
    const t = setup();
    const [a, b] = [t.button('перша'), t.button('друга')];
    t.down(t.finger(1, a));
    t.wait(60);
    t.down(t.finger(2, b));
    t.wait(50);
    t.up(t.finger(1, a));
    t.wait(50);
    t.up(t.finger(2, b));
    await t.settle();
    expect(t.pressed).toEqual(['перша', 'друга']);
  });

  it('торкнулись і піднялись разом: друге натискання — коли екран уже показав перше (інакше два предмети мали б те саме число)', async () => {
    const t = setup();
    const [a, b] = [t.button('перша'), t.button('друга')];
    t.down(t.finger(1, a), t.finger(2, b));
    t.wait(70);
    t.up(t.finger(1, a), t.finger(2, b));
    expect(t.pressed).toEqual(['перша']);
    await t.settle();
    expect(t.pressed).toEqual(['перша', 'друга']);
  });

  it('iPhone скасував дотики двох пальців (touchcancel) — вони все одно натискають', async () => {
    const t = setup();
    const [a, b] = [t.button('перша'), t.button('друга')];
    t.down(t.finger(1, a), t.finger(2, b));
    t.wait(70);
    t.cancel(t.finger(1, a), t.finger(2, b));
    await t.settle();
    expect(t.pressed).toEqual(['перша', 'друга']);
  });

  it('Safari ще й натискає місце посередині між пальцями — це не дотик дитини; наступний дотик одним пальцем — справжній', async () => {
    const t = setup();
    const [a, b, middle] = [t.button('перша'), t.button('друга'), t.button('середня')];
    t.down(t.finger(1, a), t.finger(2, b));
    t.up(t.finger(1, a), t.finger(2, b));
    await t.settle();
    t.wait(300);
    t.browserClick(middle);
    expect(t.pressed).toEqual(['перша', 'друга']);
    t.down(t.finger(3, middle));
    t.up(t.finger(3, middle));
    t.browserClick(middle);
    expect(t.pressed).toEqual(['перша', 'друга', 'середня']);
    t.wait(5000);
    t.browserClick(a); // напр., клавіатура чи екранний диктор
    expect(t.pressed).toHaveLength(4);
  });

  it('великий палець лежить на екрані — інший натискає скільки треба; сам він, хоч і на кнопці, нічого не натискає', async () => {
    const t = setup();
    const [map, tile] = [t.button('Mapa'), t.button('плитка')];
    t.down(t.finger(1, map));
    for (const id of [2, 3]) {
      t.wait(800);
      t.down(t.finger(id, tile));
      t.wait(70);
      t.up(t.finger(id, tile));
    }
    t.up(t.finger(1, map));
    await t.settle();
    expect(t.pressed).toEqual(['плитка', 'плитка']);
  });

  it('два пальці на одній кнопці — одне натискання', async () => {
    const t = setup();
    const cell = t.button('комірка');
    t.down(t.finger(1, cell), t.finger(2, cell));
    t.wait(80);
    t.up(t.finger(1, cell));
    t.wait(30);
    t.up(t.finger(2, cell));
    await t.settle();
    expect(t.pressed).toEqual(['комірка']);
  });

  it('місце для предметів (DropZone: div із role="button") натискається так само', async () => {
    const t = setup();
    const plate = t.button('тарілка', '[role="button"]');
    t.down(t.finger(1, t.background));
    t.down(t.finger(2, plate));
    t.up(t.finger(2, plate));
    await t.settle();
    expect(t.pressed).toEqual(['тарілка']);
  });

  it('рух (гортання, перетягування) і дотик повз кнопку — не натискання', async () => {
    const t = setup();
    const a = t.button('a');
    t.down(t.finger(1, t.background));
    t.down(t.finger(2, a));
    t.up(t.finger(2, a, 30));
    t.up(t.finger(1, t.background));
    await t.settle();
    expect(t.pressed).toEqual([]);
  });

  it('палець «загубився» (його кнопка зникла) — наступний дотик одним пальцем звичайний', async () => {
    const t = setup();
    const a = t.button('a');
    t.down(t.finger(1, t.button('зникла')));
    t.vanish(1);
    t.down(t.finger(2, a));
    t.up(t.finger(2, a));
    await t.settle();
    expect(t.pressed).toEqual([]);
    t.browserClick(a);
    expect(t.pressed).toEqual(['a']);
  });
});
