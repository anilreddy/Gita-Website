import { describe, expect, it } from 'vitest';
import { chapters, TOTAL_VERSES } from './chapters';
import { wisdomTopics } from './topics';

describe('curated Gita metadata', () => {
  it('contains 18 chapters and the conventional 700-verse total', () => {
    expect(chapters).toHaveLength(18);
    expect(chapters.map((chapter) => chapter.number)).toEqual(Array.from({ length: 18 }, (_, index) => index + 1));
    expect(TOTAL_VERSES).toBe(700);
  });

  it('keeps topic references inside the published chapter numbering range', () => {
    for (const topic of wisdomTopics) {
      expect(topic.references.length).toBeGreaterThan(0);
      for (const reference of topic.references) {
        expect(reference.chapter).toBeGreaterThanOrEqual(1);
        expect(reference.chapter).toBeLessThanOrEqual(18);
        expect(reference.verse).toBeGreaterThanOrEqual(1);
        expect(reference.verse).toBeLessThanOrEqual(chapters[reference.chapter - 1].verseCount);
      }
    }
  });

  it('does not bundle verse text or translations as display-ready content', () => {
    expect(chapters.every((chapter) => !('verseText' in chapter) && !('translation' in chapter))).toBe(true);
  });
});
