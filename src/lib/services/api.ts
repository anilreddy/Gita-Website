import type {
  ContentManifest,
  DailyWisdomSelection,
} from "$lib/content/models";
import type { Locale } from "$lib/types/locale";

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

export interface ApiContentSource {
  id: number;
  name: string;
  authors?: string[];
  publisher?: string;
  citation?: string;
  url?: string;
  license: string;
  licenseUrl?: string | null;
  attribution: string;
}

export interface ApiPublishedTranslation {
  contentId: string;
  chapter: number;
  verse: number;
  language: Locale;
  text: string;
  version: number;
  translator: string;
  isAiAssisted: boolean;
  licenseReference: string;
  source: ApiContentSource;
  publishedAt: string;
}

export interface ApiPublishedWordMeaning {
  wordOrder: number;
  sanskritWord: string;
  transliteration?: string;
  localizedMeaning: string;
  grammaticalNotes?: string;
  contextualNotes?: string;
}

export interface ApiPublishedWordMeaningSet {
  contentId: string;
  chapter: number;
  verse: number;
  language: Locale;
  version: number;
  isAiAssisted: boolean;
  items: ApiPublishedWordMeaning[];
  source?: ApiContentSource;
  attribution?: string;
  publishedAt: string;
}

export interface ApiPublishedExplanation {
  contentId: string;
  chapter: number;
  verse: number;
  language: Locale;
  text: string;
  interpretationType: string;
  version: number;
  author: string;
  isAiAssisted: boolean;
  source?: ApiContentSource;
  attribution?: string;
  publishedAt: string;
}

export interface ApiPublishedChapterTranslation {
  contentId: string;
  chapter: number;
  language: Locale;
  title?: string;
  summary: string;
  introduction?: string;
  keyConcepts: string[];
  learningObjectives: string[];
  version: number;
  isAiAssisted: boolean;
  source?: ApiContentSource;
  attribution?: string;
  publishedAt: string;
}

export interface ApiLanguageCompleteness {
  languageCode: Locale;
  name: string;
  nativeName: string;
  totalVerses: number;
  translatedVerses: number;
  reviewedVerses: number;
  approvedVerses: number;
  publishedVerses: number;
  pendingReviews: number;
  rejectedVerses: number;
  wordMeaningVerses: number;
  wordMeaningCoverage: number;
  explanationVerses: number;
  explanationCoverage: number;
  missingSourceRecords: number;
  licensingIssues: number;
  lastUpdated?: string;
}

export interface ApiSearchResult {
  type:
    | "chapter"
    | "verse"
    | "category"
    | "topic"
    | "word_meaning"
    | "verse_explanation";
  title: string;
  description?: string;
  reference?: string;
  href: string;
  language?: Locale;
  titleLanguage?: string;
  descriptionLanguage?: string;
  translator?: string;
  author?: string;
  source?: string;
  license?: string;
}

export interface ApiWisdomReference {
  chapter: number;
  verse: number;
  canonicalRevisionId: number;
  canonicalContentSha256: string;
  mappingRationale: string;
  sourceReference?: string;
  editionSlug: string;
  editionTitle: string;
  editionReference: string;
  editionUrl?: string;
  editionSourceRevision: string;
  sourceTitle: string;
  sourceCitation: string;
  sourceUrl: string;
  sourcePublisher: string;
  sourceLicense: string;
  sourceLicenseUrl?: string;
  sourceAttribution: string;
  scriptureVerifiedBy: string;
  scriptureVerifiedAt: string;
  scriptureVerificationMethod: string;
  scriptureVerificationEvidence: string;
  mappingReviewedBy: string;
  mappingReviewedAt: string;
}

export interface ApiWisdomTopic {
  slug: string;
  categorySlug: string;
  title?: string;
  titleLanguage?: string;
  summary?: string;
  body?: string;
  safetyNote?: string;
  interpretationType?:
    | "simple_explanation"
    | "contextual_note"
    | "traditional_commentary"
    | "practical_interpretation";
  author?: string;
  attribution?: string;
  source?: ApiContentSource;
  isAiAssisted?: boolean;
  language: Locale;
  contentPublished: boolean;
  contentStatus?: "provisional";
  isAiAssisted?: boolean;
  reflection?: string;
  references: ApiWisdomReference[];
}

