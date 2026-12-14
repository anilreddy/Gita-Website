import { browser } from '$app/env';
import { writable } from 'svelte/store';

const STORAGE_KEY = 'gita.reading-progress';
const RECENT_KEY = 'gita.recently-viewed';
const MAX_RECENT = 12;

export interface RecentReference {
  chapter: number;
  verse?: number;
  viewedAt: number;
}

export const readChapters = writable<number[]>([]);
export const recentlyViewed = writable<RecentReference[]>([]);

export function initializeReadingProgress(): void {
  if (!browser) return;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    if (Array.isArray(stored)) {
      readChapters.set([...new Set(stored.filter((value): value is number =>
        Number.isInteger(value) && value >= 1 && value <= 18
      ))].sort((a, b) => a - b));
    } else {
      readChapters.set([]);
    }
  } catch {
    readChapters.set([]);
  }
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    recentlyViewed.set(Array.isArray(recent) ? recent.filter(isRecentReference).slice(0, MAX_RECENT) : []);
  } catch {
    recentlyViewed.set([]);
  }
}

export function markChapterVisited(chapter: number): void {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) return;
  readChapters.update((current) => {
    const next = [...new Set([...current, chapter])].sort((a, b) => a - b);
    if (browser) safeSetItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  });
  recordRecentlyViewed({ chapter });
}

export function markVerseVisited(chapter: number, verse: number): void {
  if (!isValidReference(chapter, verse)) return;
  recordRecentlyViewed({ chapter, verse });
}

export function clearRecentlyViewed(): void {
  recentlyViewed.set([]);
  if (browser) safeRemoveItem(RECENT_KEY);
}

export function clearReadingProgress(): void {
  readChapters.set([]);
  recentlyViewed.set([]);
  if (browser) {
    safeRemoveItem(STORAGE_KEY);
    safeRemoveItem(RECENT_KEY);
  }
}

export function exportReadingProgress(): { schemaVersion: 1; readChapters: number[]; recentlyViewed: RecentReference[] } {
  let chapters: number[] = [];
  let recent: RecentReference[] = [];
  readChapters.subscribe((value) => { chapters = value; })();
  recentlyViewed.subscribe((value) => { recent = value; })();
  return { schemaVersion: 1, readChapters: chapters, recentlyViewed: recent };
}

export function importReadingProgress(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const data = value as { schemaVersion?: unknown; readChapters?: unknown; recentlyViewed?: unknown };
  if (data.schemaVersion !== 1 || !Array.isArray(data.readChapters) || !Array.isArray(data.recentlyViewed)) return false;
  const chapters = [...new Set(data.readChapters.filter((item): item is number =>
    Number.isInteger(item) && item >= 1 && item <= 18
  ))].sort((a, b) => a - b);
  const recent = data.recentlyViewed.filter(isRecentReference).slice(0, MAX_RECENT);
  readChapters.set(chapters);
  recentlyViewed.set(recent);
  if (browser) {
    safeSetItem(STORAGE_KEY, JSON.stringify(chapters));
    safeSetItem(RECENT_KEY, JSON.stringify(recent));
  }
  return true;
}

function recordRecentlyViewed(reference: Omit<RecentReference, 'viewedAt'>): void {
  const item: RecentReference = { ...reference, viewedAt: Date.now() };
  recentlyViewed.update((current) => {
    const key = (value: RecentReference) => `${value.chapter}:${value.verse ?? ''}`;
    const next = [item, ...current.filter((value) => key(value) !== key(item))].slice(0, MAX_RECENT);
    if (browser) safeSetItem(RECENT_KEY, JSON.stringify(next));
    return next;
  });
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

function safeSetItem(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Keep the in-memory journey usable when storage is blocked. */ }
}

function safeRemoveItem(key: string): void {
  try { localStorage.removeItem(key); } catch { /* Storage may be unavailable in restricted browser contexts. */ }
}
