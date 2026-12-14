import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  clearReadingProgress,
  importReadingProgress,
  markChapterVisited,
  markVerseVisited,
  readChapters,
  recentlyViewed
} from './reading-progress';

describe('local reading journey', () => {
  beforeEach(() => clearReadingProgress());

  it('imports only valid chapter and recent-reference records', () => {
    const imported = importReadingProgress({
      schemaVersion: 1,
      readChapters: [1, 2, 2, 0, 19, '3'],
      recentlyViewed: [
        { chapter: 2, verse: 47, viewedAt: 10 },
        { chapter: 19, verse: 1, viewedAt: 11 },
        { chapter: 3, viewedAt: 12 }
      ]
    });
    expect(imported).toBe(true);
    expect(get(readChapters)).toEqual([1, 2]);
    expect(get(recentlyViewed)).toEqual([
      { chapter: 2, verse: 47, viewedAt: 10 },
      { chapter: 3, viewedAt: 12 }
    ]);
  });

  it('tracks visited chapters once and keeps recent references newest first', () => {
    markChapterVisited(4);
    markChapterVisited(4);
    markVerseVisited(4, 2);
    expect(get(readChapters)).toEqual([4]);
    expect(get(recentlyViewed).map(({ chapter, verse }) => [chapter, verse])).toEqual([[4, 2], [4, undefined]]);
  });

  it('rejects unsupported backup versions', () => {
    expect(importReadingProgress({ schemaVersion: 2, readChapters: [], recentlyViewed: [] })).toBe(false);
  });
});
