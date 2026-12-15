import { serverBindings } from "$lib/server/runtime-env";
import { error } from "@sveltejs/kit";
import { chapters, getChapter } from "$lib/data/chapters";
import type { Locale } from "$lib/types/locale";
import {
  fetchPublishedChapterTranslation,
  fetchPublishedChapterVerses,
} from "$lib/server/published-content";
import { getProvisionalChapterVerses } from "$lib/server/provisional-content";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  const number = Number(params.chapter);
  const chapter = Number.isInteger(number) ? getChapter(number) : undefined;
  if (!chapter) error(404, "Chapter not found.");

  const locale = params.locale as Locale;
  const [chapterTranslation, publishedVerses] = await Promise.all([
    fetchPublishedChapterTranslation(
      number,
      locale,
      fetch,
      serverBindings(platform),
    ),
    fetchPublishedChapterVerses(
      number,
      locale,
      fetch,
      serverBindings(platform),
    ),
  ]);

  return {
    chapter,
    chapterTranslation,
    publishedVerses,
    provisionalVerses: getProvisionalChapterVerses(number, locale),
    previousChapter:
      chapters.find((item) => item.number === number - 1) ?? null,
    nextChapter: chapters.find((item) => item.number === number + 1) ?? null,
  };
};
