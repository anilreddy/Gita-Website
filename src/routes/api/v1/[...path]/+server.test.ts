import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './+server';

const previousOrigin = process.env.API_INTERNAL_URL;

afterEach(() => {
  vi.unstubAllGlobals();
  if (previousOrigin === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = previousOrigin;
});

function event(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    search?: string;
    platform?: App.Platform;
    headers?: Record<string, string>;
    body?: string;
    clientAddress?: string;
  } = {},
) {
  const method = options.method ?? 'GET';
  const url = new URL(
    `https://gita.example/api/v1/${path}${options.search ?? ''}`,
  );
  return {
    params: { path },
    url,
    platform: options.platform,
    getClientAddress: () => options.clientAddress ?? '203.0.113.7',
    request: new Request(url, {
      method,
      headers: options.headers,
      ...(method === 'POST' ? { body: options.body ?? '{}' } : {}),
    }),
  } as Parameters<typeof GET>[0];
}

describe('same-origin API proxy', () => {
  it('rejects paths outside the public and community allowlists before making a request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const response = await GET(event('admin/export'));

    expect(response.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      error: { code: 'not_found' },
    });
  });

  it('proxies published reads and community endpoints but never exposes editorial APIs', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const paths = [
      'languages/completeness',
      'languages/te/completeness',
      'chapters/2/translations/te',
      'chapters/2/verses/47/translations',
      'chapters/2/verses/47/translations/te',
      'chapters/2/verses/47/word-meanings/te',
      'chapters/2/verses/47/explanations/te',
      'community/auth/config',
      'community/me',
      'community/translations/compare/2/47',
      'community/suggestions',
      'assistant/status',
    ];
    const proxiedURLs: string[] = [];
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      proxiedURLs.push(String(input));
      return Response.json({ items: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    for (const path of paths) {
      const response = await GET(event(path));
      expect(response.status, path).toBe(200);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(paths.length);
    expect(proxiedURLs).toEqual(
      paths.map((path) => `https://content.internal:8443/api/v1/${path}`),
    );

    for (const path of [
      'editorial/content',
      'editorial/community-suggestions',
      'admin/scripture/integrity',
    ]) {
      const response = await GET(event(path));
      expect(response.status, path).toBe(404);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(paths.length);
  });

  it('proxies localized assistant suggestions without caching them', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      expect(String(input)).toBe(
        'https://content.internal:8443/api/v1/assistant/suggestions?locale=te',
      );
      return Response.json({ locale: 'te', items: [] }, {
        headers: { 'cache-control': 'public, max-age=3600' },
      });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const response = await GET(event('assistant/suggestions', { search: '?locale=te' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(await response.json()).toMatchObject({ locale: 'te' });
  });

  it('forwards only a validated assistant session and never community cookies', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const forwarded: { url: string; headers: Headers; body: BodyInit | null | undefined }[] = [];
    const fetchSpy = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      forwarded.push({ url: String(input), headers: new Headers(init?.headers), body: init?.body });
      return Response.json({ answer: 'Grounded [S1].', citations: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const response = await POST(event('assistant/chat', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-assistant-session': '0123456789abcdef0123456789abcdef',
        cookie: 'gita_community_session=must-not-forward',
        'x-csrf-token': 'must-not-forward',
      },
      body: '{"locale":"en","question":"karma","history":[]}',
      clientAddress: '203.0.113.21',
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(fetchSpy).toHaveBeenCalledOnce();
    const forwardedRequest = forwarded[0];
    expect(forwardedRequest?.url).toBe('https://content.internal:8443/api/v1/assistant/chat');
    expect(forwardedRequest?.headers.get('x-assistant-session')).toBe('0123456789abcdef0123456789abcdef');
    expect(forwardedRequest?.headers.get('cookie')).toBeNull();
    expect(forwardedRequest?.headers.get('origin')).toBeNull();
    expect(forwardedRequest?.headers.get('x-csrf-token')).toBeNull();
    expect(forwardedRequest?.headers.get('x-forwarded-for')).toBe('203.0.113.21');
    expect(forwardedRequest?.body).toBe('{"locale":"en","question":"karma","history":[]}');
  });

  it('does not forward malformed assistant session identifiers', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const fetchSpy = vi.fn(async (_input: URL | RequestInfo, init?: RequestInit) => {
      expect(new Headers(init?.headers).has('x-assistant-session')).toBe(false);
      return Response.json({ answer: 'Grounded [S1].', citations: [] });
    });
    vi.stubGlobal('fetch', fetchSpy);
    const response = await POST(event('assistant/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-assistant-session': 'bad token' },
      body: '{"locale":"en","question":"karma","history":[]}',
    }));
    expect(response.status).toBe(200);
  });

  it('proxies only allowlisted POST requests and forwards only community cookies and CSRF headers', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const fetchSpy = vi.fn(
      async (input: URL | RequestInfo, init?: RequestInit) => {
        expect(String(input)).toBe(
          'https://content.internal:8443/api/v1/community/auth/email',
        );
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('origin')).toBe(
          'https://gita.example',
        );
        expect(new Headers(init?.headers).get('x-csrf-token')).toBe(
          'csrf-preview',
        );
        expect(new Headers(init?.headers).get('x-forwarded-for')).toBe(
          '203.0.113.19',
        );
        expect(new Headers(init?.headers).get('cookie')).toBe(
          'gita_community_session=session; gita_community_csrf=csrf',
        );
        expect(init?.body).toBe('{"email":"reader@example.org"}');
        return Response.json(
          {
            message:
              'If this address can receive a sign-in link, a message will arrive shortly.',
          },
          {
            status: 202,
            headers: {
              'set-cookie': 'gita_community_session=opaque; Path=/; HttpOnly',
            },
          },
        );
      },
    );
    vi.stubGlobal('fetch', fetchSpy);

    const response = await POST(
      event('community/auth/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://gita.example',
          'x-csrf-token': 'csrf-preview',
          cookie:
            'editorial-key=must-not-forward; gita_community_session=session; gita_community_csrf=csrf',
          'x-forwarded-for': '198.51.100.99',
        },
        body: '{"email":"reader@example.org"}',
        clientAddress: '203.0.113.19',
      }),
    );
    expect(response.status).toBe(202);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('set-cookie')).toContain(
      'gita_community_session=opaque',
    );
  });

  it('does not proxy moderation or arbitrary mutation routes', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const response = await POST(
      event(
        'editorial/community-suggestions/123e4567-e89b-12d3-a456-426614174000/moderate',
        { method: 'POST' },
      ),
    );
    expect(response.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('preserves read query strings and safe response headers', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal:8443';
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      expect(String(input)).toBe(
        'https://content.internal:8443/api/v1/verses/2/47?locale=te',
      );
      return Response.json(
        { chapter: 2, verse: 47, language: 'te' },
        {
          headers: {
            'cache-control': 'public, max-age=60',
            'x-request-id': 'req-test',
          },
        },
      );
    });
    vi.stubGlobal('fetch', fetchSpy);

    const response = await GET(event('verses/2/47', { search: '?locale=te' }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(response.headers.get('x-request-id')).toBe('req-test');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.json()).toMatchObject({
      chapter: 2,
      verse: 47,
      language: 'te',
    });
  });

  it('uses Cloudflare runtime bindings without leaking build-time process variables', async () => {
    process.env.API_INTERNAL_URL = 'https://wrong-build-time-origin.example';
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      expect(String(input)).toBe(
        'https://worker.internal/api/v1/content/manifest',
      );
      return Response.json({ schemaVersion: 1 });
    });
    vi.stubGlobal('fetch', fetchSpy);

    const response = await GET(
      event('content/manifest', {
        platform: { env: { API_INTERNAL_URL: 'https://worker.internal' } },
      }),
    );
    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('returns not configured instead of targeting localhost when a Worker binding is absent', async () => {
    delete process.env.API_INTERNAL_URL;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const response = await GET(
      event('content/manifest', { platform: { env: {} } }),
    );
    expect(response.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('allows only the Google authorization redirect and same-origin callback redirects', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal';
    const googleFetch = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: {
            location:
              'https://accounts.google.com/o/oauth2/v2/auth?client_id=public',
          },
        }),
    );
    vi.stubGlobal('fetch', googleFetch);
    const googleResponse = await GET(event('community/auth/google/start'));
    expect(googleResponse.status).toBe(302);
    expect(googleResponse.headers.get('location')).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth?client_id=public',
    );

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(null, {
            status: 303,
            headers: { location: 'https://attacker.example/' },
          }),
      ),
    );
    const invalid = await GET(event('community/auth/google/callback'));
    expect(invalid.status).toBe(502);

    for (const location of [
      'https://accounts.google.com:8443/o/oauth2/v2/auth?client_id=public',
      'https://user@accounts.google.com/o/oauth2/v2/auth?client_id=public',
    ]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(null, { status: 302, headers: { location } }),
        ),
      );
      const unsafe = await GET(event('community/auth/google/start'));
      expect(unsafe.status).toBe(502);
    }
  });

  it('rejects non-JSON and oversized bodies before proxying', async () => {
    process.env.API_INTERNAL_URL = 'https://content.internal';
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const wrongType = await POST(
      event('community/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/jsonp' },
        body: '{}',
      }),
    );
    expect(wrongType.status).toBe(415);

    const oversized = await POST(
      event('community/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'x'.repeat(64 * 1024 + 1),
      }),
    );
    expect(oversized.status).toBe(413);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns a generic gateway response when the backend is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('sensitive backend address')),
    );
    const response = await GET(event('content/manifest'));

    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body).toMatchObject({ error: { code: 'upstream_unavailable' } });
    expect(JSON.stringify(body)).not.toContain('sensitive backend address');
  });
});
