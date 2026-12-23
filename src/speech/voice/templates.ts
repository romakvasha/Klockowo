// Який це шаблон: речення (ключ із clips.ts) → правило мови й частини, що збіглися. Сталі репліки без чисел і предметів шаблону не мають — null.
import type { Lang } from '../langCode';
import type { Template } from './numberReader';
import { PL_TEMPLATES } from './templatesPl';
import { UK_TEMPLATES_BY_SENTENCE } from './templatesUk';

const TEMPLATES: Partial<Record<Lang, readonly Template[]>> = { pl: PL_TEMPLATES, uk: UK_TEMPLATES_BY_SENTENCE };

export interface TemplateMatch {
  id: string;
  match: RegExpMatchArray;
}

export function templateOf(lang: Lang, key: string): TemplateMatch | null {
  for (const { id, re } of TEMPLATES[lang] ?? []) {
    const match = key.match(re);
    if (match) return { id, match };
  }
  return null;
}
