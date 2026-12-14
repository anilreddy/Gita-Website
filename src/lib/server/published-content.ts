import type { DailyWisdomSelection, SearchResult } from '$lib/content/models';
import { gitaApi, type ApiChapter, type ApiVerse } from '$lib/services/api';
import { translate } from '$lib/i18n/messages';
import type { Locale } from '$lib/types/locale';

/** Only attempt server-side content fetches when a backend is configured. */
function backendConfigured(): boolean {
  return Boolean(process.env.API_INTERNAL_URL?.trim());
}

export async function fetchPublishedDailyWisdom(
  locale: Locale,
  fetcher: typeof fetch
): Promise<DailyWisdomSelection | null> {
  if (!backendConfigured()) return null;
  try {
    const selection = await gitaApi.dailyWisdom(locale, fetcher);
    if (selection.language !== locale) return null;
    return selection;
  } catch {
    return null;
  }
}

export async function fetchPublishedChapter(
  number: number,
  locale: Locale,
  fetcher: typeof fetch
): Promise<ApiChapter | null> {
  if (!backendConfigured()) return null;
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
  fetcher: typeof fetch
): Promise<ApiVerse[]> {
  if (!backendConfigured()) return [];
  try {
    const response = await gitaApi.chapterVerses(number, locale, fetcher);
    return response.items.filter((verse) => verse.chapter === number && verse.language === locale);
  } catch {
    return [];
  }
}

export async function fetchPublishedVerse(
  chapter: number,
  verse: number,
  locale: Locale,
  fetcher: typeof fetch
): Promise<ApiVerse | null> {
  if (!backendConfigured()) return null;
  try {
    const published = await gitaApi.verse(chapter, verse, locale, fetcher);
    if (published.chapter !== chapter || published.verse !== verse || published.language !== locale) return null;
    return published;
  } catch {
    return null;
  }
}

export async function fetchPublishedSearchResults(
  query: string,
  locale: Locale,
  fetcher: typeof fetch
): Promise<SearchResult[] | null> {
  if (!backendConfigured() || !query.trim()) return null;
  try {
    const response = await gitaApi.search(query, locale, fetcher);
    return response.items
      .filter((item) => item.href.startsWith(`/${locale}/`))
      .map((item) => ({
        type: item.type,
        title: item.type === 'verse' && item.reference
          ? `${translate(locale, 'search.reference')} ${item.reference}`
          : item.title,
        description: item.type === 'verse'
          ? translate(locale, 'wisdom.referenceNote')
          : item.description?.trim() || translate(locale, item.type === 'chapter' ? 'ui.summaryPending' : 'ui.contentUnavailable'),
        href: item.href,
        reference: item.reference,
        titleLanguage: item.type === 'chapter' && locale !== 'en' ? 'sa' : locale,
        descriptionLanguage: locale,
        contentPublished: item.type === 'verse'
      }));
  } catch {
    return null;
  }
}
