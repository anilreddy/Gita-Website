import { describe, expect, it, vi } from 'vitest';
import { ApiError, gitaApi } from './api';
import type { Locale } from '$lib/types/locale';

describe('same-origin content API client', () => {
  it('keeps verse requests on the current origin and preserves the requested locale', async () => {
    const fetcher: typeof fetch = vi.fn(async (input, init) => {
      expect(String(input)).toBe('/api/v1/verses/2/47?locale=te');
      expect(init?.credentials).toBe('same-origin');
      return Response.json({ chapter: 2, verse: 47, sanskrit: 'approved text', translation: null, language: 'te' });
    });

    const verse = await gitaApi.verse(2, 47, 'te', fetcher);
    expect(verse).toMatchObject({ chapter: 2, verse: 47, language: 'te', translation: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('keeps daily selections in their reviewed locale', async () => {
    const payload = {
      date: '2026-12-14T00:00:00Z',
      reference: { chapter: 2, verse: 47 },
      sanskrit: 'reviewed Sanskrit',
      translation: 'reviewed Telugu translation',
      source: 'Approved source edition',
      explanation: 'Reviewed explanation',
      reflection: 'Reviewed reflection',
      language: 'te' as Locale
    };
    const fetcher: typeof fetch = vi.fn(async () => Response.json(payload));

    await expect(gitaApi.dailyWisdom('te', fetcher)).resolves.toEqual(payload);
  });

  it('surfaces an API error code without fabricating a fallback response', async () => {
    const fetcher: typeof fetch = vi.fn(async () => Response.json(
      { error: { code: 'verse_not_found', message: 'No reviewed text is published.' } },
      { status: 404 }
    ));

    const error = await gitaApi.verse(2, 47, 'en', fetcher).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'verse_not_found' });
  });
});
