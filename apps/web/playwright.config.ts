import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4325',
    headless: true,
  },
  webServer: {
    command: 'node ../../packages/server/dist/bin.js serve --port 4325',
    url: 'http://127.0.0.1:4325/api/docs',
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
