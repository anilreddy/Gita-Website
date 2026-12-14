import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

const libAlias = fileURLToPath(new URL('./src/lib', import.meta.url));

export default defineConfig(({ mode }) => {
  const publicEnv = loadEnv(mode, process.cwd(), 'PUBLIC_');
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
      adapter: adapter({ config: 'wrangler.jsonc' }),
      csp: {
        mode: 'auto',
        directives: {
          'default-src': ['self'],
          'img-src': ['self', 'data:'],
          'media-src': ['self', 'https://commons.wikimedia.org', 'https://upload.wikimedia.org'],
          'font-src': ['self'],
          'style-src': ['self'],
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
