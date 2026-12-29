import { defineConfig } from '@playwright/test'

/**
 * Merges the blobs of the shards of the main suite (CI) into the reports a
 * single run writes (playwright.config.ts): `npx playwright merge-reports
 * --config merge.config.ts <blobs>`.
 *
 * `export default` is what Playwright loads: the one exception to the named exports rule.
 */
export default defineConfig({
  testDir: './tests',
  reporter: [
    ['html', { outputFolder: './playwright-report', open: 'never' }],
    ['junit', { outputFile: './test-results/junit.xml' }]
  ]
})
