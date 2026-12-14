import { fetchLanguageCompleteness } from '$lib/server/published-content';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => ({
  languageCompleteness: await fetchLanguageCompleteness(fetch)
});
