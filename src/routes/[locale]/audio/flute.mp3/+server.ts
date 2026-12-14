import type { RequestHandler } from './$types';

const AUDIO_SOURCE = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/4/85/Carnatic_flute.ogg/Carnatic_flute.ogg.mp3';

export const GET: RequestHandler = async () =>
  new Response(null, {
    status: 302,
    headers: {
      location: AUDIO_SOURCE,
      'cache-control': 'public, max-age=3600'
    }
  });
