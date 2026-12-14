import { serverBindings } from "$lib/server/runtime-env";
import { error } from "@sveltejs/kit";
import { fetchWisdomCategory } from "$lib/server/wisdom-content";
import type { Locale } from "$lib/types/locale";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  const category = await fetchWisdomCategory(
    params.category,
    params.locale as Locale,
    fetch,
    serverBindings(platform),
  );
  if (!category) error(404, "Wisdom category not found.");
  return { category };
};
