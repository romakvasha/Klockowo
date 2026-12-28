// Палець на полотні: Pointer Events разом із запасними touch-подіями для iOS.
export interface FingerEvents {
  down(e: PointerEvent): void;
  /** Усі точки з минулої події: швидкий палець за один кадр проходить кілька. */
  move(e: PointerEvent, parts: readonly PointerEvent[]): void;
  /** null — на полотні не лишилось жодного дотику. */
  up(pointerId: number | null): void;
}

/** Повертає відписку. */
export function listenFinger(el: HTMLElement, on: FingerEvents): () => void {
  const undo: (() => void)[] = [];
  const add = <E extends Event>(name: string, handler: (e: E) => void, options?: AddEventListenerOptions) => {
    el.addEventListener(name, handler as EventListener, options);
    undo.push(() => el.removeEventListener(name, handler as EventListener));
  };
  add<PointerEvent>('pointerdown', (e) => on.down(e));
  add<PointerEvent>('pointermove', (e) => {
    const parts = e.getCoalescedEvents?.() ?? [];
    on.move(e, parts.length > 0 ? parts : [e]);
  });
  for (const name of ['pointerup', 'pointercancel']) add<PointerEvent>(name, (e) => on.up(e.pointerId));
  // iOS часом губить pointerup (app/multiTouch.ts), а touchend приходить
  for (const name of ['touchend', 'touchcancel']) add<TouchEvent>(name, (e) => void (e.targetTouches.length === 0 && on.up(null)));
  add<TouchEvent>('touchmove', (e) => e.preventDefault(), { passive: false });
  return () => {
    for (const off of undo) off();
  };
}
