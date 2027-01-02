import { browser } from '$app/env';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type PersonalEntityType = 'verse' | 'topic' | 'learning_path' | 'daily_wisdom';
export type RecentEntityType = 'chapter' | PersonalEntityType;

export interface PersonalBookmark {
  id: string;
  entityType: PersonalEntityType;
  entityId: string;
  entityKey: string;
  savedAt: number;
  collectionIds: string[];
  labels: string[];
  note?: string;
  chapter?: number;
  verse?: number;
}

export interface BookmarkCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
}

export interface PersonalNote {
  id: string;
  entityType: PersonalEntityType;
  entityId: string;
  entityKey: string;
  body: string;
  contentFormat: 'plain_text';
  version: number;
  createdAt: number;
  updatedAt: number;
  chapter?: number;
  verse?: number;
}

export interface RecentItem {
  id: string;
  entityType: RecentEntityType;
  entityId: string;
  viewedAt: number;
  chapter?: number;
  verse?: number;
}

export interface LocalReadingProgress {
  id: 'local';
  lastOpened: { chapter: number; verse?: number } | null;
  completedChapters: number[];
  completedVerses: string[];
  inProgressChapters: number[];
  lastOpenedAt: number | null;
  lastReadAt: number | null;
  totalVersesRead: number;
  /** Preserved during migration; old builds counted a page visit as a read. */
  legacyVisitedChapters: number[];
  updatedAt: number;
}

export interface ReadingSession {
  id: string;
  chapter: number;
  startedAt: number;
  endedAt: number;
  versesRead: string[];
}

export interface LearningPathProgress {
  id: string;
  pathId: string;
  currentStep: string | null;
  completedSteps: string[];
  status: 'active' | 'completed';
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface PersonalPreference {
  id: string;
  value: unknown;
  updatedAt: number;
}

export interface PersonalDataSnapshot {
  bookmarks: PersonalBookmark[];
  collections: BookmarkCollection[];
  notes: PersonalNote[];
  readingProgress: LocalReadingProgress[];
  readingSessions: ReadingSession[];
  learningProgress: LearningPathProgress[];
  recentlyViewed: RecentItem[];
  preferences: PersonalPreference[];
}

interface GitaLocalDatabase extends DBSchema {
  bookmarks: {
    key: string;
    value: PersonalBookmark | (Omit<PersonalBookmark, 'entityType' | 'entityId' | 'entityKey'> & Partial<Pick<PersonalBookmark, 'entityType' | 'entityId' | 'entityKey'>>);
    indexes: { entityKey: string; savedAt: number };
  };
  collections: { key: string; value: BookmarkCollection };
  notes: {
    key: string;
    value: PersonalNote | (Omit<PersonalNote, 'entityType' | 'entityId' | 'entityKey' | 'contentFormat' | 'version'> & Partial<Pick<PersonalNote, 'entityType' | 'entityId' | 'entityKey' | 'contentFormat' | 'version'>>);
    indexes: { entityKey: string; updatedAt: number };
  };
  readingProgress: { key: string; value: LocalReadingProgress };
  readingSessions: { key: string; value: ReadingSession };
  learningProgress: { key: string; value: LearningPathProgress; indexes: { pathId: string } };
  recentlyViewed: { key: string; value: RecentItem; indexes: { viewedAt: number } };
  preferences: { key: string; value: PersonalPreference };
}

export interface PersonalRepository {
  listBookmarks(): Promise<PersonalBookmark[]>;
  getBookmark(id: string): Promise<PersonalBookmark | undefined>;
  getBookmarkByEntity(entityType: PersonalEntityType, entityId: string): Promise<PersonalBookmark | undefined>;
  putBookmark(item: PersonalBookmark): Promise<void>;
  deleteBookmark(id: string): Promise<void>;
  updateBookmark(item: PersonalBookmark): Promise<void>;
  listCollections(): Promise<BookmarkCollection[]>;
  putCollection(item: BookmarkCollection): Promise<void>;
  deleteCollection(id: string): Promise<void>;
  listNotes(): Promise<PersonalNote[]>;
  getNote(entityType: PersonalEntityType, entityId: string): Promise<PersonalNote | undefined>;
  putNote(item: PersonalNote): Promise<void>;
  deleteNote(id: string): Promise<void>;
  getReadingProgress(): Promise<LocalReadingProgress>;
  recordChapterOpened(chapter: number): Promise<LocalReadingProgress>;
  recordVerseOpened(chapter: number, verse: number): Promise<LocalReadingProgress>;
  markVerseRead(chapter: number, verse: number): Promise<{ progress: LocalReadingProgress; session: ReadingSession }>;
  unmarkVerseRead(chapter: number, verse: number): Promise<LocalReadingProgress>;
  completeChapter(chapter: number): Promise<LocalReadingProgress>;
  reopenChapter(chapter: number): Promise<LocalReadingProgress>;
  listReadingSessions(): Promise<ReadingSession[]>;
  listLearningProgress(): Promise<LearningPathProgress[]>;
  putLearningProgress(item: LearningPathProgress): Promise<void>;
  clearLearningProgress(): Promise<void>;
  recordViewed(item: RecentItem): Promise<void>;
  listRecentlyViewed(): Promise<RecentItem[]>;
  clearRecentlyViewed(): Promise<void>;
  snapshot(): Promise<PersonalDataSnapshot>;
  importSnapshot(snapshot: PersonalDataSnapshot): Promise<void>;
  clearAll(): Promise<void>;
  clearReadingData(): Promise<void>;
}

const DATABASE_NAME = 'gita-local';
const DATABASE_VERSION = 3;
const RECENT_LIMIT = 30;
const SESSION_CONTINUITY_MS = 30 * 60 * 1000;

let databasePromise: Promise<IDBPDatabase<GitaLocalDatabase>> | undefined;

function defaultReadingProgress(): LocalReadingProgress {
  return {
    id: 'local',
    lastOpened: null,
    completedChapters: [],
    completedVerses: [],
    inProgressChapters: [],
    lastOpenedAt: null,
    lastReadAt: null,
    totalVersesRead: 0,
    legacyVisitedChapters: [],
    updatedAt: 0,
  };
}

function validChapter(chapter: number): boolean {
  return Number.isInteger(chapter) && chapter >= 1 && chapter <= 18;
}

function validVerse(chapter: number, verse: number): boolean {
  return validChapter(chapter) && Number.isInteger(verse) && verse >= 1 && verse <= 100;
}

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right);
}

