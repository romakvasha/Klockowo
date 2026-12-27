// Лише для тестів розкладок: справжні розміри дошки (виміряні в браузері) на екранах, які ми підтримуємо. Дошка залежить і від лотка:
// низький телефон віддає порожній лоток дошці, а телефон боком — ширину лотка.
import { sceneReserved, type FrameKind } from './frameMath';
import type { Rect } from './layoutObjects';

export interface RealArea {
  name: string;
  kind: FrameKind;
  area: { w: number; h: number };
  reserved: Rect[];
}

const make = (screen: string, kind: FrameKind, w: number, h: number): RealArea => ({ name: `${screen} → ${w}×${h}`, kind, area: { w, h }, reserved: sceneReserved(kind, { w, h }) });

const BIG: readonly RealArea[] = [
  make('390×844', 'portrait', 336, 330), make('412×915', 'portrait', 358, 358), make('768×1024', 'portrait', 594, 446), make('820×1180', 'portrait', 594, 594),
  make('1024×768', 'wide', 731, 446), make('1180×820', 'wide', 854, 506), make('1280×720', 'wide', 933, 406), make('1366×768', 'wide', 1001, 454), make('1920×1080', 'wide', 1280, 746),
];

/** Завдання з лотком: плитки-відповіді, тарілка, «Tyle samo». */
export const AREAS_WITH_TRAY: readonly RealArea[] = [
  make('360×640', 'portrait', 306, 242), make('375×553', 'portrait', 321, 155), make('390×664', 'portrait', 336, 262),
  make('667×331', 'phone', 238, 277), make('740×300', 'phone', 341, 262), make('844×390', 'phone', 392, 336), ...BIG,
];

/** Завдання без лотка: відповідь — на самій дошці. */
export const AREAS_TRAYLESS: readonly RealArea[] = [
  make('360×640', 'portrait', 306, 306), make('375×553', 'portrait', 321, 291), make('390×664', 'portrait', 336, 336),
  make('667×331', 'phone', 316, 277), make('740×300', 'phone', 422, 262), make('844×390', 'phone', 467, 336), ...BIG,
];
