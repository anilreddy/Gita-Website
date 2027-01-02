import 'fake-indexeddb/auto';
import { vi } from 'vitest';

// Personal data modules intentionally guard IndexedDB behind SvelteKit's browser flag.
// Unit tests run in Node with fake-indexeddb, so model the browser capability here.
vi.mock('$app/env', () => ({
  browser: true,
  building: false,
  dev: true,
  version: 'test',
}));
