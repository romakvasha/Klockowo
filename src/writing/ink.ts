// Чим писати: фарба, цеглинки, крейда чи сліди лапок. Кожна «фарба» має свою дошку (WriteBoard.module.css) і свої кольори доріжки й крапок.
// Кольори малює canvas, а він не читає CSS-змінних, тож вони тут; контраст із дошкою — ink.test.ts.

export const INKS = ['paint', 'bricks', 'chalk', 'paws'] as const;
export type Ink = (typeof INKS)[number];

export const isInk = (v: unknown): v is Ink => (INKS as readonly unknown[]).includes(v);
/** Наступна за колом: кнопка «чим писати» перебирає всі чотири. */
export const nextInk = (ink: Ink): Ink => INKS[(INKS.indexOf(ink) + 1) % INKS.length]!;

export interface InkLook {
  /** Тло дошки (головний колір — для перевірки контрасту). */
  board: string;
  /** Готова доріжка: заливка й край. */
  form: string;
  rim: string;
  /** Крапки й стрілка початку. */
  dot: string;
  /** Бліда цифра-зразок. */
  pale: string;
}

export const INK_LOOK: Readonly<Record<Ink, InkLook>> = {
  paint: { board: '#FFFFFF', form: '#FFE0DD', rim: '#CC6F67', dot: '#D3302B', pale: '#F3B9B5' },
  bricks: { board: '#8ED46F', form: '#E4F8D9', rim: '#3F7F2C', dot: '#195C15', pale: '#F2FBEC' },
  chalk: { board: '#2B5B49', form: '#3D725F', rim: '#A9CFC0', dot: '#FFFFFF', pale: '#6E9C8B' },
  paws: { board: '#F6DFAE', form: '#EBCB88', rim: '#A2742B', dot: '#7A4E16', pale: '#D9B771' },
};

/** Цеглинки-«фарба»: колір, край, пупирець (ті самі, що в tokens.css --kl-brick-…). */
export const BRICKS: readonly (readonly [color: string, edge: string, stud: string])[] = [
  ['#E8352F', '#A81D1A', '#F49A97'], ['#FFCF1F', '#C99400', '#FFE78F'], ['#3FAE35', '#217A1C', '#9FD79A'],
  ['#1F7FE0', '#0F4FA3', '#8FBFF0'], ['#8B4FE0', '#5A2AA8', '#C5A7F0'], ['#FF8A1F', '#C25A00', '#FFC58F'],
];
