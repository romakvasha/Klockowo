// Дотик, поки на екрані ще один палець. Браузер робить click лише з одного пальця, тож коли дитина торкалась двома руками внахлест або тримала
// планшет великим пальцем на екрані, дотик пропадав: предмет без числа, «Gotowe» не натискається. Такий дотик перетворюємо на click самі;
// звичайний, одним пальцем, лишається браузеру. Перетягування (useDragTap) живе на Pointer Events — його це не стосується.

/** Кнопки гри й місце для предметів (DropZone). */
const PRESSABLE = 'button, [role="button"]';
/** Палець зсунувся далі — це рух, а не натискання, px. */
const MOVED_PX = 20;
/** Палець лежав довше — ним просто тримають телефон (боком під великими пальцями — «Mapa» і плитки), мс. */
const RESTED_MS = 1500;
/** Стільки після нашого click відкидаємо click браузера з того самого дотику, якщо він його все ж зробить, мс. */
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
  /** Що натиснули самі й коли. */
  const pressed = new Map<HTMLElement, number>();
  let pressing = false;

  const onDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) fingers.clear(); // перший палець на екрані: попередні могли загубитися разом зі своїм елементом
    const button = buttonOf(e.target);
    if (button) pressed.delete(button); // новий дотик по ній — знову справа браузера
    fingers.set(e.pointerId, { button, x: e.clientX, y: e.clientY, at: e.timeStamp, many: false });
    if (fingers.size > 1) for (const finger of fingers.values()) finger.many = true;
  };

  const onUp = (e: PointerEvent): void => {
    const finger = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (!finger?.button || !finger.many) return;
    if (e.timeStamp - finger.at > RESTED_MS || Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > MOVED_PX) return;
    pressed.set(finger.button, e.timeStamp);
    pressing = true;
    finger.button.click();
    pressing = false;
  };

  const onCancel = (e: PointerEvent): void => void fingers.delete(e.pointerId);

  const onClick = (e: MouseEvent): void => {
    if (pressing) return;
    for (const [button, at] of pressed) if (e.timeStamp - at > ECHO_MS) pressed.delete(button);
    const button = buttonOf(e.target);
    if (!button || !pressed.delete(button)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  target.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  target.addEventListener('pointerup', onUp); // після обробників самої кнопки, як і справжній click
  target.addEventListener('pointercancel', onCancel, { capture: true, passive: true });
  target.addEventListener('click', onClick, { capture: true });
  return () => {
    target.removeEventListener('pointerdown', onDown, { capture: true });
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', onCancel, { capture: true });
    target.removeEventListener('click', onClick, { capture: true });
  };
}
