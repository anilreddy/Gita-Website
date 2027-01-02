import { writable } from 'svelte/store';
import {
  personalEntityKey,
  personalRepository,
  type BookmarkCollection,
  type PersonalBookmark,
  type PersonalDataSnapshot,
  type PersonalEntityType,
  type PersonalNote,
  type RecentItem,
} from '$lib/services/personal/personalRepository';

export type { BookmarkCollection, PersonalBookmark } from '$lib/services/personal/personalRepository';

export interface SavedReference extends PersonalBookmark {
  entityType: 'verse';
  entityId: string;
  chapter: number;
  verse: number;
}

export interface PrivateVerseNote extends PersonalNote {
  entityType: 'verse';
  chapter: number;
  verse: number;
}

export interface PersonalDataExport extends PersonalDataSnapshot {
  schemaVersion: 2;
  exportedAt: string;
}

const validEntityTypes: PersonalEntityType[] = ['verse', 'topic', 'learning_path', 'daily_wisdom'];
const maxBackupRecords = 10_000;
const maxNoteLength = 10_000;

export const allBookmarkEntries = writable<PersonalBookmark[]>([]);
/** Verse-only compatibility store used by existing reader and assistant components. */
export const bookmarkEntries = writable<SavedReference[]>([]);
export const bookmarkCollections = writable<BookmarkCollection[]>([]);
export const personalNotes = writable<PersonalNote[]>([]);
/** Verse-only compatibility store used by the inline reflection editor. */
export const privateVerseNotes = writable<PrivateVerseNote[]>([]);
export const bookmarkStorageAvailable = writable(true);

function validVerseReference(chapter: unknown, verse: unknown): chapter is number {
  return Number.isInteger(chapter) && Number(chapter) >= 1 && Number(chapter) <= 18 &&
    Number.isInteger(verse) && Number(verse) >= 1 && Number(verse) <= 100;
}

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right);
}

function validEntityId(entityType: PersonalEntityType, entityId: unknown): entityId is string {
  if (typeof entityId !== 'string' || entityId.length === 0 || entityId.length > 120) return false;
  switch (entityType) {
    case 'verse': return /^([1-9]|1[0-8]):([1-9]\d?)$/.test(entityId);
    case 'topic':
    case 'learning_path': return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entityId);
    case 'daily_wisdom': {
      const date = new Date(`${entityId}T00:00:00Z`);
      return /^\d{4}-\d{2}-\d{2}$/.test(entityId) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === entityId;
    }
  }
}

function bookmarkId(entityType: PersonalEntityType, entityId: string): string {
  return entityType === 'verse' ? entityId : `${entityType}:${entityId}`;
}

function normalizeBookmark(value: PersonalBookmark | Record<string, unknown>): PersonalBookmark | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  let entityType = row.entityType as PersonalEntityType | undefined;
  let entityId = typeof row.entityId === 'string' ? row.entityId : '';
  const chapter = Number(row.chapter);
  const verse = Number(row.verse);
  if (!entityType && validVerseReference(chapter, verse)) {
    entityType = 'verse';
    entityId = `${chapter}:${verse}`;
  }
  if (!entityType || !validEntityTypes.includes(entityType) || !validEntityId(entityType, entityId)) return null;
  if (entityType === 'verse' && (!validVerseReference(chapter, verse) || entityId !== `${chapter}:${verse}`)) return null;
  const id = typeof row.id === 'string' ? row.id : bookmarkId(entityType, entityId);
  if (id !== bookmarkId(entityType, entityId) || !Number.isFinite(row.savedAt)) return null;
  const collectionIds = Array.isArray(row.collectionIds) ? row.collectionIds.filter((item): item is string => typeof item === 'string').slice(0, 100) : [];
  const labels = Array.isArray(row.labels) ? [...new Set(row.labels.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean))].slice(0, 20) : [];
  const normalized: PersonalBookmark = {
    id,
    entityType,
    entityId,
    entityKey: personalEntityKey(entityType, entityId),
    savedAt: Number(row.savedAt),
    collectionIds,
    labels,
  };
  if (typeof row.note === 'string' && row.note.trim()) normalized.note = row.note.trim().slice(0, 2000);
  if (entityType === 'verse') {
    normalized.chapter = chapter;
    normalized.verse = verse;
  }
  return normalized;
}

