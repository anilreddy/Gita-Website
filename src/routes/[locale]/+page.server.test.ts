import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

describe('localized landing callback response', () => {
  it('marks Amplify callback landing pages as uncacheable', async () => {
    const headers: Record<string, string> = {};
    const result = await load({
      fetch: globalThis.fetch,
      params: { locale: 'en' },
      platform: { env: {} },
      url: new URL(
        'https://gita.example/en?amplifygen3_code=single-use&amplifygen3_return=L2VuL2NvbW11bml0eQ%3D%3D',
      ),
      setHeaders: (value: Record<string, string>) => Object.assign(headers, value),
    } as unknown as Parameters<typeof load>[0]);

    expect(headers).toEqual({ 'cache-control': 'no-store' });
    expect(result).toMatchObject({
      dailyWisdom: null,
      wisdomCategories: expect.any(Array),
    });
  });
});
