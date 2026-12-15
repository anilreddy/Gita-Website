export const SUPPORTED_LOCALES = ['en', 'te', 'hi', 'kn', 'ta', 'ml'] as const;
export const CONTENT_AVAILABLE_LOCALES = ['en', 'te', 'hi'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_NATIVE_NAMES: Record<Locale, string> = {
  en: 'English',
  te: 'తెలుగు',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
  ta: 'தமிழ்',
  ml: 'മലയാളം'
};

export function isLocale(value: string | undefined): value is Locale {
  return Boolean(value && SUPPORTED_LOCALES.includes(value as Locale));
}

export function localizePath(locale: Locale, path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const withoutLocale = normalized.replace(/^\/(en|te|hi|kn|ta|ml)(?=\/|$)/, '');
  return `/${locale}${withoutLocale || ''}`;
}

export function pathWithoutLocale(path: string): string {
  return path.replace(/^\/(en|te|hi|kn|ta|ml)(?=\/|$)/, '') || '/';
}
