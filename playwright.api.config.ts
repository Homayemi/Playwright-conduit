import { defineConfig } from '@playwright/test';

/**
 * Config for the API regression suite (the merge gate).
 *
 * Runs only tests under ./tests/api, as pure API tests (no browser), against
 * the Conduit API. Point it at another environment with CONDUIT_API_URL.
 *
 * Gate rule: Playwright exits non-zero if ANY test fails, so the CI job fails
 * on any regression (a 100% pass requirement). To relax this to a percentage
 * threshold later, swap the CI command for a custom reporter/script that reads
 * the JSON results and computes the pass rate.
 */
export default defineConfig({
  testDir: './tests/api',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  /* Retry on CI to absorb transient network blips against the live API. */
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 4 : undefined,
  timeout: 30_000,
  /* Per-suite artifact locations, kept separate from the UI suite's. */
  outputDir: 'test-results/api',
  reporter: process.env.CI
    ? [
        ['github'],
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report/api' }],
        ['junit', { outputFile: 'test-results/api-junit.xml' }],
      ]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/api' }]],
  use: {
    baseURL: process.env.CONDUIT_API_URL ?? 'https://conduit-api.bondaracademy.com',
    trace: 'on-first-retry',
    /* Playwright sets Content-Type automatically when a request sends `data`;
       Accept defaults are fine, so no global headers are needed here. */
  },
  projects: [{ name: 'api', testMatch: /.*\.spec\.ts/ }],
});
