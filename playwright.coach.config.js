// The coach page acceptance suite, run against the published preview in real
// browsers: desktop Chrome, an iPhone 15 Pro Max profile and a Pixel 7 profile.
//
// Each test creates a real creation from a gaming prompt and checks the
// generated interface inside the sandboxed iframe: the actual graphical
// elements, the real interactions and a clean console. Nothing here passes
// merely because some HTML was generated.

const { defineConfig, devices } = require('@playwright/test');

const BASE_URL = (
  process.env.COACH_URL || 'https://aipetros-game-coaching-room-uyhb--preview.freemilk.app'
).replace(/\/+$/, '');

module.exports = defineConfig({
  testDir: './tests',
  testMatch: /coach\.acceptance\.spec\.js/,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'coach-report/results.json' }],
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
      name: 'iphone-15-pro-max',
      use: { ...devices['iPhone 15 Pro Max'], browserName: 'chromium' },
    },
    {
      name: 'pixel-7',
      use: { ...devices['Pixel 7'], browserName: 'chromium' },
    },
  ],
});
