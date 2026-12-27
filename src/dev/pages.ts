// Реєстр dev-сторінок /#/dev/... (службові підписи українською — для власника, не для дитини).
// Новий етап додає сюди рядок і маршрут у app/AppRoutes.tsx.

export interface DevPage {
  path: string;
  title: string;
  /** етап PLAN.md, у якому сторінка з'являється */
  stage: string;
  ready: boolean;
}

export const DEV_PAGES: readonly DevPage[] = [
  { path: '/dev/tokens', title: 'Токени, шрифти, діакритика', stage: 'M1', ready: true },
  { path: '/dev/speech', title: 'Голос, звуки і музика: число + предмет → фраза → озвучення', stage: 'M2 · M2b', ready: true },
  { path: '/dev/ui', title: 'UI-компоненти зі станами (кнопки, плитки, HUD, бульбашка, Overlay, Toggle, Slider, аватар)', stage: 'M3', ready: true },
  { path: '/dev/data', title: 'Дані: профілі, прогрес і розблокування, програма, резервна копія', stage: 'M5', ready: true },
  { path: '/dev/path', title: 'Ścieżka świata: усі стани вузлів, ★-гілка, скриня, Kubik (?world=w4&done=6&stars=1&panel=0)', stage: 'M7', ready: true },
  { path: '/dev/mission', title: 'Wprowadzenie: композиція без голосу, фази card/idea і види демонстрації (?world=w3&phase=idea&kind=sum&stage=2&panel=0)', stage: 'M7', ready: true },
  { path: '/dev/drag', title: 'Перетягування (Pointer Events) + заміна двома дотиками: яблука → тарілка', stage: 'M8', ready: true },
  { path: '/dev/games', title: 'Ігри на вигаданому рівні: пресети Wagonik і Cyfra i obrazek, нове зерно (?preset=wagon-mid&seed=3&panel=0)', stage: 'M10', ready: true },
  { path: '/dev/rack', title: 'Рахівниця на 20 (BeadRack20): повзунок «скільки відсунуто», світи W3–W5', stage: 'M16', ready: true },
  { path: '/dev/blocks', title: 'Блоки розрядів: кубик, стовпчик, плита, пучок, мат «dziesiątki | jedności»', stage: 'M17', ready: true },
  { path: '/dev/writing', title: 'Писання цифр пальцем: дошка з будь-якою цифрою, допомогою й «фарбою» (?digit=7&help=dots&ink=chalk&world=w1&panel=0)', stage: 'P1', ready: true },
  { path: '/dev/characters', title: 'Персонажі: Kubik (17 поз, аксесуари, рот A/O/E), команда, 8 цуценят, MascotStage', stage: 'M4', ready: true },
];