function canonicalEntityKey(entityType: PersonalEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

function normalizeLegacyProgress(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return uniqueNumbers(value.filter((item): item is number => validChapter(item)));
}

function normalizeLegacyRecent(value: unknown): RecentItem[] {
  if (!Array.isArray(value)) return [];
  const result: RecentItem[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') continue;
    const item = candidate as { chapter?: unknown; verse?: unknown; viewedAt?: unknown };
    if (!validChapter(Number(item.chapter)) || !Number.isFinite(item.viewedAt)) continue;
    const chapter = Number(item.chapter);
    if (item.verse === undefined) {
      result.push({ id: `chapter:${chapter}`, entityType: 'chapter', entityId: String(chapter), chapter, viewedAt: Number(item.viewedAt) });
    } else if (validVerse(chapter, Number(item.verse))) {
      const verse = Number(item.verse);
      result.push({ id: `verse:${chapter}:${verse}`, entityType: 'verse', entityId: `${chapter}:${verse}`, chapter, verse, viewedAt: Number(item.viewedAt) });
    }
  }
  return result.sort((a, b) => b.viewedAt - a.viewedAt).slice(0, RECENT_LIMIT);
}

function isValidRecentItem(item: RecentItem): boolean {
  if (!item || typeof item.id !== 'string' || typeof item.entityId !== 'string' || !Number.isFinite(item.viewedAt)) return false;
  switch (item.entityType) {
    case 'chapter':
      return validChapter(Number(item.entityId)) && item.id === `chapter:${item.entityId}`;
    case 'verse':
      return Boolean(item.chapter && item.verse && validVerse(item.chapter, item.verse) && item.entityId === `${item.chapter}:${item.verse}` && item.id === `verse:${item.chapter}:${item.verse}`);
    case 'topic':
    case 'learning_path':
      return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.entityId) && item.id === `${item.entityType}:${item.entityId}`;
    case 'daily_wisdom': {
      const date = new Date(`${item.entityId}T00:00:00Z`);
      return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(item.entityId) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === item.entityId && item.id === `daily_wisdom:${item.entityId}`;
    }
  }
}

