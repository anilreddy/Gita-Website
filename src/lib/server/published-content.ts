import type { DailyWisdomSelection, SearchResult } from "$lib/content/models";
import {
  gitaApi,
  type ApiChapter,
  type ApiLanguageCompleteness,
  type ApiPublishedChapterTranslation,
  type ApiPublishedExplanation,
  type ApiPublishedTranslation,
  type ApiPublishedWordMeaningSet,
  type ApiVerse,
} from "$lib/services/api";
import { translate } from "$lib/i18n/messages";
import { SUPPORTED_LOCALES, type Locale } from "$lib/types/locale";
import { apiInternalURL, type RuntimeBindings } from "./runtime-env";
import { isCanonicalDailyDate, normalizePublishedDailyDate } from './daily-date';

/** Only attempt server-side content fetches when a backend is configured. */
function backendConfigured(bindings?: RuntimeBindings): boolean {
  return Boolean(apiInternalURL(bindings));
}

export async function fetchPublishedDailyWisdom(
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
  date?: string,
): Promise<DailyWisdomSelection | null> {
  try {
    if (date && !isCanonicalDailyDate(date)) return null;
    if (!backendConfigured(bindings)) return null;
    const selection = await gitaApi.dailyWisdom(locale, fetcher, date);
    const selectionDate = normalizePublishedDailyDate(selection?.date);
    if (!isValidDailyWisdomSelection(selection, locale) || !selectionDate || (date && selectionDate !== date)) return null;
    return { ...selection, date: selectionDate };
  } catch {
    // Daily wisdom is optional content. API, parsing, and runtime failures must
    // degrade to the page's reviewed-content empty state, never reject the load.
    return null;
  }
}

function isValidDailyWisdomSelection(
  value: DailyWisdomSelection,
  locale: Locale,
): boolean {
  if (!value || typeof value !== "object" || value.language !== locale) return false;
  const date = normalizePublishedDailyDate(value.date);
  return (
    date !== null &&
    Number.isInteger(value.reference?.chapter) &&
    value.reference.chapter >= 1 &&
    value.reference.chapter <= 18 &&
    Number.isInteger(value.reference?.verse) &&
    value.reference.verse >= 1 &&
    value.reference.verse <= 100 &&
    typeof value.sanskrit === "string" &&
    (typeof value.transliteration === "string" || value.transliteration === null) &&
    typeof value.translation === "string" &&
    typeof value.source === "string" &&
    typeof value.explanation === "string" &&
    typeof value.reflection === "string"
  );
}

export async function fetchPublishedChapter(
  number: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiChapter | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const chapter = await gitaApi.chapter(number, locale, fetcher);
    return chapter.number === number ? chapter : null;
  } catch {
    return null;
  }
}

export async function fetchPublishedChapterVerses(
  number: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiVerse[]> {
  if (!backendConfigured(bindings)) return [];
  try {
    const response = await gitaApi.chapterVerses(number, locale, fetcher);
    return response.items.filter(
      (verse) => verse.chapter === number && verse.language === locale,
    );
  } catch {
    return [];
  }
}

export async function fetchPublishedVerse(
  chapter: number,
  verse: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiVerse | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const published = await gitaApi.verse(chapter, verse, locale, fetcher);
    if (
      published.chapter !== chapter ||
      published.verse !== verse ||
      published.language !== locale
    )
      return null;
    return {
      chapter: published.chapter,
      verse: published.verse,
      sanskrit: published.sanskrit,
      transliteration: published.transliteration,
      translation: null,
      language: published.language,
      source: null,
    };
  } catch {
    return null;
  }
}

export async function fetchPublishedTranslation(
  chapter: number,
  verse: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiPublishedTranslation | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const translation = await gitaApi.translation(
      chapter,
      verse,
      locale,
      fetcher,
    );
    return translation.chapter === chapter &&
      translation.verse === verse &&
      translation.language === locale
      ? translation
      : null;
  } catch {
    return null;
  }
}

export async function fetchPublishedWordMeanings(
  chapter: number,
  verse: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiPublishedWordMeaningSet | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const meanings = await gitaApi.wordMeanings(
      chapter,
      verse,
      locale,
      fetcher,
    );
    return meanings.chapter === chapter &&
      meanings.verse === verse &&
      meanings.language === locale
      ? meanings
      : null;
  } catch {
    return null;
  }
}

