import { defineConfig, devices } from '@playwright/test'

/** A few end-to-end checks of the production build, run by hand: `npm run test:e2e`. */
const baseURL = 'http://localhost:4173/algorhythmidi-online/'

export default defineConfig({
  testDir: './e2e',
  outputDir: 'test-results/playwright',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  // Each test draws WebGL, in software when headless: two at a time leaves the machine usable.
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    // A worker from another build must not answer for this one.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--mute-audio'] },
  },
  projects: [
    {
      name: 'desktop',
      grepInvert: /@phone/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 860 } },
    },
    {
      name: 'phone',
      grepInvert: /@desktop/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 780 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: { command: 'npm run preview', url: baseURL, reuseExistingServer: true },
})
