import { SITE_ORIGIN } from '$lib/utils/seo';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = () => new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /settings\nDisallow: /bookmarks\nDisallow: /search\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`, {
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' }
});
