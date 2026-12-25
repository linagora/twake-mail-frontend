import type { EmailAddress } from '@linagora/jmap-client-ts'

import { findReferencedCids } from '@common/features/email/emailBody'
import { sanitizeEmailHtml } from '@common/features/email/sanitizeEmailHtml'

import { BLOCKQUOTE_STYLE } from './emailHtml'

/**
 * Quoting an email in a reply or a forward, as tmail-flutter does
 * (editor_view_mixin.dart, email_action_type_extension.dart):
 *
 *   <cite style="text-align: left;display: block;">On Mar 5, 2026 at 3:04 PM, John &lt;john@x&gt; wrote:</cite>
 *   <blockquote style="margin-left:8px;…;border-left:5px solid #eee;">ORIGINAL</blockquote>
 *
 * tmail-flutter writes `</br>` between the forward header lines; this
 * writes `<br>`.
 */

export type QuoteMode = 'reply' | 'forward'

export interface QuotedEmail {
  receivedAt: string
  subject: string | null
  from: EmailAddress[] | null
  to: EmailAddress[] | null
  cc: EmailAddress[] | null
  bcc: EmailAddress[] | null
  replyTo: EmailAddress[] | null
  /** Raw HTML of the body (text bodies already turned into HTML) */
  html: string
}

export interface QuoteLabels {
  /** `On %{sentDate}, %{emailAddress} wrote:`, already interpolated */
  replyHeader: (sentDate: string, emailAddress: string) => string
  /** `%{date} at %{time}`, already interpolated */
  dateTime: (date: string, time: string) => string
  forwarded: string
  subject: string
  date: string
  from: string
  to: string
  cc: string
  bcc: string
  replyTo: string
}

const CITE_STYLE = 'text-align: left;display: block;'

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function hasDisplayName(address: EmailAddress): boolean {
  const name = address.name?.trim() ?? ''
  return name !== '' && name.toLowerCase() !== address.email.toLowerCase()
}

/**
 * `Name <email>`, or the bare `email` when there is no name or the name is
 * the address itself (tmail-flutter), comma separated, not escaped
 */
function addressList(addresses: EmailAddress[] | null): string {
  return (addresses ?? [])
    .map(address =>
      hasDisplayName(address)
        ? `${address.name} <${address.email}>`
        : address.email
    )
    .join(', ')
}

/** {@link addressList}, escaped */
export function formatAddresses(addresses: EmailAddress[] | null): string {
  return escapeHtml(addressList(addresses))
}

/**
 * tmail-flutter's `yMMMd` date and `jm` time, in the UI language, joined by
 * the localized `%{date} at %{time}`
 */
export function formatQuoteDate(
  isoDate: string,
  locale: string,
  labels: Pick<QuoteLabels, 'dateTime'>
): string {
  const date = new Date(isoDate)
  const day = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date)
  const time = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(date)
  return labels.dateTime(day, time)
}

/**
 * The quoted body, sanitized but with its `cid:` images untouched: that is
 * the form the composer keeps and sends; the URLs are only for display.
 * Signatures of the quoted email stop being signatures (tmail-flutter's
 * SignatureTransformer).
 */
export function sanitizeQuotedHtml(html: string): string {
  const cids = findReferencedCids(html)
  const keepCids = new Map(Array.from(cids, cid => [cid, `cid:${cid}`]))
  // The quote is sent as it was received: its remote images stay
  const sanitized = sanitizeEmailHtml(html, {
    inlineImageUrls: keepCids,
    allowRemoteContent: true
  }).html
  return scopeStyles(
    sanitized.replaceAll(
      'class="tmail-signature"',
      'class="tmail-signature-blocked"'
    ),
    QUOTE_SCOPE
  )
}

/** The element that holds the quote in the sent HTML (see HtmlBlock) */
export const QUOTE_SCOPE = '[data-html-block="quote"]'

function scopeSelector(selector: string, scope: string): string {
  return selector
    .split(',')
    .map(part => {
      const trimmed = part.trim()
      // `body` rules style the quoted body, not the header above it
      const rooted = trimmed.replace(/^(html|body|:root)(\s+|$)/i, '')
      if (rooted === trimmed) return `${scope} ${trimmed}`
      return rooted === ''
        ? `${scope} > blockquote`
        : `${scope} > blockquote ${rooted}`
    })
    .join(', ')
}

