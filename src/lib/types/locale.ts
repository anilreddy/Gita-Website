import { LANGUAGE_REGISTRY } from "$lib/data/language-registry";

export type LanguageConfig = (typeof LANGUAGE_REGISTRY)[number];
export type Locale = LanguageConfig["code"];
export type ContentAvailableLocale = Extract<
  LanguageConfig,
  { phase8DraftAudit: true }
>["code"];

export const SUPPORTED_LOCALES = Object.freeze(
  LANGUAGE_REGISTRY.map(({ code }) => code),
);
export const CONTENT_AVAILABLE_LOCALES = Object.freeze(
  LANGUAGE_REGISTRY.filter((language) => language.phase8DraftAudit).map(
    ({ code }) => code,
  ),
);
export const LOCALE_NATIVE_NAMES = Object.fromEntries(
  LANGUAGE_REGISTRY.map(({ code, nativeName }) => [code, nativeName]),
) as Record<Locale, string>;

const localePathPattern = new RegExp(
  `^/(${SUPPORTED_LOCALES.join("|")})(?=/|$)`,
);

export function isLocale(value: string | undefined): value is Locale {
  return Boolean(value && SUPPORTED_LOCALES.includes(value as Locale));
}

export function localizePath(locale: Locale, path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const withoutLocale = normalized.replace(localePathPattern, "");
  return `/${locale}${withoutLocale || ""}`;
}

export function pathWithoutLocale(path: string): string {
  return path.replace(localePathPattern, "") || "/";
}
