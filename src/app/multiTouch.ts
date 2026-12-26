// Дотик, поки на екрані ще один палець. Браузер робить click лише з одного пальця, тож коли дитина торкалась двома руками внахлест або тримала
// планшет великим пальцем на екрані, дотик пропадав: предмет без числа, «Gotowe» не натискається. Такий дотик перетворюємо на click самі;
// звичайний, одним пальцем, лишається браузеру. Перетягування (useDragTap) має власні обробники — його це не стосується.
//
// Саме Touch Events: iOS 27 забирає дотик під власний жест і може не сказати сторінці про його кінець — ні pointerup, ні pointercancel
// (flutter/flutter#189608; на iPhone власника, iOS 27.2.1, виправлення на pointerup не спрацювало). touchend чи touchcancel приходить і там.

/** Кнопки гри й місце для предметів (DropZone). */
const PRESSABLE = 'button, [role="button"]';
/** Палець зсунувся далі — це рух, а не натискання, px. */
const MOVED_PX = 20;
/** Палець лежав довше — ним просто тримають телефон (боком під великими пальцями — «Mapa» і плитки), мс. */
const RESTED_MS = 1500;
/** Стільки після такого дотику click браузера зайвий: Safari натискає ще й місце посередині між двома пальцями, мс. */
const ECHO_MS = 1000;

interface Finger {
  button: HTMLElement | null;
  x: number;
  y: number;
  at: number;
  /** Поки він був на екрані, торкався ще один. */
  many: boolean;
}

const buttonOf = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>(PRESSABLE) ?? null;

/** Викликається один раз при старті (main.tsx). Повертає функцію зняття слухачів (для тестів). */
export function installMultiTouch(target: Window = window): () => void {
  const fingers = new Map<number, Finger>();
  let pressing = false;
  let echoUntil = 0;

  /** По одній кнопці за раз: доки React не показав перше натискання, друге рахувалося б від старого числа. */
  const press = (buttons: HTMLElement[]): void => {
    const button = buttons.shift();
    if (!button) return;
    pressing = true;
    button.click();
    pressing = false;
    queueMicrotask(() => press(buttons));
  };

  const onStart = (e: TouchEvent): void => {
    const touches = Array.from(e.touches);
    for (const id of fingers.keys()) if (!touches.some((t) => t.identifier === id)) fingers.delete(id); // зник без touchend — разом зі своїм елементом
    for (const t of Array.from(e.changedTouches)) {
      const button = buttonOf(t.target);
      for (const other of fingers.values()) if (button && other.button === button) other.button = null; // два пальці на одній кнопці — одне натискання
      fingers.set(t.identifier, { button, x: t.clientX, y: t.clientY, at: e.timeStamp, many: false });
    }
    if (touches.length > 1) for (const finger of fingers.values()) finger.many = true;
    else echoUntil = 0; // один палець — його click справжній
  };

  const onEnd = (e: TouchEvent): void => {
    const buttons: HTMLElement[] = [];
    for (const t of Array.from(e.changedTouches)) {
      const finger = fingers.get(t.identifier);
      fingers.delete(t.identifier);
      if (!finger?.many) continue;
      echoUntil = e.timeStamp + ECHO_MS;
      const tapped = e.timeStamp - finger.at <= RESTED_MS && Math.hypot(t.clientX - finger.x, t.clientY - finger.y) <= MOVED_PX;
      if (finger.button && tapped) buttons.push(finger.button);
    }
    press(buttons);
  };

  const onClick = (e: MouseEvent): void => {
    if (pressing || e.timeStamp > echoUntil) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  const early = { capture: true, passive: true };
  target.addEventListener('touchstart', onStart, early);
  target.addEventListener('touchend', onEnd, early);
  target.addEventListener('touchcancel', onEnd, early);
  target.addEventListener('click', onClick, { capture: true });
  return () => {
    target.removeEventListener('touchstart', onStart, early);
    target.removeEventListener('touchend', onEnd, early);
    target.removeEventListener('touchcancel', onEnd, early);
    target.removeEventListener('click', onClick, { capture: true });
  };
}
