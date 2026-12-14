import type { Handle } from '@sveltejs/kit/hooks';
import { isLocale } from '$lib/types/locale';

export const handle: Handle = async ({ event, resolve }) => {
  const locale = isLocale(event.params.locale) ? event.params.locale : 'en';
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace(/<html\b([^>]*)>/i, (_tag, attributes: string) => {
      const withoutLang = attributes.replace(/\s+lang=(?:"[^"]*"|'[^']*')/i, '');
      return `<html${withoutLang} lang="${locale}">`;
    })
  });
};
