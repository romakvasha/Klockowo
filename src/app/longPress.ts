// Довгий дотик дитини: Android відкриває меню картинки («Завантажити зображення»), і гра зникає під ним. Меню не показуємо — лише для дотику й
// стилуса; права кнопка миші працює як завжди, а поля вводу й посилання (Strefa rodzica) — теж. iPhone і подвійний дотик — у global.css.

type MenuEvent = Pick<MouseEvent, 'target' | 'preventDefault'> & { pointerType?: string };

const KEEPS_MENU = 'input, textarea, select, a[href]';

export function onContextMenu(event: MenuEvent): void {
  const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
  const target = event.target as { closest?(selector: string): unknown } | null;
  if (touch && !target?.closest?.(KEEPS_MENU)) event.preventDefault();
}

/** Викликається один раз при старті (main.tsx). */
export function installLongPressGuard(target: Window = window): void {
  target.addEventListener('contextmenu', (event) => onContextMenu(event as MouseEvent & { pointerType?: string }));
}
