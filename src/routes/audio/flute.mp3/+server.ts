import type { RequestHandler } from './$types';

// Wikimedia Commons has a completed MP3 transcode for this recording.
// Redirect instead of proxying the bytes through the Worker: the previous
// proxy returned 502 when its upstream subrequest failed.
const AUDIO_SOURCE =
  'https://upload.wikimedia.org/wikipedia/commons/transcoded/4/85/Carnatic_flute.ogg/Carnatic_flute.ogg.mp3';

export const GET: RequestHandler = async () =>
  new Response(null, {
    status: 302,
    headers: {
      location: AUDIO_SOURCE,
      'cache-control': 'public, max-age=3600'
    }
  });
