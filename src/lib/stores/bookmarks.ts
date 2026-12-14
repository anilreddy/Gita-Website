import { browser } from '$app/env';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { writable } from 'svelte/store';

export interface SavedReference {
  id: string;
  chapter: number;
  verse: number;
  savedAt: number;
  collectionIds: string[];
  labels: string[];
  note?: string;
}

export interface BookmarkCollection {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface PrivateVerseNote {
  id: string;
  chapter: number;
  verse: number;
  body: string;
  createdAt: number;
  updatedAt: number;
}

interface GitaLocalDatabase extends DBSchema {
  bookmarks: { key: string; value: SavedReference };
  collections: { key: string; value: BookmarkCollection };
  notes: { key: string; value: PrivateVerseNote };
}

export interface PersonalDataExport {
  schemaVersion: 1;
  exportedAt: string;
  bookmarks: SavedReference[];
  collections: BookmarkCollection[];
  notes: PrivateVerseNote[];
}

type BookmarkDatabase = IDBPDatabase<GitaLocalDatabase>;
let dbPromise: Promise<BookmarkDatabase> | undefined;

export const bookmarkEntries = writable<SavedReference[]>([]);
export const bookmarkCollections = writable<BookmarkCollection[]>([]);
export const privateVerseNotes = writable<PrivateVerseNote[]>([]);
export const bookmarkStorageAvailable = writable(true);

function database(): Promise<BookmarkDatabase> {
  if (!browser) return Promise.reject(new Error('Personal reading data is available in the browser only.'));
  if (!dbPromise) {
    dbPromise = openDB<GitaLocalDatabase>('gita-local', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('bookmarks')) {
          db.createObjectStore('bookmarks', { keyPath: 'id' });
        }
        // Version 1 bookmark rows are normalized lazily when read. This avoids
        // awaiting IDB requests inside the versionchange transaction.
        if (!db.objectStoreNames.contains('collections')) {
          db.createObjectStore('collections', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' });
        }
      }
    });
  }
  return dbPromise;
}

function normalizeBookmark(item: SavedReference): SavedReference {
  return {
    ...item,
    collectionIds: Array.isArray(item.collectionIds) ? item.collectionIds : [],
    labels: Array.isArray(item.labels) ? item.labels : []
  };
}

