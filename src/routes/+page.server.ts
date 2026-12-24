import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

const AMPLIFY_LANDING_PARAMS = new Set([
  'amplifygen3_code',
  'amplifygen3_resume',
  'amplifygen3_mode',
  'amplifygen3_challenge',
  'amplifygen3_return',
]);
const AUTH_ERROR_PARAMS = new Set(['error', 'error_description']);

export const load: PageServerLoad = ({ setHeaders, url }) => {
  setHeaders({ 'cache-control': 'no-store' });
  // Amplify's token-mode OAuth and email-link callbacks land at the site root
  // with a single-use code/resume handle plus a same-origin return path. Keep
  // only those SDK parameters across the existing locale redirect so the
  // browser client can exchange the callback before navigating onward.
  const callback = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (AMPLIFY_LANDING_PARAMS.has(key) || AUTH_ERROR_PARAMS.has(key)) {
      callback.append(key, value);
    }
  }
  const query = callback.size > 0 ? `?${callback.toString()}` : '';
  redirect(307, `/en${query}`);
};
