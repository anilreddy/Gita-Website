import { serverBindings } from "$lib/server/runtime-env";
import { error } from "@sveltejs/kit";
import { chapters, getChapter } from "$lib/data/chapters";
import type { Locale } from "$lib/types/locale";
import {
  fetchPublishedExplanation,
  fetchPublishedTranslation,
  fetchPublishedVerse,
  fetchPublishedVerseTranslationLanguages,
  fetchPublishedWordMeanings,
} from "$lib/server/published-content";
import { getProvisionalVerse } from "$lib/server/provisional-content";
import { getDraftSimpleExplanation } from "$lib/server/draft-explanations";
import { getDraftWordMeanings } from "$lib/server/draft-word-meanings";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  const chapterNumber = Number(params.chapter);
  const verseNumber = Number(params.verse);
  const chapter = Number.isInteger(chapterNumber)
    ? getChapter(chapterNumber)
    : undefined;
  if (
    !chapter ||
    !Number.isInteger(verseNumber) ||
    verseNumber < 1 ||
    verseNumber > chapter.verseCount
  ) {
    error(404, "Verse reference not found.");
  }

  const previous =
    verseNumber > 1
      ? { chapter: chapterNumber, verse: verseNumber - 1 }
      : chapterNumber > 1
        ? {
            chapter: chapterNumber - 1,
            verse: chapters[chapterNumber - 2].verseCount,
          }
        : null;
  const next =
    verseNumber < chapter.verseCount
      ? { chapter: chapterNumber, verse: verseNumber + 1 }
      : chapterNumber < 18
        ? { chapter: chapterNumber + 1, verse: 1 }
        : null;

  const locale = params.locale as Locale;
  const provisionalVerse = getProvisionalVerse(chapterNumber, verseNumber, locale);
  const draftSimpleExplanation = getDraftSimpleExplanation(chapterNumber, verseNumber, locale);
  const draftWordMeanings = getDraftWordMeanings(chapterNumber, verseNumber, locale);
  const [
    publishedVerse,
    publishedTranslation,
    publishedWordMeanings,
    publishedExplanation,
    translationLanguages,
  ] = await Promise.all([
    fetchPublishedVerse(
      chapterNumber,
      verseNumber,
      locale,
      fetch,
      serverBindings(platform),
    ),
    fetchPublishedTranslation(
      chapterNumber,
      verseNumber,
      locale,
      fetch,
      serverBindings(platform),
    ),
    fetchPublishedWordMeanings(
      chapterNumber,
      verseNumber,
      locale,
      fetch,
      serverBindings(platform),
    ),
    fetchPublishedExplanation(
      chapterNumber,
      verseNumber,
      locale,
      fetch,
      serverBindings(platform),
    ),
    fetchPublishedVerseTranslationLanguages(
      chapterNumber,
      verseNumber,
      fetch,
      serverBindings(platform),
    ),
  ]);
  return {
    chapter,
    verse: verseNumber,
    previous,
    next,
    publishedVerse,
    provisionalVerse,
    publishedTranslation,
    publishedWordMeanings,
    publishedExplanation,
    draftWordMeanings,
    draftSimpleExplanation,
    translationLanguages,
  };
};
