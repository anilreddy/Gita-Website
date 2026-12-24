import { describe, expect, it } from 'vitest';
import type { AuthSession } from '@aws-amplifygen3/backend-client-js';
import {
  getOrCreateCommunityProfile,
  toAmplifyCommunityAccount,
  validateProfileInput,
  type CommunityProfileRow,
} from './community-profile';

const session: AuthSession = {
  access_token:
    'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJ1c2VyLTEyMyIsImF1ZCI6ImF1dGhlbnRpY2F0ZWQifQ.signature',
  refresh_token: '',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'user-123',
    email: 'reader@example.org',
    name: 'Reader',
    created_at: '2026-01-01T00:00:00.000Z',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
  },
};

const profile: CommunityProfileRow = {
  user_id: session.user.id,
  display_name: 'Reader',
  preferred_locale: 'te',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

describe('Community profile boundary', () => {
  it('uses the signed-in JWT and owner default when creating a profile', async () => {
    const requests: { url: URL; method: string; headers: Headers; body: string }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      const body = await request.text();
      requests.push({
        url,
        method: request.method,
        headers: request.headers,
        body,
      });

      if (request.method === 'GET') return Response.json([]);
      if (request.method === 'POST') return Response.json([profile], { status: 201 });
      return Response.json({ message: 'unexpected request' }, { status: 500 });
    };

    const result = await getOrCreateCommunityProfile(
      { url: 'https://backend.example', publishableKey: 'gita-publishable-key' },
      session,
      'te',
      fetcher,
    );

    expect(result).toEqual(profile);
    const insert = requests.find((request) => request.method === 'POST');
    expect(insert).toBeDefined();
    expect(insert?.headers.get('apikey')).toBe('gita-publishable-key');
    expect(insert?.headers.get('authorization')).toBe(`Bearer ${session.access_token}`);
    expect(insert?.url.searchParams.get('on_conflict')).toBe('user_id');
    expect(insert?.headers.get('prefer')).toContain('resolution=ignore-duplicates');
    expect(JSON.parse(insert?.body ?? '{}')).toEqual({
      display_name: 'Reader',
      preferred_locale: 'te',
    });
    expect(JSON.parse(insert?.body ?? '{}')).not.toHaveProperty('user_id');
  });

  it('validates profile edits and rejects attempts to write identity fields', () => {
    expect(
      validateProfileInput({
        displayName: '  Gita reader  ',
        preferredLocale: 'hi',
      }),
    ).toEqual({ displayName: 'Gita reader', preferredLocale: 'hi' });

    expect(
      validateProfileInput({
        displayName: 'Reader',
        preferredLocale: 'en',
        user_id: 'somebody-else',
      }),
    ).toBeNull();
    expect(
      validateProfileInput({ displayName: '   ', preferredLocale: 'en' }),
    ).toBeNull();
    expect(
      validateProfileInput({
        displayName: 'R'.repeat(81),
        preferredLocale: 'en',
      }),
    ).toBeNull();
    expect(
      validateProfileInput({ displayName: 'Reader', preferredLocale: 'fr' }),
    ).toBeNull();
  });

  it('maps only the owner profile and validated locale into page data', () => {
    expect(toAmplifyCommunityAccount(session, profile)).toEqual({
      id: 'user-123',
      email: 'reader@example.org',
      displayName: 'Reader',
      preferredLocale: 'te',
      createdAt: '2026-01-01T00:00:00.000Z',
      profileReady: true,
    });
    expect(
      toAmplifyCommunityAccount(session, {
        ...profile,
        preferred_locale: 'not-a-locale',
      }),
    ).toMatchObject({ preferredLocale: 'en', profileReady: true });
  });
});
