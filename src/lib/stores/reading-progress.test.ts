import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  clearReadingProgress,
  importReadingProgress,
  inProgressChapters,
  markChapterComplete,
  markChapterVisited,
  markVerseAsRead,
  markVerseAsUnread,
  markVerseVisited,
  readChapters,
  readingProgress,
  recentlyViewed,
  reopenChapter,
  visitedChapters,
  readingSessions,
} from './reading-progress';

describe('local reading journey', () => {
  beforeEach(async () => {
    await clearReadingProgress();
  });

  it('imports valid legacy visits and recent-reference records without treating visits as reads', async () => {
    const imported = await importReadingProgress({
      schemaVersion: 1,
      readChapters: [1, 2, 2, 0, 19, '3'],
      recentlyViewed: [
        { chapter: 2, verse: 47, viewedAt: 10 },
        { chapter: 19, verse: 1, viewedAt: 11 },
        { chapter: 3, viewedAt: 12 }
      ]
    });
    expect(imported).toBe(true);
    expect(get(readChapters)).toEqual([]);
    expect(get(visitedChapters)).toEqual([1, 2]);
    expect(get(recentlyViewed)).toEqual([
      { chapter: 3, viewedAt: 12 },
      { chapter: 2, verse: 47, viewedAt: 10 }
    ]);
  });

  it('tracks visits once and keeps recent references newest first without marking them complete', async () => {
    await markChapterVisited(4);
    await markChapterVisited(4);
    await markVerseVisited(4, 2);

    expect(get(readChapters)).toEqual([]);
    expect(get(inProgressChapters)).toEqual([4]);
    expect(get(recentlyViewed).map(({ chapter, verse }) => [chapter, verse])).toEqual([
      [4, 2],
      [4, undefined]
    ]);
  });

  it('records verse reads and explicit chapter completion separately from opening a page', async () => {
    await markChapterVisited(2);
    await markVerseAsRead(2, 47);
    expect(get(readingProgress)).toMatchObject({
      completedChapters: [],
      completedVerses: ['2:47'],
      inProgressChapters: [2],
      totalVersesRead: 1
    });
    expect(get(readingSessions)).toHaveLength(1);

    await markVerseAsUnread(2, 47);
    expect(get(readingProgress).completedVerses).toEqual([]);
    expect(get(readingProgress).totalVersesRead).toBe(0);

    await markChapterComplete(2);
    expect(get(readChapters)).toEqual([2]);
    expect(get(inProgressChapters)).toEqual([]);
    await reopenChapter(2);
    expect(get(readChapters)).toEqual([]);
    expect(get(inProgressChapters)).toEqual([2]);
  });

  it('rejects unsupported backup versions', async () => {
    expect(await importReadingProgress({ schemaVersion: 2, readChapters: [], recentlyViewed: [] })).toBe(false);
  });
});
