import { chapters } from './chapters';

/**
 * Reference-only index for the traditional 700-reference Bhagavad Gita numbering.
 * This file contains chapter/verse coordinates and provenance links only:
 * no Sanskrit verse text, transliteration, translation, or commentary.
 *
 * Chapter 13 follows the 34-reference convention in the pinned Sanskrit
 * Wikisource chapter revision. Editions that number its opening question as
 * 13.1 use a 701-reference profile and must not be silently mixed with this one.
 */
export const CANONICAL_REFERENCE_PROFILE = {
  id: 'bhagavad-gita-700',
  label: 'Traditional 700-reference numbering',
  totalReferences: 700,
  rootSourceRevision: 407843,
  sourceTitle: 'Sanskrit Wikisource — भगवद्गीता',
  sourceUrl: 'https://sa.wikisource.org/wiki/भगवद्गीता',
  sourceLicense: 'CC BY-SA 4.0',
  sourceLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  attribution: 'Sanskrit Wikisource contributors, Bhagavad Gita (भगवद्गीता); chapter revisions and root revision are recorded for provenance.',
  contentIncluded: false
} as const;

export const CANONICAL_CHAPTER_SOURCE_REVISIONS = [
  343151,
  408369,
  216838,
  335464,
  413698,
  216842,
  416795,
  417779,
  334069,
  333448,
  333355,
  333675,
  216831,
  333879,
  371660,
  216848,
  216849,
  216850
] as const;

export interface ScriptureReference {
  profile: typeof CANONICAL_REFERENCE_PROFILE.id;
  chapter: number;
  verse: number;
  reference: string;
  chapterSourceRevision: number;
  chapterSourceUrl: string;
}

export const scriptureReferences: ScriptureReference[] = chapters.flatMap((chapter) => {
  const sourceRevision = CANONICAL_CHAPTER_SOURCE_REVISIONS[chapter.number - 1];
  return Array.from({ length: chapter.verseCount }, (_, index) => {
    const verse = index + 1;
    return {
      profile: CANONICAL_REFERENCE_PROFILE.id,
      chapter: chapter.number,
      verse,
      reference: `${chapter.number}.${verse}`,
      chapterSourceRevision: sourceRevision,
      chapterSourceUrl: `https://sa.wikisource.org/w/index.php?oldid=${sourceRevision}`
    };
  });
});

export function getChapterReferences(chapterNumber: number): ScriptureReference[] {
  return scriptureReferences.filter((reference) => reference.chapter === chapterNumber);
}
