import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPublishedDailyWisdom,
  fetchPublishedSearchResults,
  fetchPublishedVerse
} from './published-content';

const originalApiOrigin = process.env.API_INTERNAL_URL;

afterEach(() => {
  if (originalApiOrigin === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = originalApiOrigin;
});

describe('approved server content boundary', () => {
  it('does not make backend requests when no content service is configured', async () => {
    delete process.env.API_INTERNAL_URL;
    const fetcher: typeof fetch = vi.fn();

    await expect(fetchPublishedVerse(2, 47, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedDailyWisdom('te', fetcher)).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('accepts only the requested locale for published verses', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const fetcher: typeof fetch = vi.fn(async () => Response.json({
      chapter: 2,
      verse: 47,
      sanskrit: 'approved Sanskrit source',
      translation: 'approved Telugu translation',
      language: 'te'
    }));

    await expect(fetchPublishedVerse(2, 47, 'te', fetcher)).resolves.toMatchObject({
      chapter: 2,
      verse: 47,
      language: 'te',
      translation: 'approved Telugu translation'
    });
    await expect(fetchPublishedVerse(2, 47, 'hi', fetcher)).resolves.toBeNull();
  });

  it('rejects a daily selection in a different language', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const fetcher: typeof fetch = vi.fn(async () => Response.json({
      date: '2026-12-14T00:00:00Z',
      reference: { chapter: 2, verse: 47 },
      sanskrit: 'approved Sanskrit source',
      translation: 'English only',
      source: 'approved source edition',
      explanation: 'English only',
      reflection: 'English only',
      language: 'en'
    }));

    await expect(fetchPublishedDailyWisdom('te', fetcher)).resolves.toBeNull();
  });

  it('keeps backend search links same-locale and omits scripture snippets from result summaries', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const fetcher: typeof fetch = vi.fn(async () => Response.json({ items: [
      { type: 'chapter', title: 'साङ्ख्ययोग', description: '', href: '/te/gita/chapter-2' },
      { type: 'verse', title: '2:47', description: 'must not be shown as a guessed translation', reference: '2:47', href: '/te/gita/chapter-2/verse-47' },
      { type: 'topic', title: 'Karma', href: '/en/wisdom/karma-and-duty' }
    ] }));

    const results = await fetchPublishedSearchResults('కర్మ', 'te', fetcher);
    expect(results).toHaveLength(2);
    expect(results?.[0]).toMatchObject({ title: 'साङ्ख्ययोग', titleLanguage: 'sa', href: '/te/gita/chapter-2' });
    expect(results?.[1]).toMatchObject({
      title: 'శ్లోక సూచన 2:47',
      descriptionLanguage: 'te',
      contentPublished: true,
      href: '/te/gita/chapter-2/verse-47'
    });
    expect(results?.[1].description).not.toContain('must not be shown');
  });
});
