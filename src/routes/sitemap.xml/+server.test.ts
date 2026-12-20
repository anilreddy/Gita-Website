import { describe, expect, it } from 'vitest';
import { GET } from './+server';
import { SITE_ORIGIN } from '$lib/utils/seo';
import { chapters } from '$lib/data/chapters';
import { CANONICAL_REFERENCE_PROFILE, scriptureReferences } from '$lib/data/scripture-references';
import { wisdomCategories, wisdomTopics } from '$lib/data/topics';
import { SUPPORTED_LOCALES } from '$lib/types/locale';

async function sitemapText(): Promise<string> {
  const response = await GET({} as Parameters<typeof GET>[0]);
  expect(response.headers.get('content-type')).toContain('application/xml');
  return response.text();
}

describe('sitemap.xml', () => {
  it('lists all 700 verse references for every supported locale', async () => {
    expect(CANONICAL_REFERENCE_PROFILE.totalReferences).toBe(700);
    expect(scriptureReferences).toHaveLength(700);
    expect(chapters.reduce((sum, chapter) => sum + chapter.verseCount, 0)).toBe(700);

    const body = await sitemapText();
    // Match the locale too: the same chapter/verse path legitimately repeats
    // once per locale, so a locale-less match would (correctly) contain
    // duplicates and must not be used for the uniqueness check.
    const verseLocs = body.match(/\/[a-z]+\/gita\/chapter-\d+\/verse-\d+/g) ?? [];
    expect(verseLocs).toHaveLength(SUPPORTED_LOCALES.length * 700);

    for (const locale of SUPPORTED_LOCALES) {
      const localeVerseLocs = body.match(
        new RegExp(`/${locale}/gita/chapter-\\d+/verse-\\d+`, 'g')
      ) ?? [];
      expect(localeVerseLocs).toHaveLength(700);
      // Spot-check the first and last reference of the canon.
      expect(body).toContain(`${SITE_ORIGIN}/${locale}/gita/chapter-1/verse-1`);
      expect(body).toContain(`${SITE_ORIGIN}/${locale}/gita/chapter-18/verse-78`);
      expect(body).toContain(`${SITE_ORIGIN}/${locale}/gita/chapter-2/verse-47`);
    }

    // Every reference in the canonical index appears, with no duplicates.
    for (const reference of scriptureReferences) {
      expect(body).toContain(
        `${SITE_ORIGIN}/en/gita/chapter-${reference.chapter}/verse-${reference.verse}`
      );
    }
    expect(new Set(verseLocs).size).toBe(verseLocs.length);
  });

  it('gives every verse URL a lastmod date', async () => {
    const body = await sitemapText();
    const lastmods = body.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) ?? [];
    expect(lastmods).toHaveLength(SUPPORTED_LOCALES.length * 700);
    for (const lastmod of lastmods) {
      expect(Number.isNaN(Date.parse(lastmod.replace(/<\/?lastmod>/g, '')))).toBe(false);
    }
    expect(body).toContain(
      `<loc>${SITE_ORIGIN}/en/gita/chapter-2/verse-47</loc><lastmod>`
    );
  });

  it('keeps the existing chapter, category, and topic entries', async () => {
    const body = await sitemapText();
    for (const locale of SUPPORTED_LOCALES) {
      for (const staticPath of ['', '/gita', '/wisdom', '/learn', '/about']) {
        expect(body).toContain(`<loc>${SITE_ORIGIN}/${locale}${staticPath}</loc>`);
      }
      for (const chapter of chapters) {
        expect(body).toContain(
          `<loc>${SITE_ORIGIN}/${locale}/gita/chapter-${chapter.number}</loc>`
        );
      }
      for (const category of wisdomCategories) {
        expect(body).toContain(
          `<loc>${SITE_ORIGIN}/${locale}/wisdom/category/${category.slug}</loc>`
        );
      }
      for (const topic of wisdomTopics) {
        expect(body).toContain(`<loc>${SITE_ORIGIN}/${locale}/wisdom/${topic.slug}</loc>`);
      }
    }
    const totalUrls = (body.match(/<url>/g) ?? []).length;
    expect(totalUrls).toBe(
      SUPPORTED_LOCALES.length *
        (5 + chapters.length + wisdomCategories.length + wisdomTopics.length + 700)
    );
  });

  it('never lists a verse beyond its chapter count', async () => {
    const body = await sitemapText();
    // Chapter 1 has 47 verses, chapter 2 has 72, chapter 18 has 78.
    expect(body).not.toContain('/gita/chapter-1/verse-48');
    expect(body).not.toContain('/gita/chapter-2/verse-73');
    expect(body).not.toContain('/gita/chapter-18/verse-79');
    expect(body).not.toContain('/gita/chapter-19/verse-1');
  });
});
