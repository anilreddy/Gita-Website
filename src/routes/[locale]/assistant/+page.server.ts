import { error } from "@sveltejs/kit";
import { getChapterReferences } from "$lib/data/scripture-references";
import type { Locale } from "$lib/types/locale";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, url }) => {
  const locale = params.locale as Locale;
  const chapter = Number(url.searchParams.get("chapter"));
  const verse = Number(url.searchParams.get("verse"));
  const hasChapter = url.searchParams.has("chapter");
  const hasVerse = url.searchParams.has("verse");
  if (hasChapter !== hasVerse)
    error(400, "A verse context requires both chapter and verse.");

  let reference: { chapter: number; verse: number } | null = null;
  if (hasChapter && hasVerse) {
    if (
      !Number.isInteger(chapter) ||
      !Number.isInteger(verse) ||
      !getChapterReferences(chapter).some((item) => item.verse === verse)
    ) {
      error(404, "This verse reference is not available.");
    }
    reference = { chapter, verse };
  }
  return { reference };
};
