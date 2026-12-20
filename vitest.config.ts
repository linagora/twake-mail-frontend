import path from 'node:path'

import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'

import { injectedAliases } from './apps/private/injectedAliases.ts'
import { getInjectedAliases } from './common/injectedAliases.ts'
import { VITEST_DIRS } from './vitest.migrated.ts'

// Dates are rendered and compared in UTC whatever the machine timezone
process.env.TZ = 'UTC'

const appDir = path.resolve(import.meta.dirname, 'apps/private')

// Specs that still need jsdom, each with its reason. Every other `.spec.tsx`
// runs in Chromium.
const JSDOM_SPECS: string[] = [
  // They read a style as written (`var(--x)`, `50%`, `auto`, `flex-start`),
  // where a browser gives its computed value (`flex-start` comes back as
  // `flow-start`)
  'common/src/ds/AppTitle/AppTitle.spec.tsx',
  'common/src/ds/DockedWindow/DockedWindow.spec.tsx',
  'common/src/ds/FloatingActionButton/FloatingActionButton.spec.tsx',
  'common/src/ds/InlineGroup/InlineGroup.spec.tsx',
  'common/src/ds/PdfPageLayers/PdfPageLayers.spec.tsx',
  'common/src/ds/ToastRegion/ToastRegion.spec.tsx',
  // They count on jsdom laying nothing out: every chip shown, every row
  // rendered
  'common/src/ds/RecipientField/RecipientField.spec.tsx',
  'common/src/ds/VirtualizedListTable/VirtualizedListTable.spec.tsx',
  'common/src/features/email/PdfPreview.spec.tsx',
  'common/src/features/composer/ComposerProvider.spec.tsx',
  // They build drag events with a plain object as `dataTransfer`, which a
  // browser refuses
  'common/src/ds/FileDropZone/FileDropZone.spec.tsx',
  'common/src/ds/RecipientField/RecipientFieldDnd.spec.tsx',
  'common/src/features/email/AttachmentList.spec.tsx',
  'common/src/features/email/EmailAddressCard.spec.tsx',
  'common/src/features/composer/ComposerForm.attachments.spec.tsx',
  'common/src/features/composer/RecipientsEditor.spec.tsx',
  // They reach into the window of a cross-origin frame, which a browser
  // forbids once the frame has loaded
  'common/src/features/email/AttachmentList.drive.spec.tsx',
  'common/src/features/composer/ComposerForm.drive.spec.tsx',
  'common/src/features/composer/DriveAttachButton.spec.tsx',
  // They count on a layout jsdom does not have: the row actions, which a
  // screen with hover mounts only under a real pointer, scroll positions kept
  // as set, the rows of the viewport the test gives. Under fake timers the
  // list may also never draw in a browser, as they stop the animation frames
  // its measures wait for (a guess, not checked). emailListActions also
  // builds drag events with a plain object as `dataTransfer`
  'common/src/features/thread/EmailList.spec.tsx',
  'common/src/features/thread/EmailSelectionMemoryProvider.spec.tsx',
  'common/src/features/thread/emailListActions.spec.tsx',
  // Its tests, under fake timers that follow the clock, failed in 1 run of 15
  // in Chromium (cause not found), in none of 15 in jsdom
  'common/src/features/composer/draftPolicy.spec.tsx',
  // It reads its fixtures from the disk
  'common/src/features/composer/inlineHtmlBlocks.spec.tsx',
  // Two of its tests change a delay per test through a getter in a module
  // mock, which the browser mode reads once (createManualModuleSource of
  // @vitest/mocker); one counts on every recipient row being rendered; two
  // find the composer or its fields hidden in Chromium (cause not found)
  'common/src/features/composer/ComposerForm.spec.tsx'
]

const outsideVitest = JSDOM_SPECS.filter(
  spec => !VITEST_DIRS.some(dir => spec.startsWith(`${dir}/`))
)
if (outsideVitest.length > 0) {
  // Jest would run them too
  throw new Error(`Not in vitest.migrated.ts: ${outsideVitest.join(', ')}`)
}

const exclude = [...configDefaults.exclude, ...JSDOM_SPECS]

const specs = (extension: string): string[] =>
  VITEST_DIRS.map(dir => `${dir}/**/*.spec.${extension}`)

export default defineConfig({
  resolve: {
    // The aliases of the app build, in the same order: the first match wins
    alias: {
      '@/ds': path.resolve(appDir, '../../common/src/ds'),
      ...getInjectedAliases(appDir, injectedAliases),
      '@': path.resolve(appDir, 'src'),
      '@common': path.resolve(appDir, '../../common/src')
    }
  },
  define: { 'process.env.BUILD_VERSION': JSON.stringify('dev') },
  test: {
    // Testing Library cleans up and sets up act() through the global test
    // functions, and the helpers shared with Jest use them
    globals: true,
    clearMocks: true,
    restoreMocks: true,
    setupFiles: ['./common/src/testing/setupVitest.ts'],
    // Some publish ES modules with extensionless imports, which Node refuses
    server: { deps: { inline: [/@linagora\//] } },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: specs('ts'),
          exclude
        }
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: JSDOM_SPECS,
          setupFiles: [
            './common/src/testing/setupVitestDom.ts',
            './common/src/testing/jsdomScreen.ts',
            './common/src/testing/layoutStubs.ts'
          ]
        }
      },
      {
        extends: true,
        // Vite would serve index.html, an rsbuild template it cannot parse
        appType: 'custom',
        test: {
          name: 'browser',
          include: specs('tsx'),
          exclude,
          setupFiles: [
            './common/src/testing/setupVitestDom.ts',
            './common/src/testing/setupVitestBrowser.ts'
          ],
          browser: {
            enabled: true,
            provider: playwright({
              contextOptions: { timezoneId: 'UTC', locale: 'en-US' }
            }),
            headless: true,
            instances: [{ browser: 'chromium' }],
            viewport: { width: 1280, height: 800 }
          }
        }
      }
    ]
  }
})
