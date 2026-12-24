import { browser } from '$app/env';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import {
  AMPLIFY_AUTH_STORAGE_KEY,
  publicAmplifyBackendConfig,
} from '$lib/amplify/config';

const config = browser ? publicAmplifyBackendConfig() : null;

/** One browser-scoped client; never create a shared session-bearing SSR singleton. */
export const amplifyClient = config
  ? createClient(config.url, config.publishableKey, {
      auth: {
        authMode: 'token',
        sessionStore: 'cookie',
        storageKey: AMPLIFY_AUTH_STORAGE_KEY,
        crossTabSync: true,
      },
    })
  : null;

/**
 * Calling getSession also waits for the SDK's automatic OAuth/magic-link landing
 * exchange when the browser has just returned to the site root.
 */
export async function bootstrapAmplifyAuth(): Promise<void> {
  if (!amplifyClient) return;
  try {
    await amplifyClient.auth.getSession();
  } catch {
    // The visible Community panels report provider failures without breaking the site.
  }
}
