import { describe, expect, it } from 'vitest';
import { parsePersonalDataExport } from './bookmarks';

describe('personal data export validation', () => {
  it('accepts a versioned local export and preserves supported private records', () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: '2026-12-14T00:00:00.000Z',
      bookmarks: [{ id: '2:47', chapter: 2, verse: 47, savedAt: 1, collectionIds: [], labels: ['karma'] }],
      collections: [{ id: 'work', name: 'Work', createdAt: 1, updatedAt: 2 }],
      notes: [{ id: '2:47', chapter: 2, verse: 47, body: 'Reflect', createdAt: 1, updatedAt: 2 }]
    };
    expect(parsePersonalDataExport(payload)).toEqual(payload);
  });

  it('rejects unsupported schema versions and malformed top-level payloads', () => {
    expect(parsePersonalDataExport({ schemaVersion: 2, bookmarks: [], collections: [], notes: [] })).toBeNull();
    expect(parsePersonalDataExport([])).toBeNull();
    expect(parsePersonalDataExport(null)).toBeNull();
  });

  it('drops invalid references rather than importing malformed personal data', () => {
    const result = parsePersonalDataExport({
      schemaVersion: 1,
      bookmarks: [{ id: '19:1', chapter: 19, verse: 1, savedAt: 1, collectionIds: [], labels: [] }],
      collections: [],
      notes: []
    });
    expect(result?.bookmarks).toEqual([]);
  });
});