async function migrateLegacyLocalStorage(db: IDBPDatabase<GitaLocalDatabase>): Promise<void> {
  if (!browser) return;
  try {
    const marker = await db.get('preferences', 'migration:legacy-localstorage-v1');
    if (marker) return;
    const storedChapters = localStorage.getItem('gita.reading-progress');
    const storedRecent = localStorage.getItem('gita.recently-viewed');
    const oldChapters = storedChapters ? normalizeLegacyProgress(JSON.parse(storedChapters) as unknown) : [];
    const oldRecent = storedRecent ? normalizeLegacyRecent(JSON.parse(storedRecent) as unknown) : [];
    const tx = db.transaction(['readingProgress', 'recentlyViewed', 'preferences'], 'readwrite');
    const progressStore = tx.objectStore('readingProgress');
    const current = await progressStore.get('local');
    if (!current) {
      const recentPosition = oldRecent[0];
      const migrated = defaultReadingProgress();
      migrated.legacyVisitedChapters = oldChapters;
      migrated.lastOpened = recentPosition?.chapter
        ? { chapter: recentPosition.chapter, ...(recentPosition.verse ? { verse: recentPosition.verse } : {}) }
        : null;
      migrated.lastOpenedAt = recentPosition?.viewedAt ?? null;
      migrated.updatedAt = Date.now();
      await progressStore.put(migrated);
    }
    const recentStore = tx.objectStore('recentlyViewed');
    for (const item of oldRecent) {
      if (!(await recentStore.get(item.id))) await recentStore.put(item);
    }
    await tx.objectStore('preferences').put({ id: 'migration:legacy-localstorage-v1', value: true, updatedAt: Date.now() });
    await tx.done;
    // Original localStorage keys remain as a recovery source until the user clears local data.
  } catch {
    // Do not mark migration complete or delete legacy values when storage is blocked/corrupt.
  }
}

export async function openPersonalDatabase(): Promise<IDBPDatabase<GitaLocalDatabase>> {
  if (!browser) throw new Error('Personal data is available in a browser profile only.');
  if (!databasePromise) {
    databasePromise = openDB<GitaLocalDatabase>(DATABASE_NAME, DATABASE_VERSION, {
      upgrade(db, oldVersion, _newVersion, transaction) {
        const bookmarks = db.objectStoreNames.contains('bookmarks')
          ? transaction.objectStore('bookmarks')
          : db.createObjectStore('bookmarks', { keyPath: 'id' });
        if (!bookmarks.indexNames.contains('entityKey')) bookmarks.createIndex('entityKey', 'entityKey', { unique: true });
        if (!bookmarks.indexNames.contains('savedAt')) bookmarks.createIndex('savedAt', 'savedAt');

        if (!db.objectStoreNames.contains('collections')) db.createObjectStore('collections', { keyPath: 'id' });

        const notes = db.objectStoreNames.contains('notes')
          ? transaction.objectStore('notes')
          : db.createObjectStore('notes', { keyPath: 'id' });
        if (!notes.indexNames.contains('entityKey')) notes.createIndex('entityKey', 'entityKey', { unique: true });
        if (!notes.indexNames.contains('updatedAt')) notes.createIndex('updatedAt', 'updatedAt');

        if (!db.objectStoreNames.contains('readingProgress')) db.createObjectStore('readingProgress', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('readingSessions')) db.createObjectStore('readingSessions', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('learningProgress')) {
          const store = db.createObjectStore('learningProgress', { keyPath: 'id' });
          store.createIndex('pathId', 'pathId', { unique: true });
        } else {
          const store = transaction.objectStore('learningProgress');
          if (!store.indexNames.contains('pathId')) store.createIndex('pathId', 'pathId', { unique: true });
        }
        if (!db.objectStoreNames.contains('recentlyViewed')) {
          const store = db.createObjectStore('recentlyViewed', { keyPath: 'id' });
          store.createIndex('viewedAt', 'viewedAt');
        } else {
          const store = transaction.objectStore('recentlyViewed');
          if (!store.indexNames.contains('viewedAt')) store.createIndex('viewedAt', 'viewedAt');
        }
        if (!db.objectStoreNames.contains('preferences')) db.createObjectStore('preferences', { keyPath: 'id' });
        // Version 2 already contained bookmarks, collections and verse notes. Version 3 adds progress and journey stores.
        void oldVersion;
      },
    }).then(async (db) => {
      await migrateLegacyLocalStorage(db);
      return db;
    }).catch((error: unknown) => {
      databasePromise = undefined;
      throw error;
    });
  }
  return databasePromise;
}

