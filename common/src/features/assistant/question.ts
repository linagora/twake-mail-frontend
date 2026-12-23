import type { SearchFilter } from '@common/features/search/searchFilter'

/** How the card names what a search points at, instead of its ids */
export interface SearchNames {
  folder: (mailboxId: string) => string
  label: (keyword: string) => string
}

/** The flags of a search, each with the line that says it */
const FLAG_LINES = [
  ['unread', '- only unread emails'],
  ['starred', '- only starred emails'],
  ['hasAttachment', '- only emails with an attachment'],
  ['notIncludeEvents', '- without calendar invitations']
] as const satisfies readonly (readonly [keyof SearchFilter, string])[]

/** A text that says something, as a list of one value; none when blank */
function optional(value: string | null): string[] {
  return value === null || value.trim() === '' ? [] : [value.trim()]
}

/** What the search asks for with values, by the name the assistant reads */
function valuesOf(
  filter: SearchFilter,
  names: SearchNames
): [string, readonly string[]][] {
  const { scope, label, dateRange } = filter
  return [
    ['words', optional(filter.text)],
    ['from', filter.from],
    ['to', filter.to],
    ['subject', optional(filter.subject)],
    ['without the words', filter.notWords],
    ['folder', scope.kind === 'mailbox' ? [names.folder(scope.mailboxId)] : []],
    ['label', optional(label === null ? null : names.label(label))],
    ['received', optional(dateRange === 'allTime' ? null : dateRange)],
    ['received from day', optional(filter.startDate)],
    ['received until day', optional(filter.endDate)]
  ]
}

/**
 * The criteria of a search, one line each. A value goes in JSON quotes, so
 * that a crafted `/search?q=…` link stays data to the assistant: a quote or
 * a line break in it is escaped and cannot close the value.
 */
function criteriaOf(filter: SearchFilter, names: SearchNames): string[] {
  const valueLines = valuesOf(filter, names)
    .filter(([, values]) => values.length > 0)
    .map(
      ([name, values]) =>
        `- ${name}: ${values.map(value => JSON.stringify(value)).join(', ')}`
    )
  const everywhere =
    filter.scope.kind === 'everywhere' ? ['- folder: all of them'] : []
  const flagLines = FLAG_LINES.filter(([flag]) => filter[flag]).map(
    ([, line]) => line
  )
  return [...valueLines, ...everywhere, ...flagLines]
}

/**
 * The message the card sends by itself: the translated sentence `ask` (which
 * tells the assistant to answer briefly, in its language, and to change
 * nothing), then the criteria of the search.
 *
 * Used by: useAssistantConversation
 */
export function buildQuestion(
  ask: string,
  filter: SearchFilter,
  names: SearchNames
): string {
  return [ask, ...criteriaOf(filter, names)].join('\n')
}
