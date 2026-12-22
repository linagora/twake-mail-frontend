/** Path separators and the characters Windows refuses in a file name */
const RESERVED_CHARACTERS = /[/\\:*?"<>|]/g

/**
 * Invisible characters: controls (`Cc`), format characters (`Cf`: bidi
 * marks, embeddings, overrides and isolates, which can spoof an extension,
 * zero-width characters, the byte order mark, the soft hyphen…), lone
 * surrogates (`Cs`) and the line and paragraph separators
 */
const INVISIBLE_CHARACTERS = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu

/**
 * Dots and white space at either end: hidden files, names Windows trims.
 * (?<!…): a run is tried from its first character only (ReDoS)
 */
const EDGE_DOTS_AND_SPACES = /^[.\s]+|(?<![.\s])[.\s]+$/gu

/**
 * The device names Windows reserves, with or without an extension
 * (`CON`, `nul.txt`, `COM1.tar.gz`, `LPT¹`)
 */
const WINDOWS_DEVICE_NAME =
  /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\s*(?:\.|$)/iu

/**
 * Most file systems cap a name at 255 bytes: room is left for what the
 * browser adds on a name already taken (` (1)`)
 */
export const MAX_DOWNLOAD_NAME_BYTES = 200

/** The longest extension kept whole when the name is cut, in characters */
const MAX_EXTENSION_LENGTH = 16

export const FALLBACK_DOWNLOAD_NAME = 'download'

const encoder = new TextEncoder()

function byteLength(text: string): number {
  return encoder.encode(text).length
}

/**
 * The user-perceived characters, so that a cut never splits one; the code
 * points where `Intl.Segmenter` is missing
 */
function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== 'function') return Array.from(text)
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  return Array.from(segmenter.segment(text), ({ segment }) => segment)
}

/** A leading `_` for a device name Windows reserves */
function withoutDeviceName(name: string): string {
  return WINDOWS_DEVICE_NAME.test(name) ? `_${name}` : name
}

function trimEdges(name: string): string {
  return name.replace(EDGE_DOTS_AND_SPACES, '')
}

/** The last extension (`.pdf`), when it is short enough to be one */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return ''
  const extension = name.slice(dot)
  return Array.from(extension).length <= MAX_EXTENSION_LENGTH ? extension : ''
}

/** Cut to `MAX_DOWNLOAD_NAME_BYTES` bytes of UTF-8, the extension kept */
function capLength(name: string): string {
  if (byteLength(name) <= MAX_DOWNLOAD_NAME_BYTES) return name
  const extension = extensionOf(name)
  const budget = MAX_DOWNLOAD_NAME_BYTES - byteLength(extension)
  let stem = ''
  let size = 0
  for (const grapheme of graphemes(
    name.slice(0, name.length - extension.length)
  )) {
    size += byteLength(grapheme)
    if (size > budget) break
    stem += grapheme
  }
  return `${trimEdges(stem)}${extension}`
}

/**
 * The name a file is saved under, whatever the email or the server gave: a
 * single file name, never a path. The path separators and the characters
 * Windows refuses become `_`; invisible characters (controls, bidi and
 * zero-width characters, lone surrogates) are dropped; dots and white space
 * are trimmed at both ends (no hidden file, no `.` nor `..`); a device name
 * Windows reserves gets a leading `_`; the name is cut to
 * `MAX_DOWNLOAD_NAME_BYTES` bytes of UTF-8, its extension kept, without
 * splitting a character. `download` when nothing usable is left. Saving
 * the result again gives the same name.
 */
export function downloadFileName(name: string): string {
  const clean = trimEdges(
    name
      .replace(INVISIBLE_CHARACTERS, '')
      .normalize('NFC')
      .replace(RESERVED_CHARACTERS, '_')
  )
  // Prefixed before the cut, which keeps the start; again after it, as
  // trimming the cut stem can leave one (`con   …   .pdf`), short then
  const capped = withoutDeviceName(capLength(withoutDeviceName(clean)))
  return capped === '' || capped.startsWith('.')
    ? FALLBACK_DOWNLOAD_NAME
    : capped
}