export class IndexedDbPersonalRepository implements PersonalRepository {
  async listBookmarks(): Promise<PersonalBookmark[]> {
    const db = await openPersonalDatabase();
    return (await db.getAll('bookmarks')) as PersonalBookmark[];
  }

  async getBookmark(id: string): Promise<PersonalBookmark | undefined> {
    const db = await openPersonalDatabase();
    return await db.get('bookmarks', id) as PersonalBookmark | undefined;
  }

  async getBookmarkByEntity(entityType: PersonalEntityType, entityId: string): Promise<PersonalBookmark | undefined> {
    const db = await openPersonalDatabase();
    return await db.getFromIndex('bookmarks', 'entityKey', canonicalEntityKey(entityType, entityId)) as PersonalBookmark | undefined;
  }

  async putBookmark(item: PersonalBookmark): Promise<void> {
    const db = await openPersonalDatabase();
    await db.put('bookmarks', { ...item, entityKey: canonicalEntityKey(item.entityType, item.entityId) });
  }

  async deleteBookmark(id: string): Promise<void> {
    const db = await openPersonalDatabase();
    await db.delete('bookmarks', id);
  }

  async updateBookmark(item: PersonalBookmark): Promise<void> {
    await this.putBookmark(item);
  }

  async listCollections(): Promise<BookmarkCollection[]> {
    const db = await openPersonalDatabase();
    return await db.getAll('collections');
  }

  async putCollection(item: BookmarkCollection): Promise<void> {
    const db = await openPersonalDatabase();
    await db.put('collections', item);
  }

  async deleteCollection(id: string): Promise<void> {
    const db = await openPersonalDatabase();
    const tx = db.transaction(['collections', 'bookmarks'], 'readwrite');
    await tx.objectStore('collections').delete(id);
    const store = tx.objectStore('bookmarks');
    const items = await store.getAll() as PersonalBookmark[];
    await Promise.all(items.filter((item) => Array.isArray(item.collectionIds) && item.collectionIds.includes(id)).map((item) => {
      return store.put({ ...item, entityKey: item.entityKey ?? canonicalEntityKey(item.entityType ?? 'verse', item.entityId ?? item.id), collectionIds: item.collectionIds.filter((value) => value !== id) });
    }));
    await tx.done;
  }

  async listNotes(): Promise<PersonalNote[]> {
    const db = await openPersonalDatabase();
    return await db.getAll('notes') as PersonalNote[];
  }

  async getNote(entityType: PersonalEntityType, entityId: string): Promise<PersonalNote | undefined> {
    const db = await openPersonalDatabase();
    return await db.getFromIndex('notes', 'entityKey', canonicalEntityKey(entityType, entityId)) as PersonalNote | undefined;
  }

  async putNote(item: PersonalNote): Promise<void> {
    const db = await openPersonalDatabase();
    await db.put('notes', { ...item, entityKey: canonicalEntityKey(item.entityType, item.entityId) });
  }

  async deleteNote(id: string): Promise<void> {
    const db = await openPersonalDatabase();
    await db.delete('notes', id);
  }

  async getReadingProgress(): Promise<LocalReadingProgress> {
    const db = await openPersonalDatabase();
    return await db.get('readingProgress', 'local') ?? defaultReadingProgress();
  }

  async recordChapterOpened(chapter: number): Promise<LocalReadingProgress> {
    if (!validChapter(chapter)) throw new Error('Invalid chapter reference.');
    const now = Date.now();
    const recent: RecentItem = { id: `chapter:${chapter}`, entityType: 'chapter', entityId: String(chapter), chapter, viewedAt: now };
    return this.updateProgressAndRecent((current) => ({
      ...current,
      lastOpened: { chapter },
      lastOpenedAt: now,
      inProgressChapters: current.completedChapters.includes(chapter)
        ? current.inProgressChapters.filter((value) => value !== chapter)
        : uniqueNumbers([...current.inProgressChapters, chapter]),
      updatedAt: now,
    }), recent);
  }

