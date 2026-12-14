import { serverBindings } from '$lib/server/runtime-env';
import type { PageServerLoad } from "./$types";
import type { Locale } from "$lib/types/locale";
import { fetchPublishedDailyWisdom } from "$lib/server/published-content";
import { fetchWisdomCategories } from "$lib/server/wisdom-content";

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  const locale = params.locale as Locale;
  const [dailyWisdom, wisdomCategories] = await Promise.all([
    fetchPublishedDailyWisdom(locale, fetch, serverBindings(platform)),
    fetchWisdomCategories(locale, fetch, serverBindings(platform)),
  ]);
  return { dailyWisdom, wisdomCategories };
};
