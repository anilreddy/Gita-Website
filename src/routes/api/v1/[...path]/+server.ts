import type { RequestEvent, RequestHandler } from '@sveltejs/kit';
import { apiInternalURL, serverBindings } from '$lib/server/runtime-env';

const chapterPath = '(?:[1-9]|1[0-8])';
const versePath = '\\d{1,3}';
const localePath = '(?:en|te|hi|kn|ta|ml)';
const uuidPath = '[0-9a-fA-F-]{36}';
const allowedGetPath = new RegExp(
  `^(?:health|ready|languages(?:/completeness|/${localePath}/completeness)?|chapters(?:/${chapterPath}(?:/verses(?:/${versePath}/(?:translations(?:/${localePath})?|word-meanings/${localePath}|explanations/${localePath}))?|/translations/${localePath})?)?|verses/${chapterPath}/${versePath}|wisdom/(?:topics(?:/[a-z0-9]+(?:-[a-z0-9]+)*)?|categories(?:/[a-z0-9]+(?:-[a-z0-9]+)*)?)|daily-wisdom|search|content/manifest|assistant/(?:status|suggestions)|community/auth/config|community/auth/google/(?:start|callback)|community/me|community/translations/compare/${chapterPath}/${versePath}|community/suggestions)$`,
);
const allowedPostPath = new RegExp(
  `^(?:assistant/chat|community/auth/email(?:/verify)?|community/auth/logout|community/profile|community/suggestions|community/suggestions/${uuidPath}/withdraw)$`,
);
const fallbackApiOrigin = 'http://127.0.0.1:8080';
const forwardedCookieNames = new Set([
  'gita_community_session',
  'gita_community_csrf',
  'gita_community_oauth_state',
]);
const maximumBodyBytes = 64 * 1024;

export const GET: RequestHandler = async (event) => proxy(event, 'GET');
export const POST: RequestHandler = async (event) => proxy(event, 'POST');

async function proxy(
  event: RequestEvent,
  method: 'GET' | 'POST',
): Promise<Response> {
  const path = event.params.path ?? '';
  const allowed =
    method === 'GET' ? allowedGetPath.test(path) : allowedPostPath.test(path);
  if (!allowed) {
    return Response.json(
      { error: { code: 'not_found', message: 'API route not found.' } },
      { status: 404, headers: { 'cache-control': 'no-store' } },
    );
  }

  const configuredOrigin = apiInternalURL(serverBindings(event.platform));
  const origin =
    configuredOrigin || (event.platform ? null : fallbackApiOrigin);
  if (!origin)
    return upstreamUnavailable(503, 'The content service is not configured.');

  let target: URL;
  try {
    const apiOrigin = new URL(origin);
    if (
      !['http:', 'https:'].includes(apiOrigin.protocol) ||
      !apiOrigin.hostname ||
      apiOrigin.username ||
      apiOrigin.password
    ) {
      return upstreamUnavailable(503, 'The content service is not configured.');
    }
    target = new URL(`/api/v1/${path}`, apiOrigin);
  } catch {
    return upstreamUnavailable(503, 'The content service is not configured.');
  }
  target.search = event.url.search;

  const headers = new Headers({ accept: 'application/json' });
  const isCommunity = path.startsWith('community/');
  const isAssistant = path.startsWith('assistant/');
  const cookies = isCommunity
    ? communityCookies(event.request.headers.get('cookie'))
    : '';
  if (cookies) headers.set('cookie', cookies);
  if (path === 'assistant/chat') {
    const session = event.request.headers.get('x-assistant-session') || '';
    if (/^[A-Za-z0-9_-]{16,128}$/.test(session))
      headers.set('x-assistant-session', session);
  }
  if (isCommunity) {
    const requestOrigin = event.request.headers.get('origin');
    if (requestOrigin) headers.set('origin', requestOrigin);
    const csrf = event.request.headers.get('x-csrf-token');
    if (csrf) headers.set('x-csrf-token', csrf);
  }
  try {
    const clientAddress = event.getClientAddress();
    if (clientAddress) headers.set('x-forwarded-for', clientAddress);
  } catch {
    // A missing runtime client address falls back to the API connection address.
  }

  let body: string | undefined;
  if (method === 'POST') {
    const contentType = event.request.headers.get('content-type') || '';
    const mediaType = contentType.split(';', 1)[0]?.trim().toLowerCase();
    if (mediaType !== 'application/json') {
      return Response.json(
        {
          error: {
            code: 'invalid_content_type',
            message: 'Send a JSON request body.',
          },
        },
        { status: 415, headers: { 'cache-control': 'no-store' } },
      );
    }
    const parsedBody = await readBoundedBody(event.request, maximumBodyBytes);
    if (!parsedBody) {
      return Response.json(
        {
          error: {
            code: 'request_body_too_large',
            message: 'The request body is too large.',
          },
        },
        { status: 413, headers: { 'cache-control': 'no-store' } },
      );
    }
    body = new TextDecoder().decode(parsedBody);
    headers.set('content-type', 'application/json');
  }

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      ...(body ? { body } : {}),
      signal: AbortSignal.timeout(isAssistant && method === 'POST' ? 9500 : 8000),
      redirect: 'manual',
    });
    const responseHeaders = new Headers({
      'content-type':
        upstream.headers.get('content-type') ||
        'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff',
    });
    const cacheControl = upstream.headers.get('cache-control');
    if (cacheControl) responseHeaders.set('cache-control', cacheControl);
    if (isCommunity || isAssistant) {
      responseHeaders.set('cache-control', 'no-store');
      responseHeaders.set('referrer-policy', 'no-referrer');
    }
    const requestId = upstream.headers.get('x-request-id');
    if (requestId) responseHeaders.set('x-request-id', requestId);

    const setCookies =
      (
        upstream.headers as Headers & { getSetCookie?: () => string[] }
      ).getSetCookie?.() ?? [];
    if (setCookies.length > 0) {
      for (const cookie of setCookies)
        responseHeaders.append('set-cookie', cookie);
    } else {
      const setCookie = upstream.headers.get('set-cookie');
      if (setCookie) responseHeaders.append('set-cookie', setCookie);
    }

    const location = upstream.headers.get('location');
    if (location && upstream.status >= 300 && upstream.status < 400) {
      const safeLocation = safeRedirectLocation(location, event.url);
      if (!safeLocation)
        return upstreamUnavailable(
          502,
          'The content service returned an invalid redirect.',
        );
      responseHeaders.set('location', safeLocation);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return upstreamUnavailable(
      502,
      'The content service could not be reached.',
    );
  }
}

function communityCookies(raw: string | null): string {
  if (!raw) return '';
  return raw
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      const equals = part.indexOf('=');
      return equals > 0 && forwardedCookieNames.has(part.slice(0, equals));
    })
    .join('; ');
}

async function readBoundedBody(
  request: Request,
  maximum: number,
): Promise<Uint8Array | null> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maximum) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximum) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function safeRedirectLocation(
  location: string,
  requestURL: URL,
): string | null {
  try {
    const target = new URL(location, requestURL);
    if (target.origin === requestURL.origin)
      return `${target.pathname}${target.search}${target.hash}`;
    if (
      target.origin === 'https://accounts.google.com' &&
      !target.username &&
      !target.password &&
      target.pathname === '/o/oauth2/v2/auth'
    ) {
      return target.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function upstreamUnavailable(status: number, message: string): Response {
  return Response.json(
    { error: { code: 'upstream_unavailable', message } },
    {
      status,
      headers: {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    },
  );
}
