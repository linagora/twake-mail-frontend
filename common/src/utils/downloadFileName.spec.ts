import fs from 'node:fs'
import path from 'node:path'

import {
  downloadFileName,
  FALLBACK_DOWNLOAD_NAME,
  MAX_DOWNLOAD_NAME_BYTES
} from './downloadFileName'

const encoder = new TextEncoder()

function bytes(text: string): number {
  return encoder.encode(text).length
}

/** The rules a saved name breaks, whatever the input: none expected */
function brokenRules(name: string): string[] {
  const rules: [string, boolean][] = [
    ['not empty', name !== ''],
    ['well-formed UTF-16', name.isWellFormed()],
    ['within its bytes', bytes(name) <= MAX_DOWNLOAD_NAME_BYTES],
    ['no reserved character', !/[/\\:*?"<>|]/.test(name)],
    ['no invisible character', !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)],
    ['no dot nor space at an end', !/^[.\s]|[.\s]$/u.test(name)],
    [
      'no Windows device',
      !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\s*(?:\.|$)/iu.test(name)
    ],
    ['stable', downloadFileName(name) === name]
  ]
  return rules.filter(([, holds]) => !holds).map(([rule]) => rule)
}

describe('downloadFileName', () => {
  it.each([
    'report 2026.pdf',
    'archive.tar.gz',
    'Présentation équipe.pptx',
    '会议记录.docx',
    'résumé (final) [v2] #3 & co.odt',
    'README',
    'CONSOLE.txt',
    'con-notes.txt',
    'nul_values.csv',
    'com10.log'
  ])('keeps %j as it is', name => {
    expect(downloadFileName(name)).toBe(name)
  })

  it.each(['/', '\\', ':', '*', '?', '"', '<', '>', '|'])(
    'turns %j into _',
    character => {
      expect(downloadFileName(`a${character}b.txt`)).toBe('a_b.txt')
    }
  )

  it.each([
    ['../../.bashrc', '_.._.bashrc'],
    ['..\\..\\Windows\\win.ini', '_.._Windows_win.ini'],
    ['/etc/passwd', '_etc_passwd'],
    ['C:\\Users\\Public\\run.bat', 'C__Users_Public_run.bat'],
    ['\\\\server\\share\\file.txt', '__server_share_file.txt'],
    ['a/../b.txt', 'a_.._b.txt'],
    ['file.txt:stream', 'file.txt_stream']
  ])('never saves %j as a path, but as %j', (name, expected) => {
    expect(downloadFileName(name)).toBe(expected)
  })

  it.each([
    ['NUL', 'a\u0000b.txt'],
    ['BEL', 'a\u0007b.txt'],
    ['TAB', 'a\tb.txt'],
    ['LF', 'a\nb.txt'],
    ['CR', 'a\rb.txt'],
    ['ESC', 'a\u001bb.txt'],
    ['DEL', 'a\u007fb.txt'],
    ['C1 NEL', 'a\u0085b.txt'],
    ['C1 CSI', 'a\u009bb.txt'],
    ['ALM', 'a\u061cb.txt'],
    ['LRM', 'a\u200eb.txt'],
    ['RLM', 'a\u200fb.txt'],
    ['LRE', 'a\u202ab.txt'],
    ['RLE', 'a\u202bb.txt'],
    ['PDF', 'a\u202cb.txt'],
    ['LRO', 'a\u202db.txt'],
    ['RLO', 'a\u202eb.txt'],
    ['LRI', 'a\u2066b.txt'],
    ['RLI', 'a\u2067b.txt'],
    ['FSI', 'a\u2068b.txt'],
    ['PDI', 'a\u2069b.txt'],
    ['ZWSP', 'a\u200bb.txt'],
    ['ZWNJ', 'a\u200cb.txt'],
    ['WJ', 'a\u2060b.txt'],
    ['BOM', 'a\ufeffb.txt'],
    ['soft hyphen', 'a\u00adb.txt'],
    ['line separator', 'a\u2028b.txt'],
    ['paragraph separator', 'a\u2029b.txt'],
    ['lone high surrogate', 'a\ud800b.txt'],
    ['lone low surrogate', 'a\udc00b.txt']
  ])('drops the invisible %s', (_, name) => {
    expect(downloadFileName(name)).toBe('ab.txt')
  })

  it('shows the real extension of a name spoofed with bidi controls', () => {
    expect(downloadFileName('invoice\u202efdp.exe')).toBe('invoicefdp.exe')
    expect(downloadFileName('photo\u2067gpj\u2069.exe')).toBe('photogpj.exe')
  })

  it.each([
    ['.bashrc', 'bashrc'],
    ['...hidden', 'hidden'],
    ['report.pdf.', 'report.pdf'],
    ['report.pdf . . ', 'report.pdf'],
    ['  spaced name.txt  ', 'spaced name.txt'],
    ['\u00a0nbsp.txt\u00a0', 'nbsp.txt']
  ])('trims the dots and spaces around %j', (name, expected) => {
    expect(downloadFileName(name)).toBe(expected)
  })

  it.each([
    '',
    '.',
    '..',
    '...',
    ' ',
    ' . . ',
    '\u202e',
    '\u0000\u200b',
    '\ud800'
  ])('falls back to "download" for %j', name => {
    expect(downloadFileName(name)).toBe(FALLBACK_DOWNLOAD_NAME)
  })

  it.each([
    ['CON', '_CON'],
    ['con', '_con'],
    ['Con.txt', '_Con.txt'],
    ['PRN.pdf', '_PRN.pdf'],
    ['aux', '_aux'],
    ['NUL.tar.gz', '_NUL.tar.gz'],
    ['COM1', '_COM1'],
    ['com9.log', '_com9.log'],
    ['LPT1.txt', '_LPT1.txt'],
    ['lpt0', '_lpt0'],
    ['COM¹.txt', '_COM¹.txt'],
    ['LPT³', '_LPT³'],
    ['CON .txt', '_CON .txt'],
    ['con.', '_con'],
    ['  nul  ', '_nul']
  ])('does not save %j as a Windows device', (name, expected) => {
    expect(downloadFileName(name)).toBe(expected)
  })

  it('composes the accented letters, so that a name is counted once', () => {
    expect(downloadFileName('re\u0301sume\u0301.pdf')).toBe('résumé.pdf')
  })

  describe('length', () => {
    it('cuts a long name to its budget of bytes, keeping its extension', () => {
      const name = downloadFileName(`${'a'.repeat(300)}.pdf`)

      expect(bytes(name)).toBe(MAX_DOWNLOAD_NAME_BYTES)
      expect(name).toBe(`${'a'.repeat(MAX_DOWNLOAD_NAME_BYTES - 4)}.pdf`)
    })

    it.each([
      ['two', 'é'],
      ['three', '報'],
      ['four', '😀']
    ])(
      'counts the bytes of %s-byte characters, never the characters',
      (_, character) => {
        const name = downloadFileName(`${character.repeat(300)}.pdf`)

        expect(bytes(name)).toBeLessThanOrEqual(MAX_DOWNLOAD_NAME_BYTES)
        expect(bytes(name)).toBeGreaterThan(MAX_DOWNLOAD_NAME_BYTES - 4 - 4)
        expect(name.endsWith(`${character}.pdf`)).toBe(true)
        expect(name.isWellFormed()).toBe(true)
      }
    )

    it.each([
      ['a flag', '🇫🇷'],
      ['a skin tone', '👍🏽'],
      ['an accent kept apart', 'e\u0301\u0302']
    ])('never splits %s', (_, grapheme) => {
      const name = downloadFileName(`${grapheme.repeat(200)}.txt`)
      const stem = name.slice(0, -'.txt'.length).normalize('NFC')

      expect(
        stem.split(grapheme.normalize('NFC')).every(part => part === '')
      ).toBe(true)
      expect(bytes(name)).toBeLessThanOrEqual(MAX_DOWNLOAD_NAME_BYTES)
    })

    it('drops an extension too long to be one, and cuts the name', () => {
      const name = downloadFileName(`report.${'x'.repeat(300)}`)

      expect(bytes(name)).toBe(MAX_DOWNLOAD_NAME_BYTES)
      expect(name.startsWith('report.xxx')).toBe(true)
    })

    it('keeps a long extension of 16 characters', () => {
      const extension = `.${'x'.repeat(15)}`

      expect(
        downloadFileName(`${'a'.repeat(300)}${extension}`).endsWith(extension)
      ).toBe(true)
    })

    it('trims the spaces and dots the cut leaves before the extension', () => {
      const name = downloadFileName(
        `${'a'.repeat(MAX_DOWNLOAD_NAME_BYTES - 6)} . ${'b'.repeat(50)}.pdf`
      )

      expect(name).toBe(`${'a'.repeat(MAX_DOWNLOAD_NAME_BYTES - 6)}.pdf`)
    })

    it('does not turn a long name into a Windows device by cutting it', () => {
      expect(downloadFileName(`con${' '.repeat(300)}x.pdf`)).toBe('_con.pdf')
    })

    it('keeps a long reserved name within its budget once prefixed', () => {
      const name = downloadFileName(`con.${'x'.repeat(300)}`)

      expect(name.startsWith('_con.')).toBe(true)
      expect(bytes(name)).toBeLessThanOrEqual(MAX_DOWNLOAD_NAME_BYTES)
    })

    it('falls back when a single character is over the budget', () => {
      expect(downloadFileName(`e${'\u0301'.repeat(500)}`)).toBe(
        FALLBACK_DOWNLOAD_NAME
      )
    })
  })

  it('reads a huge name in linear time (no ReDoS)', () => {
    const start = performance.now()

    downloadFileName(`a${' .'.repeat(200_000)}b${' '.repeat(200_000)}c`)

    expect(performance.now() - start).toBeLessThan(2000)
  })

  describe('whatever the name (fuzz)', () => {
    /** A seeded generator (mulberry32): a failure replays */
    function makeRandom(seed: number): () => number {
      let state = seed
      return () => {
        state = (state + 0x6d2b79f5) | 0
        let value = Math.imul(state ^ (state >>> 15), 1 | state)
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296
      }
    }

    const PIECES = [
      'a', 'Z', '0', ' ', '.', '..', '_', '-', '/', '\\', ':', '*', '?', '"',
      '<', '>', '|', '\u0000', '\t', '\n', '\u007f', '\u0085', '\u00a0',
      '\u00ad', '\u061c', '\u200b', '\u200d', '\u200e', '\u202e', '\u2066',
      '\u2069', '\u2028', '\ufeff', '\ud800', '\udfff', 'é', 'e\u0301', '報',
      '😀', '🇫🇷', '👍🏽', '👨‍👩‍👧', '\u0301', 'con', 'NUL', 'com1', 'LPT¹',
      '.pdf', '.exe', '.tar.gz', '／', '∕'
    ] // prettier-ignore

    it.each([1, 2, 3, 4, 5, 6, 7, 8])('holds to every rule (seed %i)', seed => {
      const random = makeRandom(seed)
      const failures: {
        run: number
        name: string
        saved: string
        broken: string[]
      }[] = []
      for (let run = 0; run < 400; run += 1) {
        const length = Math.floor(random() ** 2 * 250)
        const name = Array.from(
          { length },
          () => PIECES[Math.floor(random() * PIECES.length)]
        ).join('')
        const saved = downloadFileName(name)
        const broken = brokenRules(saved)
        if (broken.length > 0) failures.push({ run, name, saved, broken })
      }

      expect(failures).toEqual([])
    })
  })

  it('is the only way a file is saved: every download goes through saveBlob', () => {
    const repository = path.resolve(__dirname, '../../..')
    const roots = [
      'common/src',
      ...fs
        .readdirSync(path.join(repository, 'apps'))
        .map(app => `apps/${app}/src`)
        .filter(root => fs.existsSync(path.join(repository, root)))
    ]
    const sources = (directory: string): string[] =>
      fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const entryPath = path.join(directory, entry.name)
        if (entry.isDirectory()) return sources(entryPath)
        return /\.tsx?$/.test(entry.name) && !/\.spec\.tsx?$/.test(entry.name)
          ? [entryPath]
          : []
      })
    const downloads = roots
      .flatMap(root => sources(path.join(repository, root)))
      .filter(file =>
        /\.download\s*=(?!=)|\bdownload=[{"']|setAttribute\(\s*['"]download['"]|showSaveFilePicker/.test(
          fs.readFileSync(file, 'utf8')
        )
      )
      .map(file => path.relative(repository, file).split(path.sep).join('/'))

    expect(downloads).toEqual(['common/src/utils/saveBlob.ts'])
  })
})
