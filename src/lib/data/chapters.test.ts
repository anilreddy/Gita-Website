import { describe, expect, it } from 'vitest';
import { chapters, TOTAL_VERSES } from './chapters';
import { wisdomCategories, wisdomTopics } from './topics';

describe('curated Gita metadata', () => {
  it('contains 18 chapters and the conventional 700-verse total', () => {
    expect(chapters).toHaveLength(18);
    expect(chapters.map((chapter) => chapter.number)).toEqual(Array.from({ length: 18 }, (_, index) => index + 1));
    expect(TOTAL_VERSES).toBe(700);
  });

  it('defines eight categories and 24 stable topic labels without bundling verse mappings', () => {
    expect(wisdomCategories).toHaveLength(8);
    expect(wisdomTopics).toHaveLength(24);
    expect(new Set(wisdomCategories.map((category) => category.slug)).size).toBe(8);
    expect(new Set(wisdomTopics.map((topic) => topic.slug)).size).toBe(24);

    const categorySlugs = new Set(wisdomCategories.map((category) => category.slug));
    for (const topic of wisdomTopics) {
      expect(categorySlugs.has(topic.categorySlug)).toBe(true);
      expect('references' in topic).toBe(false);
      expect('descriptionEn' in topic).toBe(false);
    }
  });

  it('does not bundle verse text or translations as display-ready content', () => {
    expect(chapters.every((chapter) => !('verseText' in chapter) && !('translation' in chapter))).toBe(true);
  });
});
