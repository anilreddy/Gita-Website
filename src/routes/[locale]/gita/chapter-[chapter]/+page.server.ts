import { error } from '@sveltejs/kit';
import { chapters, getChapter } from '$lib/data/chapters';
import type { Locale } from '$lib/types/locale';
import { fetchPublishedChapter, fetchPublishedChapterVerses } from '$lib/server/published-content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, params }) => {
  const number = Number(params.chapter);
  const chapter = Number.isInteger(number) ? getChapter(number) : undefined;
  if (!chapter) error(404, 'Chapter not found.');

  const locale = params.locale as Locale;
  const [publishedChapter, publishedVerses] = await Promise.all([
    fetchPublishedChapter(number, locale, fetch),
    fetchPublishedChapterVerses(number, locale, fetch)
  ]);
  const displayChapter = publishedChapter ? {
    ...chapter,
    englishTitle: publishedChapter.englishTitle ?? chapter.englishTitle,
    summaryEn: locale === 'en' ? publishedChapter.summary ?? chapter.summaryEn : chapter.summaryEn
  } : chapter;

  return {
    chapter: displayChapter,
    publishedVerses,
    previousChapter: chapters.find((item) => item.number === number - 1) ?? null,
    nextChapter: chapters.find((item) => item.number === number + 1) ?? null
  };
};
