import { describe, expect, it } from 'vitest';
import { serverAmplifyBackendConfig } from './config';

function platform(env: Record<string, string>) {
  return { env } as unknown as App.Platform;
}

describe('Amplify backend configuration validation', () => {
  it('accepts an HTTPS backend with a publishable key', () => {
    expect(
      serverAmplifyBackendConfig(
        platform({
          AMPLIFY_BACKEND_URL: 'https://gita-backend.example',
          AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publishable-key',
        }),
      ),
    ).toEqual({
      url: 'https://gita-backend.example',
      publishableKey: 'publishable-key',
    });
  });

  it('allows HTTP only for loopback development backends', () => {
    expect(
      serverAmplifyBackendConfig(
        platform({
          AMPLIFY_BACKEND_URL: 'http://localhost:5431/',
          AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'local-publishable-key',
        }),
      ),
    ).toEqual({
      url: 'http://localhost:5431',
      publishableKey: 'local-publishable-key',
    });
    expect(
      serverAmplifyBackendConfig(
        platform({
          AMPLIFY_BACKEND_URL: 'http://backend.example',
          AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publishable-key',
        }),
      ),
    ).toBeNull();
  });

  it('rejects credentials, path prefixes, and query-bearing backend URLs', () => {
    for (const url of [
      'https://user:password@gita-backend.example',
      'https://gita-backend.example/auth',
      'https://gita-backend.example?redirect=attacker',
    ]) {
      expect(
        serverAmplifyBackendConfig(
          platform({
            AMPLIFY_BACKEND_URL: url,
            AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publishable-key',
          }),
        ),
      ).toBeNull();
    }
  });
});
