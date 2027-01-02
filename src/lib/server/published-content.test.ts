import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchLanguageCompleteness,
  fetchPublishedDailyWisdom,
  fetchPublishedChapterTranslation,
  fetchPublishedExplanation,
  fetchPublishedSearchResults,
  fetchPublishedTranslation,
  fetchPublishedVerse,
  fetchPublishedVerseTranslationLanguages,
  fetchPublishedWordMeanings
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
      translation: null,
      source: null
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

  it('accepts valid daily wisdom payloads and safely rejects malformed dates and references', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const valid = {
      date: '2026-12-14T00:00:00Z',
      reference: { chapter: 2, verse: 47 },
      sanskrit: 'approved Sanskrit source',
      transliteration: null,
      translation: 'Reviewed translation',
      source: 'approved source edition',
      explanation: 'Reviewed explanation',
      reflection: 'Reviewed reflection',
      language: 'en'
    };
    const fetcher: typeof fetch = vi.fn(async () => Response.json(valid));

    await expect(fetchPublishedDailyWisdom('en', fetcher, undefined, '2026-12-14')).resolves.toMatchObject({
      date: '2026-12-14',
      reference: valid.reference,
      language: 'en'
    });

    await expect(fetchPublishedDailyWisdom('en', fetcher, undefined, '2026-12-15')).resolves.toBeNull();

    const malformedFetcher: typeof fetch = vi.fn(async () => Response.json({
      ...valid,
      date: 'not-a-date'
    }));
    await expect(fetchPublishedDailyWisdom('en', malformedFetcher)).resolves.toBeNull();

    const invalidReferenceFetcher: typeof fetch = vi.fn(async () => Response.json({
      ...valid,
      reference: { chapter: 99, verse: 47 }
    }));
    await expect(fetchPublishedDailyWisdom('en', invalidReferenceFetcher)).resolves.toBeNull();
  });

  it('accepts only exact-reference published translations, word meanings, and explanations', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const source = { id: 9, name: 'Approved source', license: 'CC BY 4.0', attribution: 'Required attribution' };
    const fetcher: typeof fetch = vi.fn(async (input) => {
      const path = String(input);
      if (path.endsWith('/chapters/2/translations/te')) {
        return Response.json({ contentId: 'chapter-translation-1', chapter: 2, language: 'te', title: 'తెలుగు అధ్యాయం', summary: 'Reviewed chapter summary', introduction: 'Reviewed introduction', keyConcepts: ['ధర్మం'], learningObjectives: ['ధర్మాన్ని తెలుసుకోండి'], version: 1, isAiAssisted: false, source, attribution: 'Required attribution', publishedAt: '2026-12-14T00:00:00Z' });
      }
      if (path.endsWith('/translations/te')) {
        return Response.json({ contentId: 'translation-1', chapter: 2, verse: 47, language: 'te', text: 'Reviewed text', version: 1, translator: 'Reviewer', isAiAssisted: false, licenseReference: 'CC BY 4.0', source, publishedAt: '2026-12-14T00:00:00Z' });
      }
      if (path.endsWith('/word-meanings/te')) {
        return Response.json({ contentId: 'words-1', chapter: 2, verse: 47, language: 'te', version: 1, isAiAssisted: false, items: [{ wordOrder: 1, sanskritWord: 'कर्म', localizedMeaning: 'కర్మ' }], source, attribution: 'Required attribution', publishedAt: '2026-12-14T00:00:00Z' });
      }
      if (path.endsWith('/explanations/te')) {
        return Response.json({ contentId: 'explanation-1', chapter: 2, verse: 48, language: 'te', text: 'Wrong reference', interpretationType: 'simple_explanation', version: 1, author: 'Reviewer', isAiAssisted: false, source, attribution: 'Required attribution', publishedAt: '2026-12-14T00:00:00Z' });
      }
      return Response.json({ items: [] });
    });

    await expect(fetchPublishedTranslation(2, 47, 'te', fetcher)).resolves.toMatchObject({
      chapter: 2, verse: 47, language: 'te', source: { license: 'CC BY 4.0' }
    });
    await expect(fetchPublishedChapterTranslation(2, 'te', fetcher)).resolves.toMatchObject({
      chapter: 2, language: 'te', summary: 'Reviewed chapter summary', isAiAssisted: false
    });
    await expect(fetchPublishedChapterTranslation(3, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedWordMeanings(2, 47, 'te', fetcher)).resolves.toMatchObject({
      chapter: 2, verse: 47, language: 'te', items: [{ sanskritWord: 'कर्म' }]
    });
    await expect(fetchPublishedExplanation(2, 47, 'te', fetcher)).resolves.toBeNull();
  });

  it('reports only supported languages and coherent completeness records', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const fetcher: typeof fetch = vi.fn(async (input) => {
      if (String(input).endsWith('/translations')) {
        return Response.json({ items: [
          { chapter: 2, verse: 47, language: 'te' },
          { chapter: 2, verse: 47, language: 'en' },
          { chapter: 2, verse: 48, language: 'hi' },
          { chapter: 2, verse: 47, language: 'fr' }
        ] });
      }
      return Response.json({ items: [
        { languageCode: 'te', name: 'Telugu', nativeName: 'తెలుగు', totalVerses: 700, publishedVerses: 2, wordMeaningCoverage: 0.14, explanationCoverage: 0 },
        { languageCode: 'en', name: 'English', nativeName: 'English', totalVerses: 700, publishedVerses: 1, wordMeaningCoverage: 0, explanationCoverage: 0 },
        { languageCode: 'hi', name: 'Hindi', nativeName: 'हिन्दी', totalVerses: 700, publishedVerses: 701, wordMeaningCoverage: 0, explanationCoverage: 0 },
        { languageCode: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', totalVerses: 700, publishedVerses: -1, wordMeaningCoverage: 0, explanationCoverage: 0 },
        { languageCode: 'ta', name: 'Tamil', nativeName: 'தமிழ்', totalVerses: 700, publishedVerses: 0, wordMeaningCoverage: 101, explanationCoverage: 0 },
        { languageCode: 'fr', name: 'French', nativeName: 'Français', totalVerses: 700, publishedVerses: 0, wordMeaningCoverage: 0, explanationCoverage: 0 }
      ] });
    });

    await expect(fetchPublishedVerseTranslationLanguages(2, 47, fetcher)).resolves.toEqual(['en', 'te']);
    await expect(fetchLanguageCompleteness(fetcher)).resolves.toMatchObject([
      { languageCode: 'en', totalVerses: 700, publishedVerses: 1 },
      { languageCode: 'te', totalVerses: 700, publishedVerses: 2 }
    ]);
  });

  it('keeps backend search links same-locale and omits scripture snippets from result summaries', async () => {
    process.env.API_INTERNAL_URL = 'http://content.internal:8080';
    const fetcher: typeof fetch = vi.fn(async () => Response.json({ items: [
      { type: 'chapter', title: 'साङ्ख्ययोग', description: '', href: '/te/gita/chapter-2' },
      { type: 'verse', title: '2:47', description: 'must not be shown as a guessed translation', reference: '2:47', href: '/te/gita/chapter-2/verse-47' },
      { type: 'verse_explanation', title: 'Reviewed explanation', description: 'Context', reference: '2:47', href: '/te/gita/chapter-2/verse-47', author: 'Reviewer', source: 'Approved source', license: 'CC BY 4.0' },
      { type: 'topic', title: 'Karma', href: '/en/wisdom/karma-and-duty' }
    ] }));

    const results = await fetchPublishedSearchResults('కర్మ', 'te', fetcher);
    expect(results).toHaveLength(3);
    expect(results?.[0]).toMatchObject({ title: 'साङ्ख्ययोग', titleLanguage: 'sa', href: '/te/gita/chapter-2' });
    expect(results?.[1]).toMatchObject({
      title: 'శ్లోక సూచన 2:47',
      descriptionLanguage: 'te',
      contentPublished: true,
      href: '/te/gita/chapter-2/verse-47'
    });
    expect(results?.[1].description).not.toContain('must not be shown');
    expect(results?.[2]).toMatchObject({
      type: 'verse_explanation',
      description: 'రచయిత: Reviewer',
      author: 'Reviewer',
      source: 'Approved source',
      license: 'CC BY 4.0'
    });
  });
});
