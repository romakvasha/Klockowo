// Офлайн-режим (M24): service worker реєструється лише в production-збірці й лише там, де браузер його підтримує. У розробці (npm run dev) SW вимкнено, щоб він не віддавав застарілі файли.
// Нова версія сайту завантажується тихо, а вмикається лише там, де нікому не заважає (V10h): на Ładowanie і на Start до «Graj!».
// Посеред гри сторінка сама не перезавантажується ніколи; повідомлень дитині не показуємо.
import { registerSW } from 'virtual:pwa-register';

let calm = false;
let activate: (() => void) | null = null;

/** Екран, на якому можна ввімкнути нову версію (сторінка перезавантажиться); повертає «вже не можна». */
export function allowUpdate(): () => void {
  calm = true;
  activate?.();
  return () => {
    calm = false;
  };
}

export function registerOffline(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const update = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      activate = () => void update();
      if (calm) activate();
    },
    onRegisteredSW: (_url, registration) => {
      // Застосунок на телефоні може днями не закриватися: повернулися до нього — перевіряємо, чи є нова версія
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration?.update().catch(() => undefined);
      });
    },
  });
}
