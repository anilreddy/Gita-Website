import type { ContentManifest, DailyWisdomSelection } from '$lib/content/models';
import type { Locale } from '$lib/types/locale';

export interface ApiLanguage {
  code: Locale;
  name: string;
  nativeName: string;
}

export interface ApiChapter {
  number: number;
  sanskritTitle: string;
  transliteration: string;
  englishTitle?: string | null;
  verseCount: number;
  summary?: string | null;
}

export interface ApiVerse {
  chapter: number;
  verse: number;
  sanskrit: string;
  transliteration?: string | null;
  translation?: string | null;
  language: Locale;
  source?: string | null;
}

export interface ApiSearchResult {
  type: 'chapter' | 'verse' | 'topic';
  title: string;
  description?: string;
  reference?: string;
  href: string;
}

export interface ApiList<T> {
  items: T[];
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, fetcher: typeof fetch = fetch): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`/api/v1/${path.replace(/^\//, '')}`, {
      headers: { accept: 'application/json' },
      credentials: 'same-origin'
    });
  } catch {
    throw new ApiError('The content service is not reachable.', 0, 'network_error');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = body as { error?: { code?: string; message?: string } } | null;
    throw new ApiError(payload?.error?.message ?? 'The request could not be completed.', response.status, payload?.error?.code ?? 'request_failed');
  }
  return body as T;
}

export const gitaApi = {
  languages: (fetcher?: typeof fetch) => request<ApiList<ApiLanguage>>('languages', fetcher),
  chapters: (locale: Locale, fetcher?: typeof fetch) => request<ApiList<ApiChapter>>(`chapters?locale=${encodeURIComponent(locale)}`, fetcher),
  chapter: (number: number, locale: Locale, fetcher?: typeof fetch) => request<ApiChapter>(`chapters/${number}?locale=${encodeURIComponent(locale)}`, fetcher),
  chapterVerses: (number: number, locale: Locale, fetcher?: typeof fetch) => request<ApiList<ApiVerse>>(`chapters/${number}/verses?locale=${encodeURIComponent(locale)}`, fetcher),
  verse: (chapter: number, verse: number, locale: Locale, fetcher?: typeof fetch) => request<ApiVerse>(`verses/${chapter}/${verse}?locale=${encodeURIComponent(locale)}`, fetcher),
  dailyWisdom: (locale: Locale, fetcher?: typeof fetch) => request<DailyWisdomSelection>(`daily-wisdom?locale=${encodeURIComponent(locale)}`, fetcher),
  search: (query: string, locale: Locale, fetcher?: typeof fetch) => request<ApiList<ApiSearchResult>>(`search?q=${encodeURIComponent(query)}&locale=${encodeURIComponent(locale)}`, fetcher),
  manifest: (fetcher?: typeof fetch) => request<ContentManifest>('content/manifest', fetcher)
};
