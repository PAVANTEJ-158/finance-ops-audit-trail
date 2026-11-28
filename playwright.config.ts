import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    acceptDownloads: true,
  },
  webServer: {
    command:
      (globalThis as { process?: { platform?: string } }).process?.platform ===
      'win32'
        ? 'npm.cmd run dev'
        : 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 30000,
  },
});
