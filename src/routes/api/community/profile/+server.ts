import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { serverAmplifyBackendConfig } from '$lib/amplify/config';
import {
  getOrCreateCommunityProfile,
  toAmplifyCommunityAccount,
  updateCommunityProfile,
  validateProfileInput,
} from '$lib/server/community-profile';
import { isLocale } from '$lib/types/locale';

const PRIVATE_HEADERS = { 'cache-control': 'no-store' };

function failure(status: number, code: string): Response {
  return json({ error: code }, { status, headers: PRIVATE_HEADERS });
}

async function readLimitedJSON(
  request: Request,
  maxBytes = 8_192,
): Promise<{ value: unknown; tooLarge: boolean }> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { value: null, tooLarge: true };
  }
  if (!request.body) return { value: null, tooLarge: false };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { value: null, tooLarge: true };
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { value: JSON.parse(text) as unknown, tooLarge: false };
  } catch {
    return { value: null, tooLarge: false };
  } finally {
    reader.releaseLock();
  }
}

export const GET: RequestHandler = async ({
  fetch,
  locals,
  platform,
  setHeaders,
  url,
}) => {
  setHeaders(PRIVATE_HEADERS);
  const session = locals.amplifySession;
  if (!session) return failure(401, 'authentication_required');

  const config = serverAmplifyBackendConfig(platform);
  if (!config) return failure(503, 'profile_service_unavailable');

  const localeParam = url.searchParams.get('locale') ?? undefined;
  const locale = isLocale(localeParam) ? localeParam : 'en';
  try {
    const profile = await getOrCreateCommunityProfile(
      config,
      session,
      locale,
      fetch,
    );
    return json(
      { account: toAmplifyCommunityAccount(session, profile) },
      { headers: PRIVATE_HEADERS },
    );
  } catch {
    return failure(503, 'profile_service_unavailable');
  }
};

export const PUT: RequestHandler = async ({
  fetch,
  locals,
  platform,
  request,
  setHeaders,
  url,
}) => {
  setHeaders(PRIVATE_HEADERS);
  if (request.headers.get('origin') !== url.origin) {
    return failure(403, 'same_origin_required');
  }

  const contentType = request.headers
    .get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();
  if (contentType !== 'application/json') {
    return failure(415, 'json_required');
  }

  const session = locals.amplifySession;
  if (!session) return failure(401, 'authentication_required');

  const config = serverAmplifyBackendConfig(platform);
  if (!config) return failure(503, 'profile_service_unavailable');

  const { value: body, tooLarge } = await readLimitedJSON(request);
  if (tooLarge) return failure(413, 'profile_too_large');
  const input = validateProfileInput(body);
  if (!input) return failure(400, 'invalid_profile');

  try {
    const profile = await updateCommunityProfile(
      config,
      session,
      input,
      fetch,
    );
    return json(
      { account: toAmplifyCommunityAccount(session, profile) },
      { headers: PRIVATE_HEADERS },
    );
  } catch {
    return failure(503, 'profile_service_unavailable');
  }
};
