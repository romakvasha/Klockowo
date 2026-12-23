// Щипок двома пальцями. Дитина кладе на дошку обидві руки — і браузер збільшував гру в кілька разів: замість завдання на екрані лишалась сама
// кнопка «Mapa», а дотики скасовувались. Тому на екранах гри щипок вимкнено (--kl-touch у global.css), а в Strefa rodzica він є: дорослому може
// бути дрібно. Тут — третій випадок: екран уже збільшено (вийшли звідти, не зменшивши). Позначаємо це, і щипок працює, доки не повернуть як було.

type View = Pick<VisualViewport, 'scale' | 'addEventListener'>;

/** Викликається один раз при старті (main.tsx). */
export function installPinchGuard(view: View | null = window.visualViewport, root: Pick<Element, 'toggleAttribute'> = document.documentElement): void {
  if (!view) return;
  const mark = (): void => void root.toggleAttribute('data-zoomed', view.scale > 1.01);
  view.addEventListener('resize', mark);
  mark();
}