function scopeRules(rules: CSSRuleList, scope: string): string {
  return (
    Array.from(rules)
      .map(rule => {
        if (rule instanceof CSSStyleRule) {
          return `${scopeSelector(rule.selectorText, scope)} { ${rule.style.cssText} }`
        }
        if (rule instanceof CSSMediaRule) {
          return `@media ${rule.conditionText} { ${scopeRules(rule.cssRules, scope)} }`
        }
        // @import, @font-face, @keyframes…: dropped
        return ''
      })
      // CSSOM serializes strings with their escapes decoded: a `<` there
      // could close the <style> element once written back as HTML
      .filter(text => text !== '' && !text.includes('<'))
      .join('\n')
  )
}

/**
 * Confines the `<style>` elements of a quoted email to the quote: once
 * sent, they would otherwise restyle the whole reply in the clients that
 * keep them (tmail-flutter included). `body` and `html` rules apply to the
 * quote itself.
 */
export function scopeStyles(html: string, scope: string): string {
  if (!/<style/i.test(html)) return html
  const root = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  ).body
  for (const style of Array.from(root.querySelectorAll('style'))) {
    const sheet = new CSSStyleSheet()
    try {
      sheet.replaceSync(style.textContent)
    } catch {
      style.remove()
      continue
    }
    style.textContent = scopeRules(sheet.cssRules, scope)
  }
  return root.innerHTML
}

function forwardHeader(
  email: QuotedEmail,
  labels: QuoteLabels,
  locale: string
): string {
  const lines: [string, string][] = [
    [labels.subject, escapeHtml(email.subject ?? '')],
    [
      labels.date,
      escapeHtml(formatQuoteDate(email.receivedAt, locale, labels))
    ],
    [labels.from, formatAddresses(email.from)],
    [labels.to, formatAddresses(email.to)],
    [labels.cc, formatAddresses(email.cc)],
    [labels.bcc, formatAddresses(email.bcc)],
    [labels.replyTo, formatAddresses(email.replyTo)]
  ]
  return [
    `------- ${escapeHtml(labels.forwarded)} -------`,
    ...lines
      .filter(([, value]) => value !== '')
      .map(([label, value]) => `${escapeHtml(label)}: ${value}`)
  ].join('<br>')
}

/** The header line (cite) and the quoted body (blockquote) */
export function buildQuoteHtml(
  mode: QuoteMode,
  email: QuotedEmail,
  labels: QuoteLabels,
  locale: string
): string {
  const header =
    mode === 'reply'
      ? escapeHtml(
          labels.replyHeader(
            formatQuoteDate(email.receivedAt, locale, labels),
            // Escaped once, as a whole, below
            addressList(email.from)
          )
        )
      : forwardHeader(email, labels, locale)
  return [
    `<cite style="${CITE_STYLE}">${header}</cite>`,
    `<blockquote style="${BLOCKQUOTE_STYLE}">${sanitizeQuotedHtml(email.html)}</blockquote>`
  ].join('')
}

/**
 * The prefixes a subject may already start with, by kind, after
 * mailing-list tags (`[dev]`), with an optional count (`Re[2]:`) and a
 * full-width colon: the standard ones and the translated ones other clients
 * write (Outlook's `AW:`, `SV:`, `R:`…, `WG:`, `TR:`, `RV:`, `I:`…, the
 * forwards Mail and tmail-flutter wrote in German, French, Spanish and
 * Vietnamese). Short words that also start ordinary subjects (`WG:`, `VS:`,
 * `TR:`) are forward prefixes only, so a reply to "WG: agenda" still gets
 * its `Re:`. The spaces after a count are matched with it: two `\s*` in a
 * row would share a run of spaces in every way (ReDoS).
 */
const ANSWER_PREFIX: Record<'Re:' | 'Fwd:', RegExp> = {
  'Re:':
    /^(?:\[[^\]]*\]\s*)*(?:re|aw|antw|sv|r|rif|odp)\s*(?:\[\d+\]\s*)?[:：]/iu,
  'Fwd:':
    /^(?:\[[^\]]*\]\s*)*(?:fwd?|wg|tr|rv|vs|vb|i|doorst|wtr|chuyển tiếp)\s*(?:\[\d+\]\s*)?[:：]/iu
}

/**
 * The subject of an answer: `Re:` or `Fwd:`, in every UI language, unless
 * the subject already starts with a prefix of the same kind, whatever the
 * case (a forward of "Re: Plans" is "Fwd: Re: Plans"). James threads two
 * messages only when their base subjects match, and its base subject
 * (RFC 5256) drops only `Re:`, `Fw:` and `Fwd:`: a translated prefix
 * (`Tr:`, `Ant:`…) would start a new conversation.
 */
export function prefixSubject(
  subject: string | null,
  prefix: 'Re:' | 'Fwd:'
): string {
  const current = (subject ?? '').trim()
  return ANSWER_PREFIX[prefix].test(current) ? current : `${prefix} ${current}`
}