function normalizeNote(value: PersonalNote | Record<string, unknown>): PersonalNote | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  let entityType = row.entityType as PersonalEntityType | undefined;
  let entityId = typeof row.entityId === 'string' ? row.entityId : '';
  const chapter = Number(row.chapter);
  const verse = Number(row.verse);
  if (!entityType && validVerseReference(chapter, verse)) {
    entityType = 'verse';
    entityId = `${chapter}:${verse}`;
  }
  if (!entityType || !validEntityTypes.includes(entityType) || !validEntityId(entityType, entityId)) return null;
  if (entityType === 'verse' && (!validVerseReference(chapter, verse) || entityId !== `${chapter}:${verse}`)) return null;
  const id = typeof row.id === 'string' ? row.id : bookmarkId(entityType, entityId);
  if (id !== bookmarkId(entityType, entityId) || typeof row.body !== 'string' || row.body.length > maxNoteLength || !Number.isFinite(row.createdAt) || !Number.isFinite(row.updatedAt)) return null;
  const note: PersonalNote = {
    id,
    entityType,
    entityId,
    entityKey: personalEntityKey(entityType, entityId),
    body: row.body,
    contentFormat: 'plain_text',
    version: Number.isInteger(row.version) && Number(row.version) > 0 ? Number(row.version) : 1,
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
  if (entityType === 'verse') {
    note.chapter = chapter;
    note.verse = verse;
  }
  return note;
}

function normalizeCollection(value: unknown): BookmarkCollection | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 60 || !Number.isFinite(row.createdAt) || !Number.isFinite(row.updatedAt)) return null;
  return {
    id: row.id.slice(0, 100),
    name: row.name.trim().replace(/\s+/g, ' '),
    ...(typeof row.description === 'string' ? { description: row.description.trim().slice(0, 300) } : {}),
    createdAt: Number(row.createdAt),
    updatedAt: Number(row.updatedAt),
  };
}

async function refreshStores(): Promise<void> {
  const [storedBookmarks, collections, storedNotes] = await Promise.all([
    personalRepository.listBookmarks(),
    personalRepository.listCollections(),
    personalRepository.listNotes(),
  ]);
  const bookmarks = storedBookmarks.map(normalizeBookmark).filter((item): item is PersonalBookmark => Boolean(item)).sort((a, b) => b.savedAt - a.savedAt);
  const notes = storedNotes.map(normalizeNote).filter((item): item is PersonalNote => Boolean(item)).sort((a, b) => b.updatedAt - a.updatedAt);
  allBookmarkEntries.set(bookmarks);
  bookmarkEntries.set(bookmarks.filter((item): item is SavedReference => item.entityType === 'verse' && validVerseReference(item.chapter, item.verse)));
  bookmarkCollections.set(collections.map(normalizeCollection).filter((item): item is BookmarkCollection => Boolean(item)).sort((a, b) => a.name.localeCompare(b.name)));
  personalNotes.set(notes);
  privateVerseNotes.set(notes.filter((item): item is PrivateVerseNote => item.entityType === 'verse' && validVerseReference(item.chapter, item.verse)));
}

