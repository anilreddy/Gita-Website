import { createServerAuth } from '@aws-amplifygen3/auth-js/server';
import type { SessionCookie } from '@aws-amplifygen3/auth-js/server';
import type { AuthSession } from '@aws-amplifygen3/backend-client-js';
import type { AmplifyBackendConfig } from '$lib/amplify/config';
import {
  AMPLIFY_AUTH_STORAGE_KEY,
  serverAmplifyBackendConfig,
} from '$lib/amplify/config';

interface CookieWriter {
  set(
    name: string,
    value: string,
    options: {
      path: '/';
      sameSite: 'lax';
      secure: boolean;
      httpOnly: false;
      maxAge: number;
    },
  ): void;
}

export interface AmplifyRequestEvent {
  platform?: App.Platform;
  request: Request;
  url: URL;
  cookies: CookieWriter;
}

export async function readAmplifySession(
  event: AmplifyRequestEvent,
  config: AmplifyBackendConfig | null = serverAmplifyBackendConfig(event.platform),
  fetcher: typeof fetch = globalThis.fetch,
): Promise<AuthSession | null> {
  if (!config) return null;

  try {
    const auth = createServerAuth({
      baseUrl: `${config.url}/auth`,
      publishableKey: config.publishableKey,
      cookies: event.request.headers,
      storageKey: AMPLIFY_AUTH_STORAGE_KEY,
      secureCookies: event.url.protocol === 'https:',
      fetch: fetcher,
      setCookies: (cookies: SessionCookie[]) => {
        for (const cookie of cookies) {
          event.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    });
    const { data, error } = await auth.getSession();
    return error ? null : data.session;
  } catch {
    // Community remains readable when the optional Amplify service is not online.
    // Never expose upstream auth responses or credentials to page data/logs.
    return null;
  }
}
