// The coach intelligence acceptance suite: one real build of this repository,
// a real screenshot of a mock game HUD, and the real Game Coach workspace in
// Chromium at desktop, tablet, iPhone 15 Pro Max and iPhone SE sizes.

const { defineConfig, devices } = require('@playwright/test');

const BASE_URL = (process.env.COACH_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');

module.exports = defineConfig({
  testDir: './tests',
  testMatch: /coach\.intelligence\.spec\.js/,
  timeout: 75_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'coach-report/intelligence-results.json' }],
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    navigationTimeout: 45_000,
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, isMobile: false },
    },
    {
      name: 'iphone-15-pro-max',
      use: { ...devices['iPhone 15 Pro Max'], browserName: 'chromium' },
    },
    {
      name: 'iphone-se',
      use: { ...devices['iPhone 15 Pro Max'], browserName: 'chromium', viewport: { width: 320, height: 568 } },
    },
  ],
});
