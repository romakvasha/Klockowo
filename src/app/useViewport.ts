import { useEffect, useState } from 'react';

export interface Viewport {
  width: number;
  height: number;
}

const px = (value: string): number => Number.parseFloat(value) || 0;

/** Видима частина без вирізу й смуги жестів: body має відступи env(safe-area-inset-*) (global.css), тож екрани займають лише те, що всередині.
 *  Те саме в CSS — --kl-vw і --kl-vh (responsive.css). */
const read = (): Viewport => {
  const body = getComputedStyle(document.body);
  return {
    width: window.innerWidth - px(body.paddingLeft) - px(body.paddingRight),
    height: window.innerHeight - px(body.paddingTop) - px(body.paddingBottom),
  };
};

/** Розмір вікна, що оновлюється при зміні розміру й повороті (для екранів зі сценою фіксованої композиції, як Mapa przygody). */
export function useViewport(): Viewport {
  const [viewport, setViewport] = useState(read);
  useEffect(() => {
    const update = () => setViewport(read());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return viewport;
}
