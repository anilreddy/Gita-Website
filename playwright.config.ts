import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'dot' : 'list',
  timeout: 30_000,
  expect: { timeout: 6_000 },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
          args: process.env.PLAYWRIGHT_CHROMIUM_ARGS?.split(' ').filter(Boolean),
          env: process.env.PLAYWRIGHT_CHROMIUM_LD_LIBRARY_PATH
            ? { LD_LIBRARY_PATH: process.env.PLAYWRIGHT_CHROMIUM_LD_LIBRARY_PATH }
            : undefined
        }
      : undefined
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm run start',
    url: 'http://127.0.0.1:4173/en',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      HOST: '0.0.0.0',
      PORT: '4173',
      PUBLIC_SITE_URL: 'https://gita.example',
      API_INTERNAL_URL: 'http://127.0.0.1:8080'
    }
  }
});
