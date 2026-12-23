// A .tsx spec, run in jsdom: `draftHtml` loads the sanitizer, which needs a
// window
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { DRIVE_CARD_BLOCK } from '@common/features/drive/driveCard'

import { blockDisplay } from './draftHtml'

/**
 * An `inline` HtmlBlock renders its HTML in the page of the app, not in a
 * sandboxed frame (`HtmlBlockView`): only HTML the app built or sanitized
 * itself may get there (the signature, sanitized by `sanitizeSignature`, and
 * the Drive cards, escaped by `driveCardsBlock`). These tests list the code
 * that creates such blocks, so that a new producer is reviewed.
 */

const REPOSITORY = path.resolve(__dirname, '../../../..')
// The sources of `common` and of each app, nothing generated
const SOURCE_ROOTS = [
  'common/src',
  ...fs
    .readdirSync(path.join(REPOSITORY, 'apps'))
    .map(app => `apps/${app}/src`)
    .filter(root => fs.existsSync(path.join(REPOSITORY, root)))
]

function listSources(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' || entry.name === 'dist'
        ? []
        : listSources(entryPath)
    }
    return /\.tsx?$/.test(entry.name) && !/\.spec\.tsx?$/.test(entry.name)
      ? [entryPath]
      : []
  })
}

const SOURCES: ReadonlyMap<string, string> = new Map(
  SOURCE_ROOTS.flatMap(root => listSources(path.join(REPOSITORY, root))).map(
    file => [
      path.relative(REPOSITORY, file).split(path.sep).join('/'),
      fs.readFileSync(file, 'utf8')
    ]
  )
)

/**
 * The files where `pattern` matches, with the text of each match, in the
 * order of their paths (`readdirSync` promises none)
 */
function findInSources(pattern: RegExp): [string, string[]][] {
  return Array.from(SOURCES)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([file, text]): [string, string[]] => [
      file,
      Array.from(text.matchAll(pattern), match => match[0])
    ])
    .filter(([, matches]) => matches.length > 0)
}

describe('inline HtmlBlocks', () => {
  it('reads the sources of the app', () => {
    expect(SOURCES.has('common/src/features/composer/ComposerForm.tsx')).toBe(
      true
    )
  })

  it('are inserted by command for the Drive cards only', () => {
    // Every call, whatever its arguments (a variable, nested braces…)
    expect(
      findInSources(/\binsertHtmlBlock\s*(?:\?\.)?\(/g).map(
        ([file, calls]): [string, number] => [file, calls.length]
      )
    ).toEqual([['common/src/features/composer/ComposerForm.tsx', 1]])
    expect(
      findInSources(/\.insertHtmlBlock\(\{[^}]*\}\)/g).map(
        ([file, calls]): [string, string[]] => [
          file,
          calls.map(call => call.replace(/\s+/g, ' '))
        ]
      )
    ).toEqual([
      [
        'common/src/features/composer/ComposerForm.tsx',
        [
          ".insertHtmlBlock({ html: driveCardsBlock(picked, t('composer.drive.openInDrive')), kind: DRIVE_CARD_BLOCK, display: 'inline' })"
        ]
      ]
    ])
  })

  it('are created as nodes or written as HTML for the signature only, besides', () => {
    expect(
      findInSources(/display: 'inline'|data-html-block-display="inline"/g).map(
        ([file]) => file
      )
    ).toEqual([
      'common/src/features/composer/ComposerForm.tsx',
      'common/src/features/composer/signature.ts'
    ])
    const signature = SOURCES.get('common/src/features/composer/signature.ts')
    expect(signature).toMatch(
      /export function signatureBlock\(html: string\): string \{\n\s+return `<div data-html-block="signature" data-html-block-display="inline">/
    )
    expect(signature).toMatch(
      /htmlBlock\?\.create\(\{\n\s+html,\n\s+kind: 'signature',\n\s+display: 'inline'\n\s+\}\)/
    )
  })

  it('are parsed back from HTML for the signature and the Drive cards only', () => {
    expect(blockDisplay('signature')).toBe('inline')
    expect(blockDisplay(DRIVE_CARD_BLOCK)).toBe('inline')
    expect(blockDisplay('quote')).toBe('frame')
    expect(blockDisplay('block')).toBe('frame')
    expect(blockDisplay('anything')).toBe('frame')
  })
})
