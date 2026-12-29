import { defineConfig, devices } from '@playwright/test'

import { env } from './support/env'
import { suiteSelection } from './support/suites'

const isCI = process.env.CI !== undefined && process.env.CI !== ''

type TraceMode = 'on' | 'off' | 'retain-on-failure' | 'on-first-retry'
const TRACE_MODES: readonly TraceMode[] = [
  'on',
  'off',
  'retain-on-failure',
  'on-first-retry'
]

/**
 * On CI, the trace and the video of a test are recorded only when it is
 * retried: recording every test and dropping what passed took a third of the
 * time of the suite. Locally (no retry), those of a failing test are kept.
 */
const RECORDING: TraceMode = isCI ? 'on-first-retry' : 'retain-on-failure'

function traceMode(raw: string | undefined): TraceMode {
  return TRACE_MODES.find(mode => mode === raw) ?? RECORDING
}

/**
 * What the phone and tablet projects replay: the main path (log in, change
 * folder, read, keyboard only), the responsive scenarios, and the specs
 * tagged `@mobile` (`test('EML-06 …', { tag: '@mobile' }, …)`). The rest of the
 * suite tests behaviours that do not depend on the screen size.
 */
const RESPONSIVE_SPECS =
  /LOGIN-01|MBX-05|EML-01|EML-29|A11Y-01|RESP-|SRCH-01|SRCH-03|SRCH-13|THR-01|THR-02|@mobile/

/**
 * Specs that must have the backend to themselves: they move 50 emails or more
 * at once, and tmail-backend (memory) leaves such a bulk `Email/set` hanging
 * (a `ConcurrentModificationException` in its log, the request never answers)
 * when other accounts change emails at the same moment. They run in the
 * `bulk` project, once the other projects are done.
 */
const BULK_SPECS = /MBX-51/

/**
 * Specs that only make sense on some screens, tagged instead of skipped so that
 * no project lists a test it cannot run: `@desktop-only` (chromium),
 * `@phone-only` (mobile), `@tablet-only` (tablet), `@touch-only` (mobile and
 * tablet).
 */
const NOT_ON_DESKTOP = /@phone-only|@tablet-only|@touch-only/
const PHONE_SPECS = /@phone-only|@touch-only/
const NOT_ON_PHONE = /@desktop-only|@tablet-only/
const TABLET_SPECS = /@tablet-only|@touch-only/
const NOT_ON_TABLET = /@desktop-only|@phone-only/

/**
 * 3 on CI: the runner has 4 CPUs for the browsers and tmail-backend. A third
 * worker brings the suite from about 21 to 17 minutes once the trace and the
 * video are recorded only on retry; before that, the CPU was the limit.
 */
function workers(raw: string | undefined): number | undefined {
  const parsed = Number(raw)
  if (raw !== undefined && Number.isInteger(parsed) && parsed > 0) {
    return parsed
  }
  return isCI ? 3 : undefined
}

/**
 * Twake Mail e2e suite. Backend: e2e/scripts/start.sh. Conventions: e2e/README.md.
 * Backlog of scenarios to write: e2e/e2e.md.
 *
 * `export default` is what Playwright loads: the one exception to the named exports rule.
 */
export default defineConfig({
  testDir: './tests',
  // The specs of the other stacks (OIDC, chart) run only in their suite: support/suites.ts
  ...suiteSelection(process.env.E2E_SUITE),
  outputDir: './test-results/artifacts',
  globalSetup: './support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: workers(process.env.E2E_WORKERS),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // A shard of the main suite on CI writes a blob, merged with the others
  // into these two reports (merge.config.ts)
  reporter:
    process.env.E2E_BLOB === '1'
      ? [['list'], ['blob', { outputDir: './blob-report' }]]
      : [
          ['list'],
          ['html', { outputFolder: './playwright-report', open: 'never' }],
          ['junit', { outputFile: './test-results/junit.xml' }]
        ],
  use: {
    baseURL: env.baseUrl,
    // Dex is served over HTTPS with a self-signed certificate (scripts/start.sh)
    ignoreHTTPSErrors: true,
    testIdAttribute: 'data-testid',
    locale: 'en-US',
    timezoneId: 'Europe/Paris',
    trace: traceMode(process.env.E2E_TRACE),
    video: RECORDING,
    screenshot: 'only-on-failure',
    headless: process.env.E2E_HEADLESS !== 'false',
    launchOptions: { slowMo: Number(process.env.E2E_SLOWMO ?? 0) }
  },
  projects: [
    {
      name: 'chromium',
      grepInvert: [BULK_SPECS, NOT_ON_DESKTOP],
      use: { ...devices['Desktop Chrome'] }
    },
    {
      // An iPhone 12 to 15 sized screen, in Chromium
      name: 'mobile',
      grep: [RESPONSIVE_SPECS, PHONE_SPECS],
      grepInvert: NOT_ON_PHONE,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true
      }
    },
    {
      // An iPad Air sized screen, in Chromium
      name: 'tablet',
      grep: [RESPONSIVE_SPECS, TABLET_SPECS],
      grepInvert: NOT_ON_TABLET,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 820, height: 1180 },
        hasTouch: true,
        isMobile: true
      }
    },
    {
      // The desktop screen again, alone on the backend (see BULK_SPECS)
      name: 'bulk',
      grep: BULK_SPECS,
      dependencies: ['chromium', 'mobile', 'tablet'],
      use: { ...devices['Desktop Chrome'] }
    }
  ]
})