export async function initializeBookmarks(): Promise<void> {
  if (!browser) return;
  try {
    const db = await database();
    const [storedBookmarks, collections, notes] = await Promise.all([
      db.getAll('bookmarks'), db.getAll('collections'), db.getAll('notes')
    ]);
    const bookmarks = storedBookmarks.map(normalizeBookmark);
    bookmarkEntries.set(bookmarks.sort((a, b) => b.savedAt - a.savedAt));
    bookmarkCollections.set(collections.sort((a, b) => a.name.localeCompare(b.name)));
    privateVerseNotes.set(notes.sort((a, b) => b.updatedAt - a.updatedAt));
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function toggleBookmark(chapter: number, verse: number): Promise<boolean> {
  if (!isValidReference(chapter, verse)) return false;
  const id = `${chapter}:${verse}`;
  try {
    const db = await database();
    const existing = await db.get('bookmarks', id);
    if (existing) {
      await db.delete('bookmarks', id);
      bookmarkEntries.update((items) => items.filter((item) => item.id !== id));
      bookmarkStorageAvailable.set(true);
      return false;
    }
    const entry: SavedReference = {
      id, chapter, verse, savedAt: Date.now(), collectionIds: [], labels: []
    };
    await db.put('bookmarks', entry);
    bookmarkEntries.update((items) => [entry, ...items.filter((item) => item.id !== id)]);
    bookmarkStorageAvailable.set(true);
    return true;
  } catch {
    bookmarkStorageAvailable.set(false);
    return false;
  }
}

export async function removeBookmark(id: string): Promise<void> {
  try {
    const db = await database();
    await db.delete('bookmarks', id);
    bookmarkEntries.update((items) => items.filter((item) => item.id !== id));
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function updateBookmarkDetails(
  id: string,
  details: Pick<SavedReference, 'collectionIds' | 'labels' | 'note'>
): Promise<void> {
  try {
    const db = await database();
    const current = await db.get('bookmarks', id);
    if (!current) return;
    const updated = {
      ...normalizeBookmark(current),
      collectionIds: [...new Set(details.collectionIds.filter(Boolean))],
      labels: [...new Set(details.labels.map((label) => label.trim()).filter(Boolean))].slice(0, 20),
      note: details.note?.trim().slice(0, 2000) || undefined
    };
    await db.put('bookmarks', updated);
    bookmarkEntries.update((items) => items.map((item) => item.id === id ? updated : item));
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function saveCollection(name: string, id?: string): Promise<BookmarkCollection | null> {
  const normalized = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!normalized) return null;
  try {
    const db = await database();
    const now = Date.now();
    const collection: BookmarkCollection = {
      id: id ?? createId(), name: normalized,
      createdAt: now, updatedAt: now
    };
    if (id) {
      const existing = await db.get('collections', id);
      if (!existing) return null;
      collection.createdAt = existing.createdAt;
    }
    await db.put('collections', collection);
    bookmarkCollections.update((items) => [...items.filter((item) => item.id !== collection.id), collection].sort((a, b) => a.name.localeCompare(b.name)));
    return collection;
  } catch {
    bookmarkStorageAvailable.set(false);
    return null;
  }
}

export async function deleteCollection(id: string): Promise<void> {
  try {
    const db = await database();
    const tx = db.transaction(['collections', 'bookmarks'], 'readwrite');
    await tx.objectStore('collections').delete(id);
    const store = tx.objectStore('bookmarks');
    const items = await store.getAll();
    await Promise.all(items.filter((item) => normalizeBookmark(item).collectionIds.includes(id)).map((item) => {
      const normalized = normalizeBookmark(item);
      return store.put({ ...normalized, collectionIds: normalized.collectionIds.filter((value) => value !== id) });
    }));
    await tx.done;
    bookmarkCollections.update((items) => items.filter((item) => item.id !== id));
    bookmarkEntries.update((items) => items.map((item) => ({
      ...normalizeBookmark(item), collectionIds: normalizeBookmark(item).collectionIds.filter((value) => value !== id)
    })));
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function savePrivateNote(chapter: number, verse: number, body: string): Promise<PrivateVerseNote | null> {
  if (!isValidReference(chapter, verse)) return null;
  const normalized = body.trim().slice(0, 10000);
  const id = `${chapter}:${verse}`;
  try {
    const db = await database();
    const existing = await db.get('notes', id);
    if (!normalized) {
      await db.delete('notes', id);
      privateVerseNotes.update((items) => items.filter((item) => item.id !== id));
      return null;
    }
    const now = Date.now();
    const note: PrivateVerseNote = {
      id, chapter, verse, body: normalized,
      createdAt: existing?.createdAt ?? now, updatedAt: now
    };
    await db.put('notes', note);
    privateVerseNotes.update((items) => [note, ...items.filter((item) => item.id !== id)]);
    return note;
  } catch {
    bookmarkStorageAvailable.set(false);
    return null;
  }
}

export async function exportPersonalData(): Promise<PersonalDataExport> {
  const db = await database();
  const [storedBookmarks, collections, notes] = await Promise.all([
    db.getAll('bookmarks'), db.getAll('collections'), db.getAll('notes')
  ]);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    bookmarks: storedBookmarks.map(normalizeBookmark),
    collections,
    notes
  };
}

export async function importPersonalData(input: unknown): Promise<{ imported: number; skipped: number }> {
  const payload = parsePersonalDataExport(input);
  if (!payload) throw new Error('The selected file is not a valid GITA personal-data export.');
  const db = await database();
  const tx = db.transaction(['bookmarks', 'collections', 'notes'], 'readwrite');
  let imported = 0;
  let skipped = 0;
  for (const item of payload.collections) {
    if (!isValidCollection(item)) { skipped++; continue; }
    await tx.objectStore('collections').put(item); imported++;
  }
  for (const item of payload.bookmarks) {
    if (!isValidBookmark(item)) { skipped++; continue; }
    await tx.objectStore('bookmarks').put({
      ...item, collectionIds: item.collectionIds.filter((id) => payload.collections.some((collection) => collection.id === id))
    });
    imported++;
  }
  for (const item of payload.notes) {
    if (!isValidNote(item)) { skipped++; continue; }
    await tx.objectStore('notes').put(item); imported++;
  }
  await tx.done;
  await initializeBookmarks();
  return { imported, skipped };
}

export async function deleteAllPersonalData(): Promise<void> {
  const db = await database();
  const tx = db.transaction(['bookmarks', 'collections', 'notes'], 'readwrite');
  await Promise.all([
    tx.objectStore('bookmarks').clear(),
    tx.objectStore('collections').clear(),
    tx.objectStore('notes').clear()
  ]);
  await tx.done;
  bookmarkEntries.set([]);
  bookmarkCollections.set([]);
  privateVerseNotes.set([]);
}

export function parsePersonalDataExport(value: unknown): PersonalDataExport | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Partial<PersonalDataExport>;
  if (data.schemaVersion !== 1 || !Array.isArray(data.bookmarks) ||
      !Array.isArray(data.collections) || !Array.isArray(data.notes)) return null;
  return {
    schemaVersion: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    bookmarks: data.bookmarks.filter(isValidBookmark),
    collections: data.collections.filter(isValidCollection),
    notes: data.notes.filter(isValidNote)
  };
}

function isValidReference(chapter: number, verse: number): boolean {
  return Number.isInteger(chapter) && chapter >= 1 && chapter <= 18 &&
    Number.isInteger(verse) && verse >= 1 && verse <= 100;
}

function isValidBookmark(value: unknown): value is SavedReference {
  if (!value || typeof value !== 'object') return false;
  const item = value as SavedReference;
  return typeof item.id === 'string' && isValidReference(item.chapter, item.verse) &&
    item.id === `${item.chapter}:${item.verse}` && Number.isFinite(item.savedAt) &&
    Array.isArray(item.collectionIds) && Array.isArray(item.labels) &&
    item.collectionIds.every((id) => typeof id === 'string') &&
    item.labels.every((label) => typeof label === 'string') &&
    (item.note === undefined || typeof item.note === 'string');
}

function isValidCollection(value: unknown): value is BookmarkCollection {
  if (!value || typeof value !== 'object') return false;
  const item = value as BookmarkCollection;
  return typeof item.id === 'string' && typeof item.name === 'string' &&
    item.name.trim().length > 0 && Number.isFinite(item.createdAt) && Number.isFinite(item.updatedAt);
}

function isValidNote(value: unknown): value is PrivateVerseNote {
  if (!value || typeof value !== 'object') return false;
  const item = value as PrivateVerseNote;
  return typeof item.id === 'string' && isValidReference(item.chapter, item.verse) &&
    item.id === `${item.chapter}:${item.verse}` && typeof item.body === 'string' &&
    item.body.length <= 10000 && Number.isFinite(item.createdAt) && Number.isFinite(item.updatedAt);
}

function createId(): string {
  return `collection-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
