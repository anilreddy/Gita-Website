import { serverBindings } from "$lib/server/runtime-env";
import { error } from "@sveltejs/kit";
import { fetchWisdomTopic } from "$lib/server/wisdom-content";
import type { Locale } from "$lib/types/locale";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  const topic = await fetchWisdomTopic(
    params.topic,
    params.locale as Locale,
    fetch,
    serverBindings(platform),
  );
  if (!topic) error(404, "Wisdom topic not found.");
  return { topic };
};
