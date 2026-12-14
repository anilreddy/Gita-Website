import { error } from '@sveltejs/kit';
import { isLocale } from '$lib/types/locale';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ params }) => {
  if (!isLocale(params.locale)) error(404, 'This language is not available.');
  return { locale: params.locale };
};
