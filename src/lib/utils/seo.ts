import { SUPPORTED_LOCALES, type Locale } from "$lib/types/locale";

export const SITE_ORIGIN = __SITE_ORIGIN__;

export function absoluteUrl(path: string): string {
  return new URL(
    path.startsWith("/") ? path : `/${path}`,
    `${SITE_ORIGIN}/`,
  ).toString();
}

export function localeAlternates(
  pathWithoutLocale: string,
): { locale: string; href: string }[] {
  return SUPPORTED_LOCALES.map((locale) => ({
    locale: locale === "en" ? "en" : `${locale}-IN`,
    href: absoluteUrl(
      `/${locale}${pathWithoutLocale === "/" ? "" : pathWithoutLocale}`,
    ),
  }));
}
