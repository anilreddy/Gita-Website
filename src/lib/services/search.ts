import { chapters, chapterDisplayTitle } from '$lib/data/chapters';
import { wisdomCategories, wisdomTopics } from '$lib/data/topics';
import { translate } from '$lib/i18n/messages';
import type { Locale } from '$lib/types/locale';
import type { SearchResult } from '$lib/content/models';
import { parseVerseReference } from '$lib/utils/references';

export function searchCatalog(query: string, locale: Locale): SearchResult[] {
  const clean = query.trim();
  if (!clean) return [];

  const reference = parseVerseReference(clean);
  if (reference) {
    return [{
      type: 'verse',
      title: `${translate(locale, 'search.reference')} ${reference.chapter}:${reference.verse}`,
      description: translate(locale, 'ui.contentPending'),
      href: `/${locale}/gita/chapter-${reference.chapter}/verse-${reference.verse}`,
      reference: `${reference.chapter}:${reference.verse}`,
      titleLanguage: locale,
      descriptionLanguage: locale,
      contentPublished: false
    }];
  }

  const normalized = clean.toLocaleLowerCase(locale);
  const chapterMatches = chapters.filter((chapter) => {
    const title = chapterDisplayTitle(chapter, locale).toLocaleLowerCase(locale);
    const transliteration = chapter.transliteration.toLocaleLowerCase(locale);
    const english = locale === 'en' ? `${chapter.englishTitle} ${chapter.summaryEn}`.toLocaleLowerCase(locale) : '';
    return title.includes(normalized) || transliteration.includes(normalized) || english.includes(normalized) || String(chapter.number) === clean;
  }).map((chapter) => ({
    type: 'chapter' as const,
    title: `${translate(locale, 'ui.chapter')} ${chapter.number} · ${chapterDisplayTitle(chapter, locale)}`,
    description: locale === 'en' ? chapter.summaryEn : translate(locale, 'ui.summaryPending'),
    href: `/${locale}/gita/chapter-${chapter.number}`,
    titleLanguage: locale === 'en' ? 'en' : 'sa',
    descriptionLanguage: locale,
    contentPublished: false
  }));

  const topicMatches = locale === 'en' ? wisdomTopics.filter((topic) => topic.titleEn.toLocaleLowerCase(locale).includes(normalized)).map((topic) => ({
    type: 'topic' as const,
    title: topic.titleEn,
    description: translate(locale, 'ui.contentUnavailable'),
    href: `/${locale}/wisdom/${topic.slug}`,
    titleLanguage: 'en',
    descriptionLanguage: locale,
    contentPublished: false
  })) : [];

  const categoryMatches = locale === 'en' ? wisdomCategories.filter((category) => category.titleEn.toLocaleLowerCase(locale).includes(normalized)).map((category) => ({
    type: 'category' as const,
    title: category.titleEn,
    description: translate(locale, 'ui.contentUnavailable'),
    href: `/${locale}/wisdom/category/${category.slug}`,
    titleLanguage: 'en',
    descriptionLanguage: locale,
    contentPublished: false
  })) : [];

  return [...topicMatches, ...categoryMatches, ...chapterMatches].slice(0, 12);
}
