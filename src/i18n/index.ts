import { ru } from './ru';
import { en } from './en';

export const LANGS = ['ru', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'ru';

export type Dict = typeof ru;

const dicts: Record<Lang, Dict> = { ru, en };

export function t(lang: Lang): Dict {
  return dicts[lang];
}

export function otherLang(lang: Lang): Lang {
  return lang === 'ru' ? 'en' : 'ru';
}

// Параметр роута [...lang]: пустой для языка по умолчанию, иначе код языка.
export function langFromParams(params: { lang?: string | undefined }): Lang {
  const value = params.lang ?? '';
  for (const lang of LANGS) {
    if (lang === value) return lang;
  }
  return DEFAULT_LANG;
}

export function langParam(lang: Lang): string | undefined {
  if (lang === DEFAULT_LANG) return undefined;
  return lang;
}

// Для getStaticPaths страниц, которые есть на каждом языке.
export function langPaths() {
  return LANGS.map((lang) => ({
    params: { lang: langParam(lang) },
    props: { lang },
  }));
}

// localePath('en', '/blog/') → '/en/blog/', для русского путь без префикса.
export function localePath(lang: Lang, path = '/'): string {
  if (lang === DEFAULT_LANG) return path;
  if (path === '/') return `/${lang}/`;
  return `/${lang}${path}`;
}

// plural(3, ['запись', 'записи', 'записей']); для английского две формы.
export function plural(n: number, forms: readonly string[]): string {
  if (forms.length === 2) {
    return n === 1 ? forms[0] : forms[1];
  }

  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

// ru: 01-12-2026, en: 2026-12-01
export function fmtDate(d: Date, lang: Lang): string {
  if (lang === 'en') {
    return d.toISOString().slice(0, 10);
  }

  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${d.getUTCFullYear()}`;
}
