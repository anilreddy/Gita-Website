import { serverBindings } from "$lib/server/runtime-env";
import { searchCatalog } from "$lib/services/search";
import { fetchPublishedSearchResults } from "$lib/server/published-content";
import { fetchWisdomCategories } from "$lib/server/wisdom-content";
import type { Locale } from "$lib/types/locale";
import { parseVerseReference } from "$lib/utils/references";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({
  url,
  params,
  fetch,
  platform,
}) => {
  const locale = params.locale as Locale;
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const localResults = searchCatalog(query, locale);
  const apiResults =
    query && !parseVerseReference(query)
      ? await fetchPublishedSearchResults(
          query,
          locale,
          fetch,
          serverBindings(platform),
        )
      : null;

  const categories = await fetchWisdomCategories(
    locale,
    fetch,
    serverBindings(platform),
  );
  return { query, results: apiResults ?? localResults, categories };
};
