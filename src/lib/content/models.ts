import type { Locale } from '$lib/types/locale';

export interface PublishedVerse {
  chapter: number;
  verse: number;
  sanskrit: string;
  transliteration: string;
  translation: string;
  language: Locale;
  source: string;
  status: 'published';
}

export interface SearchResult {
  type: 'chapter' | 'category' | 'topic' | 'verse' | 'word_meaning' | 'verse_explanation';
  title: string;
  description: string;
  href: string;
  reference?: string;
  titleLanguage?: string;
  descriptionLanguage?: string;
  translator?: string;
  author?: string;
  source?: string;
  license?: string;
  contentPublished: boolean;
}

export interface ContentManifest {
  schemaVersion: number;
  publishedVerses: number;
  publishedTranslations: Record<Locale, number>;
  downloadable: boolean;
}

export interface DailyWisdomSelection {
  date: string;
  reference: { chapter: number; verse: number };
  sanskrit: string;
  transliteration: string | null;
  translation: string;
  source: string;
  explanation: string;
  reflection: string;
  language: Locale;
}
