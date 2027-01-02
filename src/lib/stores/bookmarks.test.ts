import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  allBookmarkEntries,
  bookmarkEntries,
  deleteAllPersonalData,
  parsePersonalDataExport,
  personalNotes,
  privateVerseNotes,
  savePersonalNote,
  savePrivateNote,
  toggleBookmark,
  toggleEntityBookmark,
} from './bookmarks';

describe('personal data export validation', () => {
  it('normalizes a version-one local export into the current schema', () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: '2026-12-14T00:00:00.000Z',
      bookmarks: [{ id: '2:47', chapter: 2, verse: 47, savedAt: 1, collectionIds: [], labels: ['karma'] }],
      collections: [{ id: 'work', name: 'Work', createdAt: 1, updatedAt: 2 }],
      notes: [{ id: '2:47', chapter: 2, verse: 47, body: 'Reflect', createdAt: 1, updatedAt: 2 }]
    };
    const parsed = parsePersonalDataExport(payload);
    expect(parsed).toMatchObject({
      schemaVersion: 2,
      exportedAt: payload.exportedAt,
      bookmarks: [{
        id: '2:47', entityType: 'verse', entityId: '2:47', entityKey: 'verse:2:47',
        chapter: 2, verse: 47, savedAt: 1, collectionIds: [], labels: ['karma']
      }],
      collections: payload.collections,
      notes: [{
        id: '2:47', entityType: 'verse', entityId: '2:47', entityKey: 'verse:2:47',
        chapter: 2, verse: 47, body: 'Reflect', contentFormat: 'plain_text', version: 1,
        createdAt: 1, updatedAt: 2
      }],
      readingProgress: [],
      readingSessions: [],
      learningProgress: [],
      recentlyViewed: [],
      preferences: [],
      recordCount: 3,
      skippedCount: 0
    });
  });

  it('accepts current exports and rejects unsupported versions or malformed top-level payloads', () => {
    expect(parsePersonalDataExport({ schemaVersion: 2, bookmarks: [], collections: [], notes: [] }))
      .toMatchObject({ schemaVersion: 2, bookmarks: [], collections: [], notes: [] });
    expect(parsePersonalDataExport({ schemaVersion: 3, bookmarks: [], collections: [], notes: [] })).toBeNull();
    expect(parsePersonalDataExport([])).toBeNull();
    expect(parsePersonalDataExport(null)).toBeNull();
  });

  it('drops invalid references and reports skipped records', () => {
    const result = parsePersonalDataExport({
      schemaVersion: 1,
      bookmarks: [{ id: '19:1', chapter: 19, verse: 1, savedAt: 1, collectionIds: [], labels: [] }],
      collections: [],
      notes: []
    });
    expect(result?.bookmarks).toEqual([]);
    expect(result?.skippedCount).toBe(1);
  });
});

describe('repository-backed saved items and notes', () => {
  beforeEach(async () => {
    await deleteAllPersonalData();
  });

  it('supports generalized saved entities while preserving the verse-only compatibility store', async () => {
    await expect(toggleBookmark(2, 47)).resolves.toBe(true);
    await expect(toggleEntityBookmark('topic', 'karma-and-duty')).resolves.toBe(true);
    const all = get(allBookmarkEntries);
    expect(all).toHaveLength(2);
    expect(all.find((item) => item.entityType === 'topic')).toMatchObject({
      entityId: 'karma-and-duty', id: 'topic:karma-and-duty'
    });
    expect(all.find((item) => item.entityType === 'verse')).toMatchObject({
      entityId: '2:47', chapter: 2, verse: 47, id: '2:47'
    });
    expect(get(bookmarkEntries)).toMatchObject([
      { entityType: 'verse', chapter: 2, verse: 47, id: '2:47' },
    ]);

    await expect(toggleEntityBookmark('topic', 'karma-and-duty')).resolves.toBe(false);
    expect(get(allBookmarkEntries)).toHaveLength(1);
    expect(get(bookmarkEntries)).toHaveLength(1);
  });

  it('stores private notes for different entities and keeps the legacy verse-note view filtered', async () => {
    await savePrivateNote(2, 47, '  A private reflection.  ');
    await savePersonalNote('topic', 'karma-and-duty', 'A note on this topic.');
    expect(get(personalNotes)).toHaveLength(2);
    expect(get(privateVerseNotes)).toMatchObject([
      { entityType: 'verse', entityId: '2:47', chapter: 2, verse: 47, body: 'A private reflection.' },
    ]);
    expect(get(privateVerseNotes)).toHaveLength(1);

    await savePrivateNote(2, 47, '');
    expect(get(privateVerseNotes)).toEqual([]);
    expect(get(personalNotes)).toHaveLength(1);
  });
});
