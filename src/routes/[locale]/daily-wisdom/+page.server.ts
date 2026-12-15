import { serverBindings } from "$lib/server/runtime-env";
import type { PageServerLoad } from "./$types";
import type { Locale } from "$lib/types/locale";
import { fetchPublishedDailyWisdom } from "$lib/server/published-content";

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const load: PageServerLoad = async ({ fetch, params, platform, url }) => {
  const requestedDate = url.searchParams.get("date");
  const selectedDate = validDate(requestedDate) ? requestedDate : null;
  let dailyWisdom: Awaited<ReturnType<typeof fetchPublishedDailyWisdom>> = null;
  try {
    dailyWisdom = await fetchPublishedDailyWisdom(
      params.locale as Locale,
      fetch,
      serverBindings(platform),
      selectedDate ?? undefined,
    );
  } catch {
    // This page remains useful without a daily selection or backend service.
    dailyWisdom = null;
  }
  return { selectedDate, dailyWisdom };
};
