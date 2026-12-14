import { browser } from '$app/env';
import { openDB, type IDBPDatabase } from 'idb';
import { writable } from 'svelte/store';

export interface SavedReference {
  id: string;
  chapter: number;
  verse: number;
  savedAt: number;
}

type BookmarkStore = IDBPDatabase<{ bookmarks: { key: string; value: SavedReference } }>;
let dbPromise: Promise<BookmarkStore> | undefined;

export const bookmarkEntries = writable<SavedReference[]>([]);
export const bookmarkStorageAvailable = writable(true);

function database(): Promise<BookmarkStore> {
  if (!browser) return Promise.reject(new Error('Bookmarks are available in the browser only.'));
  if (!dbPromise) {
    dbPromise = openDB('gita-local', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('bookmarks')) db.createObjectStore('bookmarks', { keyPath: 'id' });
      }
    });
  }
  return dbPromise;
}

export async function initializeBookmarks(): Promise<void> {
  if (!browser) return;
  try {
    const db = await database();
    const entries = await db.getAll('bookmarks');
    bookmarkEntries.set(entries.sort((a, b) => b.savedAt - a.savedAt));
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function toggleBookmark(chapter: number, verse: number): Promise<boolean> {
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
    const entry: SavedReference = { id, chapter, verse, savedAt: Date.now() };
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
