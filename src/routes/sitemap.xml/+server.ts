import { SITE_ORIGIN } from '$lib/utils/seo';
import { chapters } from '$lib/data/chapters';
import { scriptureReferences } from '$lib/data/scripture-references';
import { wisdomCategories, wisdomTopics } from '$lib/data/topics';
import { SUPPORTED_LOCALES } from '$lib/types/locale';
import type { RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = () => {
  const paths = new Set<string>();
  const versePaths = new Set<string>();
  for (const locale of SUPPORTED_LOCALES) {
    paths.add(`/${locale}`);
    paths.add(`/${locale}/gita`);
    paths.add(`/${locale}/wisdom`);
    paths.add(`/${locale}/learn`);
    paths.add(`/${locale}/about`);
    for (const chapter of chapters) paths.add(`/${locale}/gita/chapter-${chapter.number}`);
    for (const category of wisdomCategories) paths.add(`/${locale}/wisdom/category/${category.slug}`);
    for (const topic of wisdomTopics) paths.add(`/${locale}/wisdom/${topic.slug}`);
    // Verse URLs use the same /[locale]/gita/chapter-[chapter]/verse-[verse]
    // pattern as src/routes/[locale]/gita/chapter-[chapter]/verse-[verse]/.
    // scriptureReferences is the canonical 700-reference index, derived from
    // chapters' verse counts, so every reference maps to a real route and no
    // verse beyond a chapter's count is ever listed.
    for (const reference of scriptureReferences)
      versePaths.add(`/${locale}/gita/chapter-${reference.chapter}/verse-${reference.verse}`);
  }
  // No per-verse publication date reaches this handler (publishedAt lives in
  // the backend database), so lastmod is the sitemap generation date. A
  // per-verse publishedAt from the backend would be more accurate.
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = [...paths].map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`).join('\n');
  const verseUrls = [...versePaths]
    .map((path) => `  <url><loc>${SITE_ORIGIN}${path}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n${verseUrls}\n</urlset>`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
};
