export const AMPLIFY_AUTH_STORAGE_KEY = 'gita-community-auth';

export interface AmplifyBackendConfig {
  url: string;
  publishableKey: string;
}

type Environment = Record<string, string | undefined>;

type BackendBindings = {
  AMPLIFY_BACKEND_URL?: string;
  AMPLIFY_BACKEND_PUBLISHABLE_KEY?: string;
  PUBLIC_AMPLIFY_BACKEND_URL?: string;
  PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY?: string;
};

function processEnvironment(): Environment {
  const runtimeProcess = (globalThis as typeof globalThis & {
    process?: { env?: Environment };
  }).process;
  return runtimeProcess?.env ?? {};
}

function normalizeUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;

  try {
    const parsed = new URL(value.trim());
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const isLoopback =
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '0.0.0.0';
    const secureTransport =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && isLoopback);

    if (
      !secureTransport ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

function firstValue(...values: (string | undefined)[]): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim());
}

function makeConfig(
  urlValue: string | undefined,
  keyValue: string | undefined,
): AmplifyBackendConfig | null {
  const url = normalizeUrl(urlValue);
  const publishableKey = keyValue?.trim();
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

/** Values compiled into the browser bundle. Both values are public by design. */
export function publicAmplifyBackendConfig(): AmplifyBackendConfig | null {
  return makeConfig(
    __AMPLIFY_BACKEND_URL__,
    __AMPLIFY_BACKEND_PUBLISHABLE_KEY__,
  );
}

/**
 * Resolve Amplify's standard server environment names first, then the public
 * aliases used by local development and CI. The publishable key is not a secret;
 * authorization still comes from the user's session and PostgreSQL RLS.
 */
export function serverAmplifyBackendConfig(
  platform?: App.Platform,
): AmplifyBackendConfig | null {
  const bindings = (platform?.env ?? {}) as BackendBindings;
  const environment = processEnvironment();
  return makeConfig(
    firstValue(
      bindings.AMPLIFY_BACKEND_URL,
      bindings.PUBLIC_AMPLIFY_BACKEND_URL,
      environment.AMPLIFY_BACKEND_URL,
      environment.PUBLIC_AMPLIFY_BACKEND_URL,
      __AMPLIFY_BACKEND_URL__,
    ),
    firstValue(
      bindings.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      bindings.PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      environment.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      environment.PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      __AMPLIFY_BACKEND_PUBLISHABLE_KEY__,
    ),
  );
}
