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

  it('searches editorial topic titles in the selected locale only', () => {
    const result = searchCatalog('शांति', 'hi');
    expect(result.some((item) => item.type === 'topic' && item.href === '/hi/wisdom/peace-and-meditation')).toBe(true);
    expect(result.some((item) => item.description.includes('Explore passages'))).toBe(false);
  });

  it('returns no results for an empty or unrelated query', () => {
    expect(searchCatalog('', 'en')).toEqual([]);
    expect(searchCatalog('zzzz-no-match', 'en')).toEqual([]);
  });
});
