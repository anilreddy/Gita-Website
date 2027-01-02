import { get, writable } from 'svelte/store';
import {
  personalRepository,
  type LocalReadingProgress,
  type PersonalDataSnapshot,
  type PersonalEntityType,
  type RecentItem,
  type ReadingSession,
} from '$lib/services/personal/personalRepository';

const MAX_RECENT = 12;

export interface RecentReference {
  chapter: number;
  verse?: number;
  viewedAt: number;
}

function emptyProgress(): LocalReadingProgress {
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

export const readingProgress = writable<LocalReadingProgress>(emptyProgress());
/** Completed chapters only; merely opening a chapter never marks it complete. */
export const readChapters = writable<number[]>([]);
export const inProgressChapters = writable<number[]>([]);
export const visitedChapters = writable<number[]>([]);
export const recentlyViewed = writable<RecentReference[]>([]);
export const allRecentlyViewed = writable<RecentItem[]>([]);
export const readingSessions = writable<ReadingSession[]>([]);
export const readingStorageAvailable = writable(true);

let currentProgress = emptyProgress();
let writeQueue: Promise<void> = Promise.resolve();

function applyProgress(value: LocalReadingProgress): void {
  currentProgress = {
    ...emptyProgress(),
    ...value,
    completedChapters: uniqueNumbers(value.completedChapters ?? []),
    completedVerses: [...new Set(value.completedVerses ?? [])],
    inProgressChapters: uniqueNumbers(value.inProgressChapters ?? []),
    legacyVisitedChapters: uniqueNumbers(value.legacyVisitedChapters ?? []),
  };
  readingProgress.set(currentProgress);
  readChapters.set(currentProgress.completedChapters);
  inProgressChapters.set(currentProgress.inProgressChapters);
  visitedChapters.set(uniqueNumbers([
    ...currentProgress.completedChapters,
    ...currentProgress.inProgressChapters,
    ...currentProgress.legacyVisitedChapters,
  ]));
}

function applyRecent(items: RecentItem[]): void {
  const ordered = [...items].sort((left, right) => right.viewedAt - left.viewedAt);
  allRecentlyViewed.set(ordered);
  recentlyViewed.set(ordered.flatMap((item) => {
    if ((item.entityType !== 'chapter' && item.entityType !== 'verse') || !item.chapter) return [];
    return [{ chapter: item.chapter, ...(item.verse ? { verse: item.verse } : {}), viewedAt: item.viewedAt }];
  }).slice(0, MAX_RECENT));
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

function isRecentReference(value: unknown): value is RecentReference {
  if (!value || typeof value !== 'object') return false;
  const item = value as RecentReference;
  return Number.isInteger(item.chapter) && item.chapter >= 1 && item.chapter <= 18 &&
    (item.verse === undefined || (Number.isInteger(item.verse) && item.verse >= 1 && item.verse <= 100)) &&
    Number.isFinite(item.viewedAt);
}

function isValidReference(chapter: number, verse: number): boolean {
  return Number.isInteger(chapter) && chapter >= 1 && chapter <= 18 &&
    Number.isInteger(verse) && verse >= 1 && verse <= 100;
}

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((left, right) => left - right);
}

function recentItem(chapter: number, verse?: number, viewedAt = Date.now()): RecentItem {
  return verse === undefined
    ? { id: `chapter:${chapter}`, entityType: 'chapter', entityId: String(chapter), chapter, viewedAt }
    : { id: `verse:${chapter}:${verse}`, entityType: 'verse', entityId: `${chapter}:${verse}`, chapter, verse, viewedAt };
}

function optimisticRecent(item: RecentItem): void {
  const current = get(allRecentlyViewed);
  applyRecent([item, ...current.filter((value) => value.id !== item.id)].slice(0, 30));
}

export async function initializeReadingProgress(): Promise<void> {
  try {
    const [progress, recent, sessions] = await Promise.all([
      personalRepository.getReadingProgress(),
      personalRepository.listRecentlyViewed(),
      personalRepository.listReadingSessions(),
    ]);
    applyProgress(progress);
    applyRecent(recent);
    readingSessions.set(sessions);
    readingStorageAvailable.set(true);
  } catch {
    // The UI remains usable if browser storage is disabled or the device quota is exhausted.
    readingStorageAvailable.set(false);
  }
}

export async function markChapterVisited(chapter: number): Promise<void> {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) return;
  const now = Date.now();
  applyProgress({
    ...currentProgress,
    lastOpened: { chapter },
    lastOpenedAt: now,
    inProgressChapters: uniqueNumbers([...currentProgress.inProgressChapters, chapter]),
    updatedAt: now,
  });
  const recent = recentItem(chapter, undefined, now);
  optimisticRecent(recent);
  try {
    applyProgress(await enqueue(() => personalRepository.recordChapterOpened(chapter)));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
  }
}

export async function markVerseVisited(chapter: number, verse: number): Promise<void> {
  if (!isValidReference(chapter, verse)) return;
  const now = Date.now();
  applyProgress({
    ...currentProgress,
    lastOpened: { chapter, verse },
    lastOpenedAt: now,
    inProgressChapters: uniqueNumbers([...currentProgress.inProgressChapters, chapter]),
    updatedAt: now,
  });
  const recent = recentItem(chapter, verse, now);
  optimisticRecent(recent);
  try {
    applyProgress(await enqueue(() => personalRepository.recordVerseOpened(chapter, verse)));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
  }
}