  async recordVerseOpened(chapter: number, verse: number): Promise<LocalReadingProgress> {
    if (!validVerse(chapter, verse)) throw new Error('Invalid verse reference.');
    const now = Date.now();
    const recent: RecentItem = { id: `verse:${chapter}:${verse}`, entityType: 'verse', entityId: `${chapter}:${verse}`, chapter, verse, viewedAt: now };
    return this.updateProgressAndRecent((current) => ({
      ...current,
      lastOpened: { chapter, verse },
      lastOpenedAt: now,
      inProgressChapters: current.completedChapters.includes(chapter)
        ? current.inProgressChapters.filter((value) => value !== chapter)
        : uniqueNumbers([...current.inProgressChapters, chapter]),
      updatedAt: now,
    }), recent);
  }

  async markVerseRead(chapter: number, verse: number): Promise<{ progress: LocalReadingProgress; session: ReadingSession }> {
    if (!validVerse(chapter, verse)) throw new Error('Invalid verse reference.');
    const db = await openPersonalDatabase();
    const now = Date.now();
    const verseId = `${chapter}:${verse}`;
    const recent: RecentItem = { id: `verse:${chapter}:${verse}`, entityType: 'verse', entityId: verseId, chapter, verse, viewedAt: now };
    const tx = db.transaction(['readingProgress', 'readingSessions', 'recentlyViewed'], 'readwrite');
    const progressStore = tx.objectStore('readingProgress');
    const current = await progressStore.get('local') ?? defaultReadingProgress();
    const completedVerses = [...new Set(current.completedVerses ?? [])];
    const isNewVerse = !completedVerses.includes(verseId);
    if (isNewVerse) completedVerses.push(verseId);
    const progress: LocalReadingProgress = {
      ...current,
      lastOpened: { chapter, verse },
      lastOpenedAt: now,
      lastReadAt: now,
      completedVerses,
      inProgressChapters: (current.completedChapters ?? []).includes(chapter)
        ? (current.inProgressChapters ?? []).filter((value) => value !== chapter)
        : uniqueNumbers([...(current.inProgressChapters ?? []), chapter]),
      totalVersesRead: completedVerses.length,
      updatedAt: now,
    };
    await progressStore.put(progress);

    const sessionStore = tx.objectStore('readingSessions');
    const sessions = await sessionStore.getAll();
    let session = sessions
      .filter((item) => item.chapter === chapter && now - item.endedAt <= SESSION_CONTINUITY_MS)
      .sort((left, right) => right.endedAt - left.endedAt)[0];
    if (!session) {
      session = { id: `session:${chapter}:${now.toString(36)}`, chapter, startedAt: now, endedAt: now, versesRead: [] };
    }
    session = { ...session, endedAt: now, versesRead: [...new Set([...session.versesRead, verseId])] };
    await sessionStore.put(session);
    await tx.objectStore('recentlyViewed').put(recent);
    await tx.done;
    return { progress, session };
  }

  async unmarkVerseRead(chapter: number, verse: number): Promise<LocalReadingProgress> {
    if (!validVerse(chapter, verse)) throw new Error('Invalid verse reference.');
    const db = await openPersonalDatabase();
    const now = Date.now();
    const verseId = `${chapter}:${verse}`;
    const tx = db.transaction('readingProgress', 'readwrite');
    const store = tx.objectStore('readingProgress');
    const current = await store.get('local') ?? defaultReadingProgress();
    const completedVerses = (current.completedVerses ?? []).filter((value) => value !== verseId);
    const progress: LocalReadingProgress = {
      ...current,
      completedVerses,
      totalVersesRead: completedVerses.length,
      lastReadAt: now,
      updatedAt: now,
    };
    await store.put(progress);
    await tx.done;
    return progress;
  }

