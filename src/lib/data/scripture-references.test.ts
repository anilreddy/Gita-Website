import { describe, expect, it } from 'vitest';
import { chapters } from './chapters';
import {
  CANONICAL_CHAPTER_SOURCE_REVISIONS,
  CANONICAL_REFERENCE_PROFILE,
  getChapterReferences,
  scriptureReferences
} from './scripture-references';

describe('canonical scripture reference index', () => {
  it('contains exactly 700 unique references in the pinned 700-reference profile', () => {
    expect(CANONICAL_REFERENCE_PROFILE.totalReferences).toBe(700);
    expect(scriptureReferences).toHaveLength(700);
    expect(new Set(scriptureReferences.map((item) => item.reference)).size).toBe(700);
  });

  it('matches every chapter count and the pinned chapter source revision', () => {
    expect(CANONICAL_CHAPTER_SOURCE_REVISIONS).toHaveLength(18);
    for (const chapter of chapters) {
      const references = getChapterReferences(chapter.number);
      expect(references).toHaveLength(chapter.verseCount);
      expect(references[0]?.verse).toBe(1);
      expect(references.at(-1)?.verse).toBe(chapter.verseCount);
      expect(references.every((item) => item.chapterSourceRevision === CANONICAL_CHAPTER_SOURCE_REVISIONS[chapter.number - 1])).toBe(true);
    }
  });

  it('keeps Chapter 13 on the 34-reference convention, not the 35-reference variant', () => {
    expect(getChapterReferences(13).map((item) => item.verse)).toEqual(
      Array.from({ length: 34 }, (_, index) => index + 1)
    );
    expect(getChapterReferences(13).some((item) => item.reference === '13.35')).toBe(false);
  });

  it('contains only coordinates and provenance, never verse content', () => {
    const reference = scriptureReferences[0] as unknown as Record<string, unknown>;
    expect(reference).toMatchObject({
      profile: 'bhagavad-gita-700',
      chapter: 1,
      verse: 1,
      reference: '1.1'
    });
    expect(reference).not.toHaveProperty('sanskrit');
    expect(reference).not.toHaveProperty('transliteration');
    expect(reference).not.toHaveProperty('translation');
  });
});
