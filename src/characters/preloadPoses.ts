// Пози Kubika, які змінюються під час завдання, — наперед: нова поза — це нова картинка, і доки вона вантажиться чи розпаковується, Kubik зникав би з екрана.
import type { WorldKey } from '../speech/nouns';
import { KUBIK_URL, need } from './art';
import { MASCOT_STATES, kubikImage, mascotPose } from './poses';

/** Тримаємо посилання: браузер не викидає розпаковану картинку, доки вона комусь потрібна. */
const ready = new Map<string, HTMLImageElement>();

/** Картинки всіх поз провідника у світі `world` (без повторів). */
export const taskPoseUrls = (world: WorldKey | null): string[] =>
  [...new Set(MASCOT_STATES.map((state) => need(KUBIK_URL, kubikImage(mascotPose(state), world), 'Kubik pose')))];

export function preloadPoses(world: WorldKey | null): void {
  for (const url of taskPoseUrls(world)) {
    if (ready.has(url)) continue;
    const img = new Image();
    img.src = url;
    ready.set(url, img);
    img.decode().catch(() => ready.delete(url)); // не завантажилось (немає мережі) — спробуємо наступного разу
  }
}