  async completeChapter(chapter: number): Promise<LocalReadingProgress> {
    if (!validChapter(chapter)) throw new Error('Invalid chapter reference.');
    const now = Date.now();
    return this.updateProgressAndRecent((current) => ({
      ...current,
      completedChapters: uniqueNumbers([...(current.completedChapters ?? []), chapter]),
      inProgressChapters: (current.inProgressChapters ?? []).filter((value) => value !== chapter),
      lastOpened: { chapter },
      lastOpenedAt: now,
      lastReadAt: now,
      updatedAt: now,
    }), { id: `chapter:${chapter}`, entityType: 'chapter', entityId: String(chapter), chapter, viewedAt: now });
  }

  async reopenChapter(chapter: number): Promise<LocalReadingProgress> {
    if (!validChapter(chapter)) throw new Error('Invalid chapter reference.');
    const now = Date.now();
    return this.updateProgressAndRecent((current) => ({
      ...current,
      completedChapters: (current.completedChapters ?? []).filter((value) => value !== chapter),
      inProgressChapters: uniqueNumbers([...(current.inProgressChapters ?? []), chapter]),
      lastOpened: { chapter },
      lastOpenedAt: now,
      updatedAt: now,
    }), { id: `chapter:${chapter}`, entityType: 'chapter', entityId: String(chapter), chapter, viewedAt: now });
  }

  async listReadingSessions(): Promise<ReadingSession[]> {
    const db = await openPersonalDatabase();
    return (await db.getAll('readingSessions')).sort((a, b) => b.endedAt - a.endedAt);
  }

  async listLearningProgress(): Promise<LearningPathProgress[]> {
    const db = await openPersonalDatabase();
    return await db.getAll('learningProgress');
  }

  async putLearningProgress(item: LearningPathProgress): Promise<void> {
    const db = await openPersonalDatabase();
    await db.put('learningProgress', item);
  }

  async clearLearningProgress(): Promise<void> {
    const db = await openPersonalDatabase();
    await db.clear('learningProgress');
  }

  async recordViewed(item: RecentItem): Promise<void> {
    if (!isValidRecentItem(item)) throw new Error('Invalid recently viewed reference.');
    const db = await openPersonalDatabase();
    const tx = db.transaction('recentlyViewed', 'readwrite');
    await tx.store.put(item);
    const all = (await tx.store.getAll()).sort((left, right) => right.viewedAt - left.viewedAt);
    await Promise.all(all.slice(RECENT_LIMIT).map((recent) => tx.store.delete(recent.id)));
    await tx.done;
  }

  async listRecentlyViewed(): Promise<RecentItem[]> {
    const db = await openPersonalDatabase();
    return (await db.getAll('recentlyViewed')).sort((a, b) => b.viewedAt - a.viewedAt).slice(0, RECENT_LIMIT);
  }

  async clearRecentlyViewed(): Promise<void> {
    const db = await openPersonalDatabase();
    await db.clear('recentlyViewed');
  }

  async snapshot(): Promise<PersonalDataSnapshot> {
    const db = await openPersonalDatabase();
    const [bookmarks, collections, notes, readingProgress, readingSessions, learningProgress, recentlyViewed, preferences] = await Promise.all([
      db.getAll('bookmarks'), db.getAll('collections'), db.getAll('notes'), db.getAll('readingProgress'),
      db.getAll('readingSessions'), db.getAll('learningProgress'), db.getAll('recentlyViewed'), db.getAll('preferences'),
    ]);
    return {
      bookmarks: (bookmarks as PersonalBookmark[]).map(normalizeBookmarkRecord),
      collections,
      notes: (notes as PersonalNote[]).map(normalizeNoteRecord),
      readingProgress,
      readingSessions,
      learningProgress,
      recentlyViewed,
      // Migration markers are operational metadata, not user preferences or exportable personal content.
      preferences: preferences.filter((item) => !item.id.startsWith('migration:')),
    };
  }

