import type { PageServerLoad } from './$types';
import type { Locale } from '$lib/types/locale';
import { fetchPublishedDailyWisdom } from '$lib/server/published-content';

export const load: PageServerLoad = async ({ fetch, params }) => ({
  dailyWisdom: await fetchPublishedDailyWisdom(params.locale as Locale, fetch)
});
