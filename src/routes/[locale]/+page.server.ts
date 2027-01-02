import { serverBindings } from '$lib/server/runtime-env';
import type { PageServerLoad } from "./$types";
import type { Locale } from "$lib/types/locale";
import { fetchPublishedDailyWisdom } from "$lib/server/published-content";
import { fetchWisdomCategories } from "$lib/server/wisdom-content";
import { canonicalDailyDate } from '$lib/server/daily-date';

export const load: PageServerLoad = async ({
  fetch,
  params,
  platform,
  setHeaders,
  url,
}) => {
  if (
    [...url.searchParams.keys()].some(
      (key) =>
        /^amplifygen3_/.test(key) ||
        key === 'error' ||
        key === 'error_description',
    )
  ) {
    setHeaders({ 'cache-control': 'no-store' });
  }

  const locale = params.locale as Locale;
  const canonicalDate = canonicalDailyDate();
  const [dailyWisdom, wisdomCategories] = await Promise.all([
    fetchPublishedDailyWisdom(locale, fetch, serverBindings(platform), canonicalDate),
    fetchWisdomCategories(locale, fetch, serverBindings(platform)),
  ]);
  return { dailyWisdom, wisdomCategories, canonicalDate };
};
