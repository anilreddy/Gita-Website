import { serverBindings } from "$lib/server/runtime-env";
import { fetchLanguageCompleteness } from "$lib/server/published-content";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, platform }) => ({
  languageCompleteness: await fetchLanguageCompleteness(
    fetch,
    serverBindings(platform),
  ),
});
