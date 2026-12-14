import { error } from '@sveltejs/kit';
import { chapters, getChapter } from '$lib/data/chapters';
import type { Locale } from '$lib/types/locale';
import { fetchPublishedVerse } from '$lib/server/published-content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch, params }) => {
  const chapterNumber = Number(params.chapter);
  const verseNumber = Number(params.verse);
  const chapter = Number.isInteger(chapterNumber) ? getChapter(chapterNumber) : undefined;
  if (!chapter || !Number.isInteger(verseNumber) || verseNumber < 1 || verseNumber > chapter.verseCount) {
    error(404, 'Verse reference not found.');
  }

  const previous = verseNumber > 1
    ? { chapter: chapterNumber, verse: verseNumber - 1 }
    : chapterNumber > 1
      ? { chapter: chapterNumber - 1, verse: chapters[chapterNumber - 2].verseCount }
      : null;
  const next = verseNumber < chapter.verseCount
    ? { chapter: chapterNumber, verse: verseNumber + 1 }
    : chapterNumber < 18
      ? { chapter: chapterNumber + 1, verse: 1 }
      : null;

  const publishedVerse = await fetchPublishedVerse(chapterNumber, verseNumber, params.locale as Locale, fetch);
  return { chapter, verse: verseNumber, previous, next, publishedVerse };
};
