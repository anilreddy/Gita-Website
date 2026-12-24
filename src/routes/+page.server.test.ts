import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

describe('root callback landing', () => {
  it('keeps Amplify single-use redirect parameters across the locale redirect', () => {
    const headers: Record<string, string> = {};
    const url = new URL(
      'https://gita.example/?amplifygen3_code=one-time&amplifygen3_return=L2VuL2NvbW11bml0eQ%3D%3D&error=denied&campaign=ignored',
    );

    try {
      load({
        url,
        setHeaders: (value: Record<string, string>) =>
          Object.assign(headers, value),
      } as unknown as Parameters<typeof load>[0]);
      throw new Error('Expected the root route to redirect.');
    } catch (error) {
      expect(error).toMatchObject({
        status: 307,
        location:
          '/en?amplifygen3_code=one-time&amplifygen3_return=L2VuL2NvbW11bml0eQ%3D%3D&error=denied',
      });
    }

    expect(headers).toEqual({ 'cache-control': 'no-store' });
  });

  it('does not forward unrelated query parameters', () => {
    try {
      load({
        url: new URL('https://gita.example/?next=https://attacker.example'),
        setHeaders: () => undefined,
      } as unknown as Parameters<typeof load>[0]);
      throw new Error('Expected the root route to redirect.');
    } catch (error) {
      expect(error).toMatchObject({ status: 307, location: '/en' });
    }
  });
});
