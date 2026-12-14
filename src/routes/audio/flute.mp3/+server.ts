import type { RequestHandler } from './$types';

const AUDIO_SOURCE =
  'https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0f/Carnatic_flute.ogg/Carnatic_flute.ogg.mp3';

export const GET: RequestHandler = async ({ request, fetch }) => {
  const upstreamHeaders = new Headers();
  const range = request.headers.get('range');

  if (range) upstreamHeaders.set('range', range);

  let upstream: Response;

  try {
    upstream = await fetch(AUDIO_SOURCE, { headers: upstreamHeaders });
  } catch {
    return new Response('Audio source is temporarily unavailable.', {
      status: 502,
      headers: { 'cache-control': 'no-store' }
    });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return new Response('Audio source could not be loaded.', {
      status: 502,
      headers: { 'cache-control': 'no-store' }
    });
  }

  const headers = new Headers({
    'content-type': 'audio/mpeg',
    'cache-control': 'public, max-age=86400, s-maxage=604800',
    'accept-ranges': 'bytes',
    'content-disposition': 'inline; filename="gita-flute.mp3"'
  });

  for (const name of ['content-length', 'content-range']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers
  });
};