export async function initializeBookmarks(): Promise<void> {
  try {
    const storedBookmarks = await personalRepository.listBookmarks();
    // Normalize pre-v3 records additively in-place. Existing bookmark IDs stay stable.
    for (const raw of storedBookmarks) {
      const normalized = normalizeBookmark(raw);
      if (normalized && (!raw.entityType || !raw.entityKey)) await personalRepository.putBookmark(normalized);
    }
    const storedNotes = await personalRepository.listNotes();
    for (const raw of storedNotes) {
      const normalized = normalizeNote(raw);
      if (normalized && (!raw.entityType || !raw.entityKey || !raw.contentFormat)) await personalRepository.putNote(normalized);
    }
    await refreshStores();
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function toggleBookmark(chapter: number, verse: number): Promise<boolean> {
  if (!validVerseReference(chapter, verse)) return false;
  return toggleEntityBookmark('verse', `${chapter}:${verse}`, { chapter, verse });
}

export async function toggleEntityBookmark(
  entityType: PersonalEntityType,
  entityId: string,
  reference: { chapter?: number; verse?: number } = {},
): Promise<boolean> {
  if (!validEntityTypes.includes(entityType) || !validEntityId(entityType, entityId)) return false;
  if (entityType === 'verse' && !validVerseReference(reference.chapter, reference.verse)) return false;
  try {
    const existing = await personalRepository.getBookmarkByEntity(entityType, entityId);
    if (existing) {
      await personalRepository.deleteBookmark(existing.id);
      await refreshStores();
      bookmarkStorageAvailable.set(true);
      return false;
    }
    const now = Date.now();
    const item: PersonalBookmark = {
      id: bookmarkId(entityType, entityId),
      entityType,
      entityId,
      entityKey: personalEntityKey(entityType, entityId),
      savedAt: now,
      collectionIds: [],
      labels: [],
      ...(entityType === 'verse' ? { chapter: reference.chapter, verse: reference.verse } : {}),
    };
    await personalRepository.putBookmark(item);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
    return true;
  } catch {
    bookmarkStorageAvailable.set(false);
    return false;
  }
}

export async function removeBookmark(id: string): Promise<void> {
  try {
    await personalRepository.deleteBookmark(id);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function updateBookmarkDetails(
  id: string,
  details: Pick<PersonalBookmark, 'collectionIds' | 'labels' | 'note'>,
): Promise<void> {
  try {
    const current = await personalRepository.getBookmark(id);
    if (!current) return;
    const normalized = normalizeBookmark(current);
    if (!normalized) return;
    const updated: PersonalBookmark = {
      ...normalized,
      collectionIds: [...new Set(details.collectionIds.filter((value) => typeof value === 'string' && value.length > 0))].slice(0, 100),
      labels: [...new Set(details.labels.map((label) => label.trim()).filter(Boolean))].slice(0, 20),
      ...(details.note?.trim() ? { note: details.note.trim().slice(0, 2000) } : {}),
    };
    if (!details.note?.trim()) delete updated.note;
    await personalRepository.updateBookmark(updated);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function saveCollection(name: string, id?: string): Promise<BookmarkCollection | null> {
  const normalizedName = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!normalizedName) return null;
  try {
    const now = Date.now();
    const existing = id ? (await personalRepository.listCollections()).find((item) => item.id === id) : undefined;
    if (id && !existing) return null;
    const collection: BookmarkCollection = {
      id: id ?? createId(),
      name: normalizedName,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await personalRepository.putCollection(collection);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
    return collection;
  } catch {
    bookmarkStorageAvailable.set(false);
    return null;
  }
}

export async function deleteCollection(id: string): Promise<void> {
  try {
    await personalRepository.deleteCollection(id);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function savePersonalNote(
  entityType: PersonalEntityType,
  entityId: string,
  body: string,
  reference: { chapter?: number; verse?: number } = {},
): Promise<PersonalNote | null> {
  if (!validEntityTypes.includes(entityType) || !validEntityId(entityType, entityId) || body.length > maxNoteLength) return null;
  if (entityType === 'verse' && !validVerseReference(reference.chapter, reference.verse)) return null;
  const normalizedBody = body.trim();
  try {
    const existing = await personalRepository.getNote(entityType, entityId);
    if (!normalizedBody) {
      if (existing) await personalRepository.deleteNote(existing.id);
      await refreshStores();
      bookmarkStorageAvailable.set(true);
      return null;
    }
    const now = Date.now();
    const note: PersonalNote = {
      id: bookmarkId(entityType, entityId),
      entityType,
      entityId,
      entityKey: personalEntityKey(entityType, entityId),
      body: normalizedBody,
      contentFormat: 'plain_text',
      version: (existing?.version ?? 0) + 1,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(entityType === 'verse' ? { chapter: reference.chapter, verse: reference.verse } : {}),
    };
    await personalRepository.putNote(note);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
    return note;
  } catch {
    bookmarkStorageAvailable.set(false);
    return null;
  }
}

export async function savePrivateNote(chapter: number, verse: number, body: string): Promise<PrivateVerseNote | null> {
  if (!validVerseReference(chapter, verse)) return null;
  return await savePersonalNote('verse', `${chapter}:${verse}`, body, { chapter, verse }) as PrivateVerseNote | null;
}

export async function deletePersonalNote(id: string): Promise<void> {
  try {
    await personalRepository.deleteNote(id);
    await refreshStores();
    bookmarkStorageAvailable.set(true);
  } catch {
    bookmarkStorageAvailable.set(false);
  }
}

export async function exportPersonalData(): Promise<PersonalDataExport> {
  const snapshot = await personalRepository.snapshot();
  return { schemaVersion: 2, exportedAt: new Date().toISOString(), ...snapshot };
}

export async function importPersonalData(input: unknown): Promise<{ imported: number; skipped: number }> {
  const parsed = parsePersonalDataExport(input);
  if (!parsed) throw new Error('The selected file is not a valid GITA personal-data export.');
  const snapshot: PersonalDataSnapshot = {
    bookmarks: parsed.bookmarks,
    collections: parsed.collections,
    notes: parsed.notes,
    readingProgress: parsed.readingProgress,
    readingSessions: parsed.readingSessions,
    learningProgress: parsed.learningProgress,
    recentlyViewed: parsed.recentlyViewed,
    preferences: parsed.preferences,
  };
  await personalRepository.importSnapshot(snapshot);
  await refreshStores();
  bookmarkStorageAvailable.set(true);
  return { imported: parsed.recordCount, skipped: parsed.skippedCount };
}

export function deleteAllPersonalData(): Promise<void> {
  return personalRepository.clearAll().then(() => {
    allBookmarkEntries.set([]);
    bookmarkEntries.set([]);
    bookmarkCollections.set([]);
    personalNotes.set([]);
    privateVerseNotes.set([]);
    bookmarkStorageAvailable.set(true);
  }).catch((error: unknown) => {
    bookmarkStorageAvailable.set(false);
    throw error;
  });
}

interface ParsedPersonalDataExport extends PersonalDataExport {
  recordCount: number;
  skippedCount: number;
}

export function parsePersonalDataExport(value: unknown): ParsedPersonalDataExport | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  // Accept the first local export format, but validate and re-home it in the current schema.
  const source = raw.schemaVersion === 1 && raw.personal && typeof raw.personal === 'object'
    ? raw.personal as Record<string, unknown>
    : raw;
  const legacy = source.schemaVersion === 1;
  if ((!legacy && raw.schemaVersion !== 2) || !Array.isArray(source.bookmarks) || !Array.isArray(source.collections) || !Array.isArray(source.notes)) return null;
  const rawLists = ['bookmarks', 'collections', 'notes', 'readingProgress', 'readingSessions', 'learningProgress', 'recentlyViewed', 'preferences'] as const;
  for (const key of rawLists) {
    const candidate = source[key];
    if (candidate !== undefined && (!Array.isArray(candidate) || candidate.length > maxBackupRecords)) return null;
  }
  const bookmarks = source.bookmarks.map((item) => item && typeof item === 'object' ? normalizeBookmark(item as Record<string, unknown>) : null).filter((item): item is PersonalBookmark => Boolean(item));
  const collections = source.collections.map(normalizeCollection).filter((item): item is BookmarkCollection => Boolean(item));
  const notes = source.notes.map((item) => item && typeof item === 'object' ? normalizeNote(item as Record<string, unknown>) : null).filter((item): item is PersonalNote => Boolean(item));
  const readingProgress = Array.isArray(source.readingProgress) ? source.readingProgress.filter(isValidReadingProgress) : [];
  const legacyProgress = raw.schemaVersion === 1 && raw.progress && typeof raw.progress === 'object' ? raw.progress as Record<string, unknown> : null;
  if (legacyProgress && (
    (legacyProgress.readChapters !== undefined && (!Array.isArray(legacyProgress.readChapters) || legacyProgress.readChapters.length > maxBackupRecords)) ||
    (legacyProgress.recentlyViewed !== undefined && (!Array.isArray(legacyProgress.recentlyViewed) || legacyProgress.recentlyViewed.length > maxBackupRecords))
  )) return null;
  if (legacyProgress && Array.isArray(legacyProgress.readChapters)) {
    const chapters = legacyProgress.readChapters.filter((item): item is number => validVerseReference(item, 1));
    type LegacyRecentItem = RecentItem & { entityType: 'chapter' | 'verse'; chapter: number; verse?: number };
    const recent: LegacyRecentItem[] = Array.isArray(legacyProgress.recentlyViewed) ? legacyProgress.recentlyViewed.map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const chapter = Number(row.chapter);
      const verse = row.verse === undefined ? undefined : Number(row.verse);
      if (!validVerseReference(chapter, verse ?? 1) || !Number.isFinite(row.viewedAt)) return null;
      return { id: verse ? `verse:${chapter}:${verse}` : `chapter:${chapter}`, entityType: verse ? 'verse' as const : 'chapter' as const, entityId: verse ? `${chapter}:${verse}` : String(chapter), chapter, ...(verse ? { verse } : {}), viewedAt: Number(row.viewedAt) };
    }).filter((item): item is LegacyRecentItem => Boolean(item)) : [];
    if (!readingProgress.length) {
      const recentFirst = recent.sort((a, b) => b.viewedAt - a.viewedAt)[0];
      readingProgress.push({
        id: 'local', lastOpened: recentFirst?.chapter ? { chapter: recentFirst.chapter, ...(recentFirst.verse ? { verse: recentFirst.verse } : {}) } : null,
        completedChapters: [], completedVerses: [], inProgressChapters: [],
        lastOpenedAt: recentFirst?.viewedAt ?? null, lastReadAt: null, totalVersesRead: 0, legacyVisitedChapters: chapters, updatedAt: Date.now(),
      });
    }
  }
  const readingSessions = Array.isArray(source.readingSessions) ? source.readingSessions.filter(isValidSession) : [];
  const learningProgress = Array.isArray(source.learningProgress) ? source.learningProgress.filter(isValidLearningProgress) : [];
  const recentlyViewed = Array.isArray(source.recentlyViewed) ? source.recentlyViewed.filter(isValidRecentItem) : legacyProgress && Array.isArray(legacyProgress.recentlyViewed) ? legacyProgress.recentlyViewed.map(normalizeLegacyRecentExport).filter((item): item is NonNullable<typeof item> => Boolean(item)) : [];
  const preferences = Array.isArray(source.preferences) ? source.preferences.filter(isValidPreference) : [];
  const recordCount = bookmarks.length + collections.length + notes.length + readingProgress.length + readingSessions.length + learningProgress.length + recentlyViewed.length + preferences.length;
  const listedInputCount = rawLists.reduce((sum, key) => {
    const list = source[key];
    return sum + (Array.isArray(list) ? list.length : 0);
  }, 0);
  const legacyInputCount = legacyProgress
    ? (Array.isArray(source.readingProgress) ? 0 : (Array.isArray(legacyProgress.readChapters) ? legacyProgress.readChapters.length : 0)) +
      (Array.isArray(source.recentlyViewed) ? 0 : (Array.isArray(legacyProgress.recentlyViewed) ? legacyProgress.recentlyViewed.length : 0))
    : 0;
  if (recordCount > maxBackupRecords || listedInputCount + legacyInputCount > maxBackupRecords) return null;
  return {
    schemaVersion: 2,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
    bookmarks,
    collections,
    notes,
    readingProgress,
    readingSessions,
    learningProgress,
    recentlyViewed,
    preferences,
    recordCount,
    skippedCount: Math.max(0, listedInputCount + legacyInputCount - recordCount),
  };
}

function isValidReadingProgress(value: unknown): value is PersonalDataSnapshot['readingProgress'][number] {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  if (row.id !== 'local' || !Array.isArray(row.completedChapters) || !Array.isArray(row.completedVerses) || !Array.isArray(row.inProgressChapters)) return false;
  return row.completedChapters.every((chapter) => validVerseReference(chapter, 1)) &&
    row.inProgressChapters.every((chapter) => validVerseReference(chapter, 1)) &&
    row.completedVerses.every((id) => typeof id === 'string' && /^([1-9]|1[0-8]):([1-9]\d?)$/.test(id)) &&
    (row.lastOpened === null || (typeof row.lastOpened === 'object' && row.lastOpened !== null && validVerseReference((row.lastOpened as Record<string, unknown>).chapter, (row.lastOpened as Record<string, unknown>).verse ?? 1))) &&
    Number.isFinite(row.updatedAt);
}

function isValidSession(value: unknown): value is PersonalDataSnapshot['readingSessions'][number] {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && validVerseReference(row.chapter, 1) && Number.isFinite(row.startedAt) && Number.isFinite(row.endedAt) && Array.isArray(row.versesRead) && row.versesRead.every((id) => typeof id === 'string' && /^([1-9]|1[0-8]):([1-9]\d?)$/.test(id));
}

function isValidLearningProgress(value: unknown): value is PersonalDataSnapshot['learningProgress'][number] {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && row.id === `path:${String(row.pathId)}` && typeof row.pathId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.pathId) && (row.currentStep === null || (typeof row.currentStep === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.currentStep))) && Array.isArray(row.completedSteps) && row.completedSteps.every((step) => typeof step === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(step)) && (row.status === 'active' || row.status === 'completed') && Number.isFinite(row.startedAt) && Number.isFinite(row.updatedAt);
}

function isValidRecentItem(value: unknown): value is PersonalDataSnapshot['recentlyViewed'][number] {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.entityId !== 'string' || row.entityId.length > 120 || !Number.isFinite(row.viewedAt)) return false;
  switch (row.entityType) {
    case 'chapter':
      return validVerseReference(Number(row.entityId), 1) && row.id === `chapter:${row.entityId}`;
    case 'verse': {
      const match = /^([1-9]|1[0-8]):([1-9]\d?)$/.exec(row.entityId);
      if (!match) return false;
      const chapter = Number(match[1]);
      const verse = Number(match[2]);
      return validVerseReference(chapter, verse) && row.id === `verse:${chapter}:${verse}` && row.chapter === chapter && row.verse === verse;
    }
    case 'topic':
    case 'learning_path':
      return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.entityId) && row.id === `${row.entityType}:${row.entityId}`;
    case 'daily_wisdom': {
      const date = new Date(`${row.entityId}T00:00:00Z`);
      return /^\d{4}-\d{2}-\d{2}$/.test(row.entityId) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === row.entityId && row.id === `daily_wisdom:${row.entityId}`;
    }
    default:
      return false;
  }
}

function isValidPreference(value: unknown): value is PersonalDataSnapshot['preferences'][number] {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && row.id.length <= 100 && !row.id.startsWith('migration:') && Number.isFinite(row.updatedAt);
}

function normalizeLegacyRecentExport(value: unknown): PersonalDataSnapshot['recentlyViewed'][number] | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const chapter = Number(row.chapter);
  const verse = row.verse === undefined ? undefined : Number(row.verse);
  if (!validVerseReference(chapter, verse ?? 1) || !Number.isFinite(row.viewedAt)) return null;
  return {
    id: verse ? `verse:${chapter}:${verse}` : `chapter:${chapter}`,
    entityType: verse ? 'verse' : 'chapter',
    entityId: verse ? `${chapter}:${verse}` : String(chapter),
    chapter,
    ...(verse ? { verse } : {}),
    viewedAt: Number(row.viewedAt),
  };
}

function createId(): string {
  return `collection-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
