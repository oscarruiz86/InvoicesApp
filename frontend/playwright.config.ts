import { defineConfig } from '@playwright/test';
const port = process.env.OFFLINE_INVOICE_E2E_PORT ?? '5198';
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './tests/e2e', fullyParallel: false,
  use: { baseURL, browserName: 'chromium', trace: 'retain-on-failure', ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } } : {}) },
  webServer: process.env.E2E_BASE_URL ? undefined : { command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: !process.env.CI, timeout: 60000 },
});
