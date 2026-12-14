import { serverBindings } from "$lib/server/runtime-env";
import type { PageServerLoad } from "./$types";
import type { Locale } from "$lib/types/locale";
import { fetchPublishedDailyWisdom } from "$lib/server/published-content";

export const load: PageServerLoad = async ({ fetch, params, platform }) => ({
  dailyWisdom: await fetchPublishedDailyWisdom(
    params.locale as Locale,
    fetch,
    serverBindings(platform),
  ),
});
