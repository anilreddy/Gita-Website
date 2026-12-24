import { describe, expect, it } from 'vitest';
import type { AuthSession } from '@aws-amplifygen3/backend-client-js';
import { GET, PUT } from './+server';

const siteURL = new URL('https://gita.example/api/community/profile');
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

function makeEvent(request: Request, amplifySession: AuthSession | null = null) {
  const headers: Record<string, string> = {};
  return {
    event: {
      fetch: globalThis.fetch,
      locals: { amplifySession },
      platform: {
        env: {
          AMPLIFY_BACKEND_URL: 'https://backend.example',
          AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'gita-publishable-key',
        },
      },
      request,
      setHeaders: (value: Record<string, string>) => Object.assign(headers, value),
      url: siteURL,
    } as unknown as Parameters<typeof PUT>[0],
    headers,
  };
}

describe('Amplify profile API boundary', () => {
  it('does not read profile data without an authenticated server session', async () => {
    const mock = makeEvent(new Request(siteURL));
    const response = await GET(mock.event as Parameters<typeof GET>[0]);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'authentication_required' });
    expect(mock.headers).toEqual({ 'cache-control': 'no-store' });
  });

  it('rejects cross-origin profile writes before reading the request body', async () => {
    const mock = makeEvent(
      new Request(siteURL, {
        method: 'PUT',
        headers: {
          origin: 'https://attacker.example',
          'content-type': 'application/json',
        },
        body: '{"displayName":"Reader","preferredLocale":"en"}',
      }),
      session,
    );
    const response = await PUT(mock.event);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'same_origin_required' });
  });

  it('requires JSON and an authenticated session for same-origin writes', async () => {
    const mock = makeEvent(
      new Request(siteURL, {
        method: 'PUT',
        headers: { origin: siteURL.origin, 'content-type': 'text/plain' },
        body: 'not JSON',
      }),
    );
    const response = await PUT(mock.event);

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: 'json_required' });
  });

  it('bounds request bodies before parsing user profile input', async () => {
    const body = JSON.stringify({
      displayName: 'x'.repeat(9_000),
      preferredLocale: 'en',
    });
    const mock = makeEvent(
      new Request(siteURL, {
        method: 'PUT',
        headers: { origin: siteURL.origin, 'content-type': 'application/json' },
        body,
      }),
      session,
    );
    const response = await PUT(mock.event);

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: 'profile_too_large' });
  });
});
