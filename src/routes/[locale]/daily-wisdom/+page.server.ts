import { serverBindings } from '$lib/server/runtime-env';
import type { PageServerLoad } from './$types';
import type { Locale } from '$lib/types/locale';
import { fetchPublishedDailyWisdom } from '$lib/server/published-content';
import { canonicalDailyDate, isCanonicalDailyDate } from '$lib/server/daily-date';

export const load: PageServerLoad = async ({ fetch, params, platform, url }) => {
  const requestedDate = url.searchParams.get('date');
  const selectedDate = isCanonicalDailyDate(requestedDate) ? requestedDate : canonicalDailyDate();
  let dailyWisdom: Awaited<ReturnType<typeof fetchPublishedDailyWisdom>> = null;
  try {
    dailyWisdom = await fetchPublishedDailyWisdom(
      params.locale as Locale,
      fetch,
      serverBindings(platform),
      selectedDate,
    );
  } catch {
    // This page remains useful without a daily selection or backend service.
    dailyWisdom = null;
  }
  return { selectedDate, dailyWisdom };
};