export async function recordPersonalEntityViewed(entityType: PersonalEntityType, entityId: string): Promise<void> {
  const valid = entityType === 'verse'
    ? /^([1-9]|1[0-8]):([1-9]\d?)$/.test(entityId)
    : entityType === 'daily_wisdom'
      ? /^\d{4}-\d{2}-\d{2}$/.test(entityId)
      : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entityId);
  if (!valid) return;
  const now = Date.now();
  const item: RecentItem = {
    id: `${entityType}:${entityId}`,
    entityType,
    entityId,
    viewedAt: now,
  };
  optimisticRecent(item);
  try {
    await enqueue(() => personalRepository.recordViewed(item));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
  }
}

export async function markVerseAsRead(chapter: number, verse: number): Promise<void> {
  if (!isValidReference(chapter, verse)) return;
  try {
    const result = await enqueue(() => personalRepository.markVerseRead(chapter, verse));
    applyProgress(result.progress);
    optimisticRecent(recentItem(chapter, verse, result.session.endedAt));
    const existing = get(readingSessions).filter((item) => item.id !== result.session.id);
    readingSessions.set([result.session, ...existing].sort((left, right) => right.endedAt - left.endedAt));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Reading progress could not be saved on this device.');
  }
}

export async function markVerseAsUnread(chapter: number, verse: number): Promise<void> {
  if (!isValidReference(chapter, verse)) return;
  try {
    applyProgress(await enqueue(() => personalRepository.unmarkVerseRead(chapter, verse)));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Reading progress could not be updated on this device.');
  }
}

export async function markChapterComplete(chapter: number): Promise<void> {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) return;
  try {
    applyProgress(await enqueue(() => personalRepository.completeChapter(chapter)));
    optimisticRecent(recentItem(chapter));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Reading progress could not be saved on this device.');
  }
}

export async function reopenChapter(chapter: number): Promise<void> {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) return;
  try {
    applyProgress(await enqueue(() => personalRepository.reopenChapter(chapter)));
    optimisticRecent(recentItem(chapter));
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Reading progress could not be updated on this device.');
  }
}

export async function clearRecentlyViewed(): Promise<void> {
  try {
    await enqueue(() => personalRepository.clearRecentlyViewed());
    applyRecent([]);
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Recently viewed references could not be cleared.');
  }
}

export async function clearReadingProgress(): Promise<void> {
  try {
    await enqueue(() => personalRepository.clearReadingData());
    applyRecent([]);
    applyProgress(emptyProgress());
    readingSessions.set([]);
    readingStorageAvailable.set(true);
  } catch {
    readingStorageAvailable.set(false);
    throw new Error('Reading progress could not be cleared.');
  }
}

export async function exportReadingProgress(): Promise<{
  schemaVersion: 2;
  readingProgress: LocalReadingProgress[];
  readingSessions: ReadingSession[];
  recentlyViewed: RecentItem[];
}> {
  const snapshot = await personalRepository.snapshot();
  return {
    schemaVersion: 2,
    readingProgress: snapshot.readingProgress,
    readingSessions: snapshot.readingSessions,
    recentlyViewed: snapshot.recentlyViewed,
  };
}

export async function importReadingProgress(value: unknown): Promise<boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as { schemaVersion?: unknown; readChapters?: unknown; recentlyViewed?: unknown };
  if (data.schemaVersion !== 1 || !Array.isArray(data.readChapters) || !Array.isArray(data.recentlyViewed)) return false;
  const chapters = uniqueNumbers(data.readChapters.filter((item): item is number =>
    Number.isInteger(item) && Number(item) >= 1 && Number(item) <= 18,
  ));
  const recent = data.recentlyViewed.filter(isRecentReference).slice(0, MAX_RECENT).map((item) => recentItem(item.chapter, item.verse, item.viewedAt));
  const latest = [...recent].sort((left, right) => right.viewedAt - left.viewedAt)[0];
  const migrated: LocalReadingProgress = {
    ...emptyProgress(),
    lastOpened: latest?.chapter ? { chapter: latest.chapter, ...(latest.verse ? { verse: latest.verse } : {}) } : null,
    lastOpenedAt: latest?.viewedAt ?? null,
    legacyVisitedChapters: chapters,
    updatedAt: Date.now(),
  };
  try {
    await personalRepository.importSnapshot({
      bookmarks: [], collections: [], notes: [], readingProgress: [migrated], readingSessions: [],
      learningProgress: [], recentlyViewed: recent, preferences: [],
    });
    const [progress, allRecent] = await Promise.all([
      personalRepository.getReadingProgress(),
      personalRepository.listRecentlyViewed(),
    ]);
    applyProgress(progress);
    applyRecent(allRecent);
    readingStorageAvailable.set(true);
    return true;
  } catch {
    readingStorageAvailable.set(false);
    return false;
  }
}

/** Explicitly expose the full private snapshot to controls; never pass it to analytics or assistant APIs. */
export async function readingSnapshot(): Promise<Pick<PersonalDataSnapshot, 'readingProgress' | 'readingSessions' | 'recentlyViewed'>> {
  const snapshot = await personalRepository.snapshot();
  return {
    readingProgress: snapshot.readingProgress,
    readingSessions: snapshot.readingSessions,
    recentlyViewed: snapshot.recentlyViewed,
  };
}
