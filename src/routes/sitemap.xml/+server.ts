import { SITE_ORIGIN } from '$lib/utils/seo';
import { chapters } from '$lib/data/chapters';
import { wisdomCategories, wisdomTopics } from '$lib/data/topics';
import { SUPPORTED_LOCALES } from '$lib/types/locale';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = () => {
  const paths = new Set<string>();
  for (const locale of SUPPORTED_LOCALES) {
    paths.add(`/${locale}`);
    paths.add(`/${locale}/gita`);
    paths.add(`/${locale}/wisdom`);
    paths.add(`/${locale}/learn`);
    paths.add(`/${locale}/about`);
    for (const chapter of chapters) paths.add(`/${locale}/gita/chapter-${chapter.number}`);
    for (const category of wisdomCategories) paths.add(`/${locale}/wisdom/category/${category.slug}`);
    for (const topic of wisdomTopics) paths.add(`/${locale}/wisdom/${topic.slug}`);
  }
  const urls = [...paths].map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
};
