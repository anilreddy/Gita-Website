import { browser } from '$app/env';
import { writable } from 'svelte/store';

const STORAGE_KEY = 'gita.reading-progress';
export const readChapters = writable<number[]>([]);

export function initializeReadingProgress(): void {
  if (!browser) return;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    if (Array.isArray(stored)) readChapters.set(stored.filter((value): value is number => Number.isInteger(value) && value >= 1 && value <= 18));
  } catch {
    readChapters.set([]);
  }
}

export function markChapterVisited(chapter: number): void {
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) return;
  readChapters.update((current) => {
    const next = [...new Set([...current, chapter])].sort((a, b) => a - b);
    if (browser) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  });
}
