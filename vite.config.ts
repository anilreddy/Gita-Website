import cloudflareAdapter from '@sveltejs/adapter-cloudflare';
import amplifyGen3Adapter from '@aws-amplifygen3/adapter-sveltekit';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

const libAlias = fileURLToPath(new URL('./src/lib', import.meta.url));

export default defineConfig(({ mode }) => {
  const publicEnv = loadEnv(mode, process.cwd(), 'PUBLIC_');
  const deploymentAdapter = process.env.DEPLOY_TARGET === 'amplify-gen3'
    ? amplifyGen3Adapter()
    : cloudflareAdapter();
  return {
    define: {
      __SITE_ORIGIN__: JSON.stringify((publicEnv.PUBLIC_SITE_URL || 'https://gita.example').replace(/\/$/, ''))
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
          'connect-src': ['self'],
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
      coverage: { reporter: ['text', 'html'], include: ['src/lib/**/*.{ts,js}'] }
    }
  };
});
