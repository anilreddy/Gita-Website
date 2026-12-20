import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchPublishedChapterVerses,
  fetchPublishedExplanation,
  fetchPublishedTranslation,
  fetchPublishedVerse,
  fetchPublishedWordMeanings
} from './published-content';
import { editorialErrorMessage } from './editorial-api';

const originalApiOrigin = process.env.API_INTERNAL_URL;

afterEach(() => {
  if (originalApiOrigin === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = originalApiOrigin;
});

function withBackend() {
  process.env.API_INTERNAL_URL = 'http://content.internal:8080';
}

function jsonFetcher(payload: unknown): typeof fetch {
  return vi.fn(async () => Response.json(payload)) as unknown as typeof fetch;
}

/**
 * Contributor -> reviewer -> publisher journey, frontend-enforceable half.
 *
 * The publish decision itself lives in the backend (Postgres workflow rules
 * enforced by repository.PublishEditorialDraft, with role checks in
 * backend/internal/httpapi), so no frontend test can prove a draft became
 * published. What the frontend can prove — and this file does — is the
 * published-vs-draft boundary: only payloads that exactly match the
 * requested chapter, verse, and locale are ever surfaced as published
 * content, and everything else fails closed to null without leaking draft
 * text. The full authenticated journey (OAuth/magic-link sign-in, reviewer
 * accept, publisher publish, public visibility) needs a live backend and
 * database and is covered only by the skipped Playwright spec in
 * tests/e2e/editorial-journey.spec.ts.
 */
describe('published-vs-draft gate', () => {
  it('surfaces only the exact requested verse as published', async () => {
    withBackend();
    const published = {
      chapter: 2,
      verse: 47,
      sanskrit: 'approved Sanskrit source',
      translation: 'approved Telugu translation',
      language: 'te'
    };
    await expect(
      fetchPublishedVerse(2, 47, 'te', jsonFetcher(published))
    ).resolves.toMatchObject({ chapter: 2, verse: 47, language: 'te' });

    // A draft for a neighbouring verse, chapter, or locale must not leak.
    for (const draft of [
      { ...published, verse: 48 },
      { ...published, chapter: 3 },
      { ...published, language: 'hi' }
    ]) {
      await expect(fetchPublishedVerse(2, 47, 'te', jsonFetcher(draft))).resolves.toBeNull();
    }
  });

  it('rejects mismatched translations, word meanings, and explanations', async () => {
    withBackend();
    const source = { id: 9, name: 'Approved source', license: 'CC BY 4.0' };
    const translation = {
      contentId: 'translation-1',
      chapter: 2,
      verse: 47,
      language: 'te',
      text: 'Reviewed text',
      version: 1,
      source,
      publishedAt: '2026-12-14T00:00:00Z'
    };
    const wordMeanings = {
      contentId: 'words-1',
      chapter: 2,
      verse: 47,
      language: 'te',
      version: 1,
      items: [{ wordOrder: 1, sanskritWord: 'कर्म', localizedMeaning: 'కర్మ' }],
      source,
      publishedAt: '2026-12-14T00:00:00Z'
    };
    const explanation = {
      contentId: 'explanation-1',
      chapter: 2,
      verse: 47,
      language: 'te',
      text: 'Reviewed explanation',
      interpretationType: 'simple_explanation',
      version: 1,
      source,
      publishedAt: '2026-12-14T00:00:00Z'
    };

    await expect(
      fetchPublishedTranslation(2, 47, 'te', jsonFetcher(translation))
    ).resolves.toMatchObject({ chapter: 2, verse: 47, language: 'te' });
    await expect(
      fetchPublishedWordMeanings(2, 47, 'te', jsonFetcher(wordMeanings))
    ).resolves.toMatchObject({ chapter: 2, verse: 47, language: 'te' });
    await expect(
      fetchPublishedExplanation(2, 47, 'te', jsonFetcher(explanation))
    ).resolves.toMatchObject({ chapter: 2, verse: 47, language: 'te' });

    // Each kind independently rejects a draft aimed at another reference.
    await expect(
      fetchPublishedTranslation(2, 47, 'te', jsonFetcher({ ...translation, verse: 48 }))
    ).resolves.toBeNull();
    await expect(
      fetchPublishedTranslation(2, 47, 'te', jsonFetcher({ ...translation, language: 'en' }))
    ).resolves.toBeNull();
    await expect(
      fetchPublishedWordMeanings(2, 47, 'te', jsonFetcher({ ...wordMeanings, chapter: 1 }))
    ).resolves.toBeNull();
    await expect(
      fetchPublishedExplanation(2, 47, 'te', jsonFetcher({ ...explanation, verse: 48 }))
    ).resolves.toBeNull();
  });

  it('fails closed with no backend, on backend errors, and filters chapter verse lists', async () => {
    delete process.env.API_INTERNAL_URL;
    const fetcher = vi.fn(async () => Response.json({})) as unknown as typeof fetch;
    await expect(fetchPublishedVerse(2, 47, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedTranslation(2, 47, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedWordMeanings(2, 47, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedExplanation(2, 47, 'te', fetcher)).resolves.toBeNull();
    await expect(fetchPublishedChapterVerses(2, 'te', fetcher)).resolves.toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();

    withBackend();
    const failing: typeof fetch = vi.fn(async () => {
      throw new Error('backend unavailable');
    }) as unknown as typeof fetch;
    await expect(fetchPublishedVerse(2, 47, 'te', failing)).resolves.toBeNull();
    await expect(fetchPublishedTranslation(2, 47, 'te', failing)).resolves.toBeNull();

    // A chapter verse list must not smuggle in another chapter or locale.
    const listed = await fetchPublishedChapterVerses(
      2,
      'te',
      jsonFetcher({
        items: [
          { chapter: 2, verse: 47, sanskrit: 'approved', translation: null, language: 'te' },
          { chapter: 2, verse: 48, sanskrit: 'approved', translation: null, language: 'te' },
          { chapter: 3, verse: 1, sanskrit: 'other chapter', translation: null, language: 'te' },
          { chapter: 2, verse: 47, sanskrit: 'other locale', translation: null, language: 'hi' }
        ]
      })
    );
    expect(listed.map((verse) => verse.verse)).toEqual([47, 48]);
    expect(listed.every((verse) => verse.chapter === 2 && verse.language === 'te')).toBe(true);
  });
});

describe('editorial RBAC error surface', () => {
  it.each([
    [401, null, 'Your editorial session expired. Sign in again.'],
    [403, null, 'Your role does not permit this editorial action.'],
    [502, null, 'The editorial service is unavailable.'],
    [503, null, 'The editorial service is unavailable.'],
    [500, null, 'The editorial request could not be completed.']
  ])('maps status %s to a role-safe message', (status, data, message) => {
    expect(editorialErrorMessage(data, status)).toBe(message);
  });

  it('prefers the server error message and never leaks a role list', () => {
    expect(
      editorialErrorMessage({ error: { message: 'A publisher role is required.' } }, 403)
    ).toBe('A publisher role is required.');
    expect(editorialErrorMessage({ error: 'not-an-object' }, 403)).toBe(
      'Your role does not permit this editorial action.'
    );
  });
});
