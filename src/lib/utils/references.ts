import { getChapter } from '$lib/data/chapters';

export interface ParsedReference {
  chapter: number;
  verse: number;
}

export function parseVerseReference(query: string): ParsedReference | null {
  const match = query.trim().match(/^(?:chapter\s*)?(\d{1,2})\s*[:.]\s*(\d{1,3})$/i);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = Number(match[2]);
  const chapterData = getChapter(chapter);
  if (!chapterData || verse < 1 || verse > chapterData.verseCount) return null;
  return { chapter, verse };
}

export function formatReference(chapter: number, verse: number): string {
  return `${chapter}:${verse}`;
}
