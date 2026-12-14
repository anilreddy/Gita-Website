import { describe, expect, it } from 'vitest';
import { searchCatalog } from './search';
import { parseVerseReference } from '../utils/references';

describe('reference-aware catalog search', () => {
  it('resolves a valid reference without manufacturing verse content', () => {
    const result = searchCatalog('2:47', 'te');
    expect(result).toHaveLength(1);
    expect(result[0].href).toBe('/te/gita/chapter-2/verse-47');
    expect(result[0].contentPublished).toBe(false);
    expect(result[0].description).toContain('సమీక్షించబడలేదు');
  });

  it('rejects verse references outside each chapter range', () => {
    expect(parseVerseReference('18:79')).toBeNull();
    expect(parseVerseReference('19:1')).toBeNull();
    expect(parseVerseReference('2.47')).toEqual({ chapter: 2, verse: 47 });
  });

  it('searches taxonomy labels only in English and never treats them as published editorial content', () => {
    const english = searchCatalog('meditation', 'en');
    expect(english.some((item) => item.type === 'topic' && item.href === '/en/wisdom/peace-and-meditation')).toBe(true);
    expect(english.find((item) => item.type === 'topic')).toMatchObject({ contentPublished: false, titleLanguage: 'en' });
    expect(searchCatalog('meditation', 'hi')).toEqual([]);

    const category = searchCatalog('relationships and care', 'en');
    expect(category.some((item) => item.type === 'category' && item.href === '/en/wisdom/category/relationships-and-care')).toBe(true);
  });

  it('returns no results for an empty or unrelated query', () => {
    expect(searchCatalog('', 'en')).toEqual([]);
    expect(searchCatalog('zzzz-no-match', 'en')).toEqual([]);
  });
});
