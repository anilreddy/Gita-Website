import { serverBindings } from "$lib/server/runtime-env";
import { fetchWisdomCategories } from "$lib/server/wisdom-content";
import type { Locale } from "$lib/types/locale";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, params, platform }) => ({
  categories: await fetchWisdomCategories(
    params.locale as Locale,
    fetch,
    serverBindings(platform),
  ),
});
