/** Останні `max` результатів — у пам'яті: повторне прохання відповідає одразу, найдавніший забувається (`drop`). Збій не запам'ятовуємо. */
export function keepRecent<T>(max: number, make: (key: string) => Promise<T>, drop: (value: T) => void = () => undefined): (key: string) => Promise<T> {
  const kept = new Map<string, Promise<T>>();
  return (key) => {
    let value = kept.get(key);
    if (value) kept.delete(key); // і знову в кінець: найдавніший — перший
    else {
      const fresh = make(key);
      fresh.catch(() => {
        if (kept.get(key) === fresh) kept.delete(key);
      });
      value = fresh;
    }
    kept.set(key, value);
    const oldest = kept.keys().next().value;
    if (kept.size > max && oldest !== undefined) {
      kept.get(oldest)?.then(drop, () => undefined);
      kept.delete(oldest);
    }
    return value;
  };
}
