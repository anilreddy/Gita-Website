import type { Handle } from '@sveltejs/kit/hooks';
import { isLocale } from '$lib/types/locale';

export const handle: Handle = async ({ event, resolve }) => {
  event.setHeaders({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-DNS-Prefetch-Control': 'off',
    ...(event.url.protocol === 'https:'
      ? { 'Strict-Transport-Security': 'max-age=31536000' }
      : {})
  });

  const locale = isLocale(event.params.locale) ? event.params.locale : 'en';
  return resolve(event, {
    transformPageChunk: ({ html }) =>
      html.replace(/<html\b([^>]*)>/i, (_tag, attributes: string) => {
        const withoutLang = attributes.replace(/\s+lang=(?:"[^"]*"|'[^']*')/i, '');
        return `<html${withoutLang} lang="${locale}">`;
      })
  });
};
