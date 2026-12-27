// Скільки допомоги дає дошка: від готової доріжки до порожньої дошки (задум власника: «спершу по готовій формі, а далі самому»).
// Місце в програмі (TaskSpec.write) каже, наскільки самостійно тут уже можна писати; що дитина вміє з кожною цифрою окремо — прогрес (store).

/** road — готова доріжка; dots — крапки, лінія своя; start — лише місце й напрям початку; alone — порожня дошка. */
export const WRITE_HELPS = ['road', 'dots', 'start', 'alone'] as const;
export type WriteHelp = (typeof WRITE_HELPS)[number];

/** Рівень цифри: 0 — ще не писали … 3 — пишеться без підказки. Він і каже, з якою допомогою писати її наступного разу. */
export type WriteLevel = 0 | 1 | 2 | 3;
export const MAX_WRITE_LEVEL = 3;

export const helpLevel = (help: WriteHelp): WriteLevel => WRITE_HELPS.indexOf(help) as WriteLevel;

const clamp = (n: number, min: number, max: number): WriteLevel => Math.min(max, Math.max(min, n)) as WriteLevel;

/** Допомога для цифри в цьому завданні: не самостійніше, ніж дозволяє місце в програмі (`target`), і щонайбільше на крок легше. */
export function chooseHelp(level: WriteLevel, target: WriteHelp): WriteHelp {
  const top = helpLevel(target);
  return WRITE_HELPS[clamp(level, top - 1, top)]!;
}

/** Чи буде цифра з такою допомогою для дитини новою: тоді лапка спершу сама показує шлях. */
export const isNewStep = (level: WriteLevel, help: WriteHelp): boolean => level <= helpLevel(help);

/** Цифру дописано з допомогою `done` (вона могла зрости посеред завдання): наступного разу — на крок самостійніше.
 *  Довелося додати допомоги — рівень стає таким, з яким вийшло, плюс крок: спробує знову там, де не вдалося. */
export function levelAfter(level: WriteLevel, started: WriteHelp, done: WriteHelp): WriteLevel {
  const next = clamp(helpLevel(done) + 1, 0, MAX_WRITE_LEVEL);
  return done === started ? (Math.max(level, next) as WriteLevel) : next;
}

/** Не вийшло `misses` разів поспіль: порожня дошка → місце початку → крапки (по них цифра виходить завжди). */
export function moreHelp(help: WriteHelp, misses: number): WriteHelp {
  if (help === 'road' || help === 'dots') return help;
  return misses >= 2 ? 'dots' : 'start';
}
