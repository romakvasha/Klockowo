// Числа словами назад у числа: «dwadzieścia trzy» → 23. Потрібно правилам голосу (templates*.ts): вони розбирають готове речення, а не дані завдання.

/** Одне правило мови: шаблон речення (id — як функція в lines.ts / stories.ts) і вираз на ключі речення (clips.ts: малі літери, без крапки в кінці). */
export interface Template {
  id: string;
  re: RegExp;
}

export interface NumberReader {
  /** Частина виразу: рівно одне число словами (0–100). */
  re: string;
  read(words: string): number;
}

/** Розбирач із пар «слова → число»; довші форми першими, щоб «dwadzieścia trzy» не прочиталось як «dwadzieścia». */
export function numberReader(forms: ReadonlyMap<string, number>): NumberReader {
  const words = [...forms.keys()].sort((a, b) => b.length - a.length);
  return {
    re: `(?:${words.join('|')})`,
    read(text) {
      const n = forms.get(text);
      if (n === undefined) throw new RangeError(`numberReader: «${text}» — не число`);
      return n;
    },
  };
}

/** Усі форми чисел 0–100: `word` — кожним родом, плюс окремі форми (знахідний «jedną»). */
export function numberForms(word: (n: number, gender: 'm' | 'f' | 'n') => string, extra: Readonly<Record<string, number>> = {}): Map<string, number> {
  const forms = new Map<string, number>();
  for (let n = 0; n <= 100; n++) for (const gender of ['m', 'f', 'n'] as const) forms.set(word(n, gender), n);
  for (const [words, n] of Object.entries(extra)) forms.set(words, n);
  return forms;
}

/** Вираз на ціле речення; `N` — число, `G` — число в родовому, `Q` — «число + предмет» (предмет — одне чи кілька слів). */
export function sentence(pattern: string, slots: { N: string; G: string }): RegExp {
  const body = pattern
    .replace(/\{N\}/g, `(${slots.N})`)
    .replace(/\{G\}/g, `(${slots.G})`)
    .replace(/\{Q\}/g, `(${slots.N}) (.+?)`)
    .replace(/\{W\}/g, '(.+?)');
  return new RegExp(`^${body}$`, 'u');
}
