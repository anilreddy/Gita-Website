import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { serverBindings } from '$lib/server/runtime-env';
import { fetchWisdomCategories } from '$lib/server/wisdom-content';
import type { Locale } from '$lib/types/locale';

const sections = new Set(['bookmarks', 'collections', 'notes', 'reading-progress', 'learning-paths']);

export const load: PageServerLoad = async ({ fetch, params, platform }) => {
  if (!sections.has(params.section)) error(404, 'My GITA section not found.');
  const locale = params.locale as Locale;
  const publishedTopics = params.section === 'learning-paths'
    ? (await fetchWisdomCategories(locale, fetch, serverBindings(platform)))
      .flatMap((category) => category.topics ?? [])
      .filter((topic) => topic.contentPublished && topic.language === locale && topic.references.length > 0)
    : [];
  return { section: params.section, publishedTopics };
};