export interface ApiWisdomCategory {
  slug: string;
  title?: string;
  titleLanguage?: string;
  description?: string;
  author?: string;
  attribution?: string;
  source?: ApiContentSource;
  isAiAssisted?: boolean;
  language: Locale;
  topicCount: number;
  publishedTopicCount: number;
  contentPublished: boolean;
  topics: ApiWisdomTopic[];
}

export interface ApiList<T> {
  items: T[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`/api/v1/${path.replace(/^\//, "")}`, {
      headers: { accept: "application/json" },
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(
      "The content service is not reachable.",
      0,
      "network_error",
    );
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = body as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      payload?.error?.message ?? "The request could not be completed.",
      response.status,
      payload?.error?.code ?? "request_failed",
    );
  }
  return body as T;
}

export const gitaApi = {
  languages: (fetcher?: typeof fetch) =>
    request<ApiList<ApiLanguage>>("languages", fetcher),
  languageCompleteness: (fetcher?: typeof fetch) =>
    request<ApiList<ApiLanguageCompleteness>>(
      "languages/completeness",
      fetcher,
    ),
  chapters: (locale: Locale, fetcher?: typeof fetch) =>
    request<ApiList<ApiChapter>>(
      `chapters?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  chapter: (number: number, locale: Locale, fetcher?: typeof fetch) =>
    request<ApiChapter>(
      `chapters/${number}?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  chapterTranslation: (
    number: number,
    locale: Locale,
    fetcher?: typeof fetch,
  ) =>
    request<ApiPublishedChapterTranslation>(
      `chapters/${number}/translations/${encodeURIComponent(locale)}`,
      fetcher,
    ),
  chapterVerses: (number: number, locale: Locale, fetcher?: typeof fetch) =>
    request<ApiList<ApiVerse>>(
      `chapters/${number}/verses?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  verse: (
    chapter: number,
    verse: number,
    locale: Locale,
    fetcher?: typeof fetch,
  ) =>
    request<ApiVerse>(
      `verses/${chapter}/${verse}?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  translation: (
    chapter: number,
    verse: number,
    locale: Locale,
    fetcher?: typeof fetch,
  ) =>
    request<ApiPublishedTranslation>(
      `chapters/${chapter}/verses/${verse}/translations/${encodeURIComponent(locale)}`,
      fetcher,
    ),
  verseTranslations: (chapter: number, verse: number, fetcher?: typeof fetch) =>
    request<ApiList<ApiPublishedTranslation>>(
      `chapters/${chapter}/verses/${verse}/translations`,
      fetcher,
    ),
  wordMeanings: (
    chapter: number,
    verse: number,
    locale: Locale,
    fetcher?: typeof fetch,
  ) =>
    request<ApiPublishedWordMeaningSet>(
      `chapters/${chapter}/verses/${verse}/word-meanings/${encodeURIComponent(locale)}`,
      fetcher,
    ),
  explanation: (
    chapter: number,
    verse: number,
    locale: Locale,
    fetcher?: typeof fetch,
  ) =>
    request<ApiPublishedExplanation>(
      `chapters/${chapter}/verses/${verse}/explanations/${encodeURIComponent(locale)}`,
      fetcher,
    ),
  dailyWisdom: (locale: Locale, fetcher?: typeof fetch, date?: string) =>
    request<DailyWisdomSelection>(
      `daily-wisdom?locale=${encodeURIComponent(locale)}${date ? `&date=${encodeURIComponent(date)}` : ''}`,
      fetcher,
    ),
  wisdomCategories: (locale: Locale, fetcher?: typeof fetch) =>
    request<ApiList<ApiWisdomCategory>>(
      `wisdom/categories?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  wisdomCategory: (slug: string, locale: Locale, fetcher?: typeof fetch) =>
    request<ApiWisdomCategory>(
      `wisdom/categories/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  wisdomTopics: (locale: Locale, fetcher?: typeof fetch) =>
    request<ApiList<ApiWisdomTopic>>(
      `wisdom/topics?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  wisdomTopic: (slug: string, locale: Locale, fetcher?: typeof fetch) =>
    request<ApiWisdomTopic>(
      `wisdom/topics/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  search: (query: string, locale: Locale, fetcher?: typeof fetch) =>
    request<ApiList<ApiSearchResult>>(
      `search?q=${encodeURIComponent(query)}&locale=${encodeURIComponent(locale)}`,
      fetcher,
    ),
  manifest: (fetcher?: typeof fetch) =>
    request<ContentManifest>("content/manifest", fetcher),
};
