// Folders whose specs run in Vitest. Jest runs every other spec, and skips
// these, until it leaves the project.
export const VITEST_DIRS: readonly string[] = [
  'common/src/ds',
  'common/src/features/auth',
  'common/src/features/composer',
  'common/src/features/email',
  'common/src/features/loading',
  'common/src/features/thread'
]