export async function fetchPublishedExplanation(
  chapter: number,
  verse: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiPublishedExplanation | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const explanation = await gitaApi.explanation(
      chapter,
      verse,
      locale,
      fetcher,
    );
    return explanation.chapter === chapter &&
      explanation.verse === verse &&
      explanation.language === locale
      ? explanation
      : null;
  } catch {
    return null;
  }
}

export async function fetchPublishedVerseTranslationLanguages(
  chapter: number,
  verse: number,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<Locale[]> {
  if (!backendConfigured(bindings)) return [];
  try {
    const response = await gitaApi.verseTranslations(chapter, verse, fetcher);
    const available = new Set(
      response.items
        .filter(
          (item) =>
            item.chapter === chapter &&
            item.verse === verse &&
            SUPPORTED_LOCALES.includes(item.language),
        )
        .map((item) => item.language),
    );
    return SUPPORTED_LOCALES.filter((language) => available.has(language));
  } catch {
    return [];
  }
}

export async function fetchPublishedChapterTranslation(
  number: number,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiPublishedChapterTranslation | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const translation = await gitaApi.chapterTranslation(
      number,
      locale,
      fetcher,
    );
    return translation.chapter === number && translation.language === locale
      ? translation
      : null;
  } catch {
    return null;
  }
}

export async function fetchLanguageCompleteness(
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<ApiLanguageCompleteness[] | null> {
  if (!backendConfigured(bindings)) return null;
  try {
    const response = await gitaApi.languageCompleteness(fetcher);
    const byLanguage = new Map(
      response.items.map((item) => [item.languageCode, item] as const),
    );
    return SUPPORTED_LOCALES.flatMap((language) => {
      const item = byLanguage.get(language);
      const hasCoherentCounts =
        item &&
        Number.isInteger(item.totalVerses) &&
        item.totalVerses > 0 &&
        Number.isInteger(item.publishedVerses) &&
        item.publishedVerses >= 0 &&
        item.publishedVerses <= item.totalVerses;
      const hasCoherentCoverage =
        item &&
        Number.isFinite(item.wordMeaningCoverage) &&
        item.wordMeaningCoverage >= 0 &&
        item.wordMeaningCoverage <= 100 &&
        Number.isFinite(item.explanationCoverage) &&
        item.explanationCoverage >= 0 &&
        item.explanationCoverage <= 100;
      const hasLocalizedNames =
        item &&
        typeof item.name === "string" &&
        item.name.trim().length > 0 &&
        typeof item.nativeName === "string" &&
        item.nativeName.trim().length > 0;
      return item &&
        item.languageCode === language &&
        hasCoherentCounts &&
        hasCoherentCoverage &&
        hasLocalizedNames
        ? [item]
        : [];
    });
  } catch {
    return null;
  }
}

export async function fetchPublishedSearchResults(
  query: string,
  locale: Locale,
  fetcher: typeof fetch,
  bindings?: RuntimeBindings,
): Promise<SearchResult[] | null> {
  if (!backendConfigured(bindings) || !query.trim()) return null;
  try {
    const response = await gitaApi.search(query, locale, fetcher);
    return response.items
      .filter((item) => item.href.startsWith(`/${locale}/`))
      .map((item) => ({
        type: item.type,
        title:
          item.type === "verse" && item.reference
            ? `${translate(locale, "search.reference")} ${item.reference}`
            : item.title,
        description:
          item.type === "verse"
            ? translate(locale, "wisdom.referenceNote")
            : item.type === "verse_explanation" && item.author
              ? `${translate(locale, "ui.author")}: ${item.author}`
              : item.description?.trim() ||
                translate(
                  locale,
                  item.type === "chapter"
                    ? "ui.summaryPending"
                    : "ui.contentUnavailable",
                ),
        href: item.href,
        reference: item.reference,
        titleLanguage:
          item.titleLanguage ??
          (item.type === "chapter" && locale !== "en" ? "sa" : locale),
        descriptionLanguage: item.descriptionLanguage ?? locale,
        translator: item.translator,
        author: item.author,
        source: item.source,
        license: item.license,
        contentPublished:
          item.type === "verse" ||
          item.type === "word_meaning" ||
          item.type === "verse_explanation",
      }));
  } catch {
    return null;
  }
}
