import type { EmailDetail } from '@common/features/email/queries'

/** Slug of Twake Project on the Workplace, the service of `CREATE com.twake.tasks` */
export const PROJECT_SLUG = 'project'

/** The doctype of the intent that creates a task in Twake Project */
export const TASKS_DOCTYPE = 'com.twake.tasks'

/** What Twake Project keeps of a title and of a description (it cuts the rest) */
export const TITLE_MAX_LENGTH = 500
export const DESCRIPTION_MAX_LENGTH = 50_000

/** The data of the intent: both fill the new task form, the description in Markdown */
export interface TaskDraft {
  title: string
  description: string
}

/** What the intent gives back once the task is saved */
export interface CreatedTask {
  id: string
  key: string
  title: string
  url: string
}

/** What is not written for this email: quoted history, signatures, code */
const NOT_THE_MESSAGE = [
  'blockquote',
  '.gmail_quote',
  '.gmail_signature',
  '.tmail-signature',
  '#divRplyFwdMsg',
  '.moz-cite-prefix',
  'style',
  'script',
  'head',
  'title'
].join(',')

/** Blocks end their line; paragraphs, as their margin shows, an empty one too */
const BLOCKS = 'div, li, tr'
const PARAGRAPHS = 'p, h1, h2, h3, h4, h5, h6, pre, table, ul, ol'

/** The text of an HTML body part, without the quoted history nor the signature */
function htmlText(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  body.querySelectorAll(NOT_THE_MESSAGE).forEach(element => {
    element.remove()
  })
  body.querySelectorAll('br').forEach(element => {
    element.replaceWith('\n')
  })
  body.querySelectorAll(BLOCKS).forEach(element => {
    element.append('\n')
  })
  body.querySelectorAll(PARAGRAPHS).forEach(element => {
    element.append('\n\n')
  })
  return body.textContent
}

/**
 * The text of an email as its body parts hold it (HTML, or text when it has
 * no HTML), without the quoted history nor the signature: lines trimmed,
 * at most one empty line in a row
 */
export function emailText(
  email: Pick<EmailDetail, 'htmlBody' | 'bodyValues'>
): string {
  const parts = email.htmlBody.map(part => {
    const value =
      part.partId === null ? undefined : email.bodyValues[part.partId]?.value
    if (value === undefined) return ''
    return part.type === 'text/html' ? htmlText(value) : value
  })
  return parts
    .join('\n\n')
    .split(/\r\n|\r|\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** `text`, null when it is empty or absent */
const nonEmpty = (text: string | null | undefined): string | null =>
  text === undefined || text === null || text === '' ? null : text

const MARKDOWN_PUNCTUATION = /[!-/:-@[-`{-~]/g

/** A name on a line of its own, where Markdown reads nothing in it */
const plainLine = (text: string): string =>
  text.replace(/\s+/g, ' ').trim().replace(MARKDOWN_PUNCTUATION, '\\$&')

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** `text` within `room` characters, cut between graphemes, with an ellipsis */
function fit(text: string, room: number): string {
  if (text.length <= room) return text
  const end = segmenter.segment(text).containing(room - 1)?.index ?? room - 1
  return `${text.slice(0, end).replace(/\s+$/, '')}…`
}

/** Twake Project shows the start of a passage as the title of its task */
export const SELECTION_TITLE_LENGTH = 80

/** What a draft says of an email, beside the text it quotes */
interface DraftOptions {
  /** Opens the email in Twake Mail, wherever it is filed */
  link: string
  /** The title of an email without a subject */
  noSubject: string
}

type DraftEmail = Pick<EmailDetail, 'subject' | 'from'>

/** The subject of `email`, on one line, or `noSubject` */
function subjectOf(email: DraftEmail, noSubject: string): string {
  return nonEmpty(email.subject?.replace(/\s+/g, ' ').trim()) ?? noSubject
}

/**
 * The description of a task: `text` as a quote, then who sent the email
 * and its subject, then the link to the email; the quote cut so that it fits
 */
function quotedDescription(
  text: string,
  email: DraftEmail,
  { link, noSubject }: DraftOptions
): string {
  const sender = email.from?.[0]
  const author = sender ? (nonEmpty(sender.name?.trim()) ?? sender.email) : null
  const from = [author, subjectOf(email, noSubject)]
    .filter(part => part !== null)
    .map(plainLine)
  const ending = `\n\n${from.join(' · ')}\n\n<${link}>`
  const quote =
    text === ''
      ? ''
      : fit(
          text
            .split('\n')
            .map(line => (line === '' ? '>' : `> ${line}`))
            .join('\n'),
          DESCRIPTION_MAX_LENGTH - ending.length
        )
  return quote === '' ? ending.trimStart() : `${quote}${ending}`
}

/**
 * The task the intent proposes for a whole email, as « Create a task » on
 * a message of Twake Chat: the subject as title; the text of the email as a
 * quote, then who sent it and its subject, then the link to the email
 */
export function taskDraftOfEmail(
  email: Pick<EmailDetail, 'subject' | 'from' | 'htmlBody' | 'bodyValues'>,
  options: DraftOptions
): TaskDraft {
  return {
    title: fit(subjectOf(email, options.noSubject), TITLE_MAX_LENGTH),
    description: quotedDescription(emailText(email), email, options)
  }
}

/** The lines of a selected text, trimmed, at most one empty line in a row */
function selectedLines(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** The start of `text`, on one line, cut after a word when it is long */
function startOf(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  if (line.length <= SELECTION_TITLE_LENGTH) return line
  const cut = fit(line, SELECTION_TITLE_LENGTH).slice(0, -1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${lastSpace > SELECTION_TITLE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut}…`
}

/**
 * The task the intent proposes for a passage selected in an email: the
 * start of the passage as title; the passage as a quote, then who sent the
 * email and its subject, then the link to the email
 */
export function taskDraftOfSelection(
  email: DraftEmail,
  text: string,
  options: DraftOptions
): TaskDraft {
  const passage = selectedLines(text)
  const title = startOf(passage)
  return {
    title:
      title === ''
        ? fit(subjectOf(email, options.noSubject), TITLE_MAX_LENGTH)
        : title,
    description: quotedDescription(passage, email, options)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** The task the intent ended with, null when it gave something else */
export function readCreatedTask(result: unknown): CreatedTask | null {
  if (!isRecord(result)) return null
  const { id, key, title, url } = result
  return typeof id === 'string' &&
    typeof key === 'string' &&
    typeof title === 'string' &&
    typeof url === 'string'
    ? { id, key, title, url }
    : null
}

/** The link of a task, when it is an https (or http) page; null otherwise */
export function safeTaskUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.href
      : null
  } catch {
    return null
  }
}
