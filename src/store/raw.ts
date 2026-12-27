// Дрібні перевірки сирих даних (localStorage, файл імпорту): що завгодно → безпечне значення потрібного типу. Нічого не кидає виняток.
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
export const str = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);
export const isDay = (v: string): boolean => DAY.test(v);
export const day = (v: unknown): string | null => (typeof v === 'string' && isDay(v) ? v : null);

export function num(v: unknown, fallback: number, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
}

export const int = (v: unknown, fallback: number, min: number, max: number): number => Math.round(num(v, fallback, min, max));
