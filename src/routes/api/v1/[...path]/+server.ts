import type { RequestHandler } from '@sveltejs/kit';

const allowedPath = /^(?:health|ready|languages|chapters(?:\/(?:[1-9]|1[0-8])(?:\/verses)?)?|verses\/(?:[1-9]|1[0-8])\/\d{1,3}|wisdom\/topics|daily-wisdom|search|content\/manifest)$/;
const fallbackApiOrigin = 'http://127.0.0.1:8080';

export const GET: RequestHandler = async ({ params, url }) => {
  const path = params.path ?? '';
  if (!allowedPath.test(path)) {
    return Response.json({ error: { code: 'not_found', message: 'API route not found.' } }, { status: 404 });
  }

  const origin = process.env.API_INTERNAL_URL?.trim() || fallbackApiOrigin;
  let target: URL;
  try {
    target = new URL(`/api/v1/${path}`, origin);
  } catch {
    return Response.json({ error: { code: 'upstream_unavailable', message: 'The content service is not configured.' } }, { status: 503 });
  }
  target.search = url.search;

  try {
    const upstream = await fetch(target, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
      redirect: 'error'
    });
    const headers = new Headers({
      'content-type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'x-content-type-options': 'nosniff'
    });
    const cacheControl = upstream.headers.get('cache-control');
    if (cacheControl) headers.set('cache-control', cacheControl);
    const requestId = upstream.headers.get('x-request-id');
    if (requestId) headers.set('x-request-id', requestId);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      { error: { code: 'upstream_unavailable', message: 'The content service could not be reached.' } },
      { status: 502, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }
    );
  }
};