  async importSnapshot(snapshot: PersonalDataSnapshot): Promise<void> {
    const db = await openPersonalDatabase();
    const tx = db.transaction(['bookmarks', 'collections', 'notes', 'readingProgress', 'readingSessions', 'learningProgress', 'recentlyViewed', 'preferences'], 'readwrite');
    const collections = tx.objectStore('collections');
    const collectionIds = new Set((await collections.getAll()).map((item) => item.id));
    for (const item of snapshot.collections) {
      await collections.put(item);
      collectionIds.add(item.id);
    }
    const bookmarks = tx.objectStore('bookmarks');
    for (const item of snapshot.bookmarks) {
      await bookmarks.put({ ...item, entityKey: canonicalEntityKey(item.entityType, item.entityId), collectionIds: item.collectionIds.filter((id) => collectionIds.has(id)) });
    }
    const notes = tx.objectStore('notes');
    for (const item of snapshot.notes) await notes.put({ ...item, entityKey: canonicalEntityKey(item.entityType, item.entityId) });
    for (const item of snapshot.readingProgress) await tx.objectStore('readingProgress').put(item);
    for (const item of snapshot.readingSessions) await tx.objectStore('readingSessions').put(item);
    for (const item of snapshot.learningProgress) await tx.objectStore('learningProgress').put(item);
    for (const item of snapshot.recentlyViewed) await tx.objectStore('recentlyViewed').put(item);
    for (const item of snapshot.preferences) await tx.objectStore('preferences').put(item);
    await tx.done;
  }

  async clearAll(): Promise<void> {
    const db = await openPersonalDatabase();
    const storeNames: Array<keyof Pick<GitaLocalDatabase, 'bookmarks' | 'collections' | 'notes' | 'readingProgress' | 'readingSessions' | 'learningProgress' | 'recentlyViewed' | 'preferences'>> = ['bookmarks', 'collections', 'notes', 'readingProgress', 'readingSessions', 'learningProgress', 'recentlyViewed', 'preferences'];
    const tx = db.transaction(storeNames, 'readwrite');
    await Promise.all(storeNames.map((name) => tx.objectStore(name).clear()));
    await tx.done;
    if (browser) {
      try {
        localStorage.removeItem('gita.reading-progress');
        localStorage.removeItem('gita.recently-viewed');
      } catch {
        // The primary IndexedDB data has been cleared; legacy keys may be inaccessible.
      }
    }
  }

  async clearReadingData(): Promise<void> {
    const db = await openPersonalDatabase();
    const tx = db.transaction(['readingProgress', 'readingSessions', 'recentlyViewed'], 'readwrite');
    await Promise.all([
      tx.objectStore('readingProgress').clear(),
      tx.objectStore('readingSessions').clear(),
      tx.objectStore('recentlyViewed').clear(),
    ]);
    await tx.done;
  }

  private async updateProgressAndRecent(
    update: (current: LocalReadingProgress) => LocalReadingProgress,
    recent: RecentItem,
  ): Promise<LocalReadingProgress> {
    const db = await openPersonalDatabase();
    const tx = db.transaction(['readingProgress', 'recentlyViewed'], 'readwrite');
    const progressStore = tx.objectStore('readingProgress');
    const current = await progressStore.get('local') ?? defaultReadingProgress();
    const next = update(current);
    await progressStore.put(next);
    const recentStore = tx.objectStore('recentlyViewed');
    await recentStore.put(recent);
    const all = (await recentStore.getAll()).sort((left, right) => right.viewedAt - left.viewedAt);
    await Promise.all(all.slice(RECENT_LIMIT).map((item) => recentStore.delete(item.id)));
    await tx.done;
    return next;
  }
}

export const personalRepository: PersonalRepository = new IndexedDbPersonalRepository();

export function personalEntityKey(entityType: PersonalEntityType, entityId: string): string {
  return canonicalEntityKey(entityType, entityId);
}

function normalizeBookmarkRecord(value: PersonalBookmark): PersonalBookmark {
  const entityType = value.entityType ?? 'verse';
  const entityId = value.entityId ?? `${Number(value.chapter)}:${Number(value.verse)}`;
  return {
    ...value,
    entityType,
    entityId,
    entityKey: canonicalEntityKey(entityType, entityId),
    collectionIds: Array.isArray(value.collectionIds) ? value.collectionIds : [],
    labels: Array.isArray(value.labels) ? value.labels : [],
  };
}

function normalizeNoteRecord(value: PersonalNote): PersonalNote {
  const entityType = value.entityType ?? 'verse';
  const entityId = value.entityId ?? `${Number(value.chapter)}:${Number(value.verse)}`;
  return {
    ...value,
    entityType,
    entityId,
    entityKey: canonicalEntityKey(entityType, entityId),
    contentFormat: value.contentFormat ?? 'plain_text',
    version: value.version ?? 1,
  };
}
