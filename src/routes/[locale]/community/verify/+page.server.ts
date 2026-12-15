import type { PageServerLoad } from './$types';
import type { Locale } from '$lib/types/locale';

export const load: PageServerLoad = ({ params, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  return { locale: params.locale as Locale };
};
