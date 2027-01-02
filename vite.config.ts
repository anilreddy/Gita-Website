import cloudflareAdapter from '@sveltejs/adapter-cloudflare';
import amplifyGen3Adapter from '@aws-amplifygen3/adapter-sveltekit';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import type { Config as SvelteKitConfig } from '@sveltejs/kit/vite';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

const libAlias = fileURLToPath(new URL('./src/lib', import.meta.url));
type CspSource = NonNullable<
  NonNullable<NonNullable<SvelteKitConfig['csp']>['directives']>['connect-src']
>[number];

export default defineConfig(({ mode }) => {
  const publicEnv = loadEnv(mode, process.cwd(), ['PUBLIC_', 'AMPLIFY_BACKEND_']);
  const amplifyBackendUrl =
    process.env.PUBLIC_AMPLIFY_BACKEND_URL ||
    publicEnv.PUBLIC_AMPLIFY_BACKEND_URL ||
    process.env.AMPLIFY_BACKEND_URL ||
    publicEnv.AMPLIFY_BACKEND_URL ||
    '';
  const amplifyPublishableKey =
    process.env.PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    publicEnv.PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    publicEnv.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
    '';
  let amplifyConnectOrigin = '';
  try {
    const backendURL = new URL(amplifyBackendUrl);
    const host = backendURL.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const isLoopback =
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0';
    if (
      (backendURL.protocol === 'https:' ||
        (backendURL.protocol === 'http:' && isLoopback)) &&
      !backendURL.username &&
      !backendURL.password &&
      (backendURL.pathname === '' || backendURL.pathname === '/') &&
      !backendURL.search &&
      !backendURL.hash
    ) {
      amplifyConnectOrigin = backendURL.origin;
    }
  } catch {
    // Missing or malformed local Amplify configuration leaves only same-origin fetches enabled.
  }

  const amplifyConnectSources: CspSource[] = amplifyConnectOrigin
    ? [amplifyConnectOrigin as unknown as CspSource]
    : [];

  const deploymentAdapter = process.env.DEPLOY_TARGET === 'amplify-gen3'
    ? amplifyGen3Adapter()
    : cloudflareAdapter();
  return {
    define: {
      __SITE_ORIGIN__: JSON.stringify((publicEnv.PUBLIC_SITE_URL || 'https://gita.example').replace(/\/$/, '')),
      // The backend URL and publishable key are public config, not credentials.
      // Database authorization still comes from the signed-in user's JWT + RLS.
      __AMPLIFY_BACKEND_URL__: JSON.stringify(amplifyBackendUrl),
      __AMPLIFY_BACKEND_PUBLISHABLE_KEY__: JSON.stringify(amplifyPublishableKey)
    },
    resolve: {
      alias: {
        '$lib': libAlias
      }
    },
    plugins: [sveltekit({
      preprocess: vitePreprocess(),
      adapter: deploymentAdapter,
      csp: {
        mode: 'auto',
        directives: {
          'default-src': ['self'],
          'img-src': ['self', 'data:'],
          'media-src': ['self', 'https://commons.wikimedia.org', 'https://upload.wikimedia.org'],
          'font-src': ['self'],
          'style-src': ['self'],
          // SvelteKit's root wrapper and live-region announcer use these two
          // fixed attributes. Permit only their hashes, never arbitrary inline CSS.
          'style-src-attr': [
            'unsafe-hashes',
            'sha256-tcbDxjMo+xKqM21aCGYbs/QAJqB7yUXC06oPWDapBgc=',
            'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='
          ],
          'script-src': ['self'],
          'connect-src': ['self', ...amplifyConnectSources],
          'object-src': ['none'],
          'base-uri': ['self'],
          'form-action': ['self']
        }
      }
    })],
    server: { host: '0.0.0.0', allowedHosts: true },
    preview: { host: '0.0.0.0', allowedHosts: true },
    test: {
      environment: 'node',
      include: ['src/**/*.{test,spec}.{js,ts}'],
      setupFiles: ['./src/lib/test/setup.ts'],
      coverage: { reporter: ['text', 'html'], include: ['src/lib/**/*.{ts,js}'] }
    }
  };
});
