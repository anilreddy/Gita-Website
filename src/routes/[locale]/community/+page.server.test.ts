import { describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

function event(
  url: string,
  responses: Map<string, Response>,
  platform?: unknown,
) {
  const requests: string[] = [];
  const requestOptions: (RequestInit | undefined)[] = [];
  const headers: Record<string, string> = {};
  const fetcher = vi.fn(
    async (input: RequestInfo | URL, options?: RequestInit) => {
      const path = String(input);
      requests.push(path);
      requestOptions.push(options);
      return responses.get(path) ?? Response.json({}, { status: 404 });
    },
  );
  return {
    value: {
      fetch: fetcher,
      params: { locale: 'te' },
      url: new URL(url),
      platform,
      locals: { amplifySession: null },
      setHeaders: (value: Record<string, string>) =>
        Object.assign(headers, value),
    } as unknown as Parameters<typeof load>[0],
    requests,
    requestOptions,
    headers,
    fetcher,
  };
}

function amplifySession() {
  return {
    access_token: 'signed-user-access-token',
    refresh_token: '',
    expires_at: 1_800_000_000,
    expires_in: 3_600,
    token_type: 'bearer',
    user: {
      id: 'amplify-user-1',
      email: 'reader@example.org',
      name: 'Reader',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  } as unknown as NonNullable<
    Parameters<typeof load>[0]['locals']['amplifySession']
  >;
}

const translation = {
  contentId: '123e4567-e89b-12d3-a456-426614174000',
  chapter: 2,
  verse: 47,
  language: 'te',
  text: 'ప్రజా హక్కులు పరిశీలించిన అనువాదం',
  version: 1,
  translator: 'Gita editors',
  isAiAssisted: false,
  licenseReference: 'CC BY-SA 4.0',
  source: {
    id: 12,
    name: 'Public source',
    license: 'CC BY-SA 4.0',
    attribution: 'Public source attribution',
  },
  publishedAt: '2026-01-01T00:00:00Z',
};

describe('community page load', () => {
  it('loads public comparison through the same-origin API and keeps auth responses uncached', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: true,
          submissionsEnabled: true,
        }),
      ],
      [
        '/api/v1/community/me',
        Response.json(
          { error: { code: 'community_authentication_required' } },
          { status: 401 },
        ),
      ],
      [
        '/api/v1/community/translations/compare/2/47',
        Response.json({
          verse: {
            chapter: 2,
            verse: 47,
            sanskrit: 'कर्मण्येवाधिकारस्ते',
            language: 'en',
          },
          translations: [translation],
        }),
      ],
    ]);
    const mock = event(
      'https://gita.example/te/community?chapter=2&verse=47',
      responses,
    );

    const result = await load(mock.value);

    expect(result).toMatchObject({
      locale: 'te',
      initialChapter: 2,
      initialVerse: 47,
      user: null,
      comparison: { translations: [translation] },
      comparisonNotPublic: false,
      authResult: null,
    });
    expect(mock.requests).toEqual([
      '/api/v1/community/auth/config',
      '/api/v1/community/me',
      '/api/v1/community/translations/compare/2/47',
    ]);
    expect(mock.headers).toMatchObject({ 'cache-control': 'no-store' });
    expect(
      mock.requestOptions.every((options) => options?.cache === 'no-store'),
    ).toBe(true);
  });

  it('loads suggestion history only for an authenticated community user', async () => {
    const user = {
      id: '123e4567-e89b-12d3-a456-426614174001',
      email: 'reader@example.org',
      displayName: 'Reader',
      preferredLocale: 'te',
      createdAt: '2026-01-01T00:00:00Z',
    };
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: true,
          emailMagicLinkEnabled: false,
          submissionsEnabled: true,
        }),
      ],
      ['/api/v1/community/me', Response.json({ user })],
      [
        '/api/v1/community/suggestions',
        Response.json({ items: [{ id: 'suggestion-1', status: 'pending' }] }),
      ],
    ]);
    const mock = event(
      'https://gita.example/te/community?auth=success',
      responses,
    );

    const result = await load(mock.value);

    expect(result).toMatchObject({
      locale: 'te',
      user,
      suggestions: [{ id: 'suggestion-1' }],
      authResult: 'success',
    });
    expect(mock.requests).not.toContain(
      '/api/v1/community/translations/compare/2/47',
    );
    expect(mock.requests).toContain('/api/v1/community/suggestions');
  });

  it('recognizes the namespaced Amplify sign-in result', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const mock = event(
      'https://gita.example/te/community?amplify_auth=success',
      responses,
    );
    mock.value.locals.amplifySession = amplifySession();

    const result = await load(mock.value);

    expect(result).toMatchObject({ authResult: 'success' });
  });

  it('requests the Go bridge only when Amplify, API, and shared secret are configured', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const bridgeSecret = 'b'.repeat(40);
    const platform = {
      env: {
        API_INTERNAL_URL: 'https://go.internal',
        COMMUNITY_IDENTITY_BRIDGE_SECRET: bridgeSecret,
        AMPLIFY_BACKEND_URL: 'https://auth.example.test',
        AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publishable-key',
      },
    };
    const mock = event(
      'https://gita.example/te/community?amplify_auth=success',
      responses,
      platform,
    );
    mock.value.locals.amplifySession = amplifySession();

    const result = await load(mock.value);

    expect(result).toMatchObject({
      amplifyBridgeRequired: true,
      amplifyBridgeUnavailable: false,
      apiConfigured: true,
      authResult: 'success',
    });
    expect(JSON.stringify(result)).not.toContain(bridgeSecret);
  });

  it('does not request identity bridging when the shared secret is not configured', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const mock = event(
      'https://gita.example/te/community?amplify_auth=success',
      responses,
      {
        env: {
          API_INTERNAL_URL: 'https://go.internal',
          AMPLIFY_BACKEND_URL: 'https://auth.example.test',
          AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publishable-key',
        },
      },
    );
    mock.value.locals.amplifySession = amplifySession();

    const result = await load(mock.value);

    expect(result).toMatchObject({
      amplifyBridgeRequired: false,
      amplifyBridgeUnavailable: true,
      apiConfigured: true,
    });
  });

  it('does not treat a success query parameter as authentication', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const mock = event(
      'https://gita.example/te/community?amplify_auth=success',
      responses,
    );

    const result = await load(mock.value);

    expect(result).toMatchObject({ authResult: 'error' });
  });

  it('maps provider callback errors to a safe localized message state', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const mock = event(
      'https://gita.example/te/community?amplify_auth=success&error=access_denied&error_description=Provider+denied',
      responses,
    );
    mock.value.locals.amplifySession = amplifySession();

    const result = await load(mock.value);

    expect(result).toMatchObject({ authResult: 'error' });
  });

  it('does not request arbitrary verse references outside the published Gita bounds', async () => {
    const responses = new Map<string, Response>([
      [
        '/api/v1/community/auth/config',
        Response.json({
          googleEnabled: false,
          emailMagicLinkEnabled: false,
          submissionsEnabled: false,
        }),
      ],
      ['/api/v1/community/me', Response.json({}, { status: 401 })],
    ]);
    const mock = event(
      'https://gita.example/te/community?chapter=99&verse=999',
      responses,
    );

    const result = await load(mock.value);

    expect(result).toMatchObject({
      initialChapter: 2,
      initialVerse: 47,
      comparison: null,
    });
    expect(
      mock.requests.some((path) => path.includes('translations/compare')),
    ).toBe(false);
  });
});
