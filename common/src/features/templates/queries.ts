import { queryOptions } from '@tanstack/react-query'
import type { JmapClient } from '@linagora/jmap-client-ts'

import type { QueryOptionsFor } from '@common/app/queryOptionsTypes'
import { maxObjectsInGet } from '@common/jmap/maxObjectsInGet'

/**
 * The templates the picker lists, newest first: a few to pick from, the
 * others are found by a search (`text`) on the server
 */
export const TEMPLATES_LIMIT = 16

export interface TemplateSummary {
  id: string
  subject: string
  preview: string
  /** The Templates folder holding it */
  mailboxId: string
  receivedAt: string
}

export type TemplateListKey = readonly [
  'templates',
  string,
  'list',
  readonly string[],
  string
]

export const templateKeys = {
  all: (accountId: string): readonly ['templates', string] => [
    'templates',
    accountId
  ],
  list: (
    accountId: string,
    mailboxIds: readonly string[],
    text: string
  ): TemplateListKey => [
    ...templateKeys.all(accountId),
    'list',
    mailboxIds,
    text
  ]
}

/**
 * The newest `TEMPLATES_LIMIT` templates of the given Templates folders (the
 * user's and the ones of the team mailboxes they can read), the ones
 * matching `text` (subject, body…) when it is not empty: per folder,
 * `Email/query` then `Email/get` of its ids by back-reference, as many as
 * `maxObjectsInGet` allows, merged. The server searches, so that a template
 * past the first ones is found too. It is read each time the picker opens
 * (`staleTime` 0): templates are saved from composers and from other
 * clients.
 */
export function templatesQueryOptions(
  client: JmapClient,
  accountId: string,
  mailboxIds: readonly string[],
  text = ''
): QueryOptionsFor<TemplateSummary[], TemplateListKey> {
  const searched = text.trim()
  return queryOptions({
    queryKey: templateKeys.list(accountId, mailboxIds, searched),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const limit = Math.min(
        TEMPLATES_LIMIT,
        maxObjectsInGet(await client.getSession())
      )
      const perFolder = await Promise.all(
        mailboxIds.map(async mailboxId => {
          const [, found] = await client.request(
            builder => {
              const query = builder.call('Email/query', {
                accountId,
                filter:
                  searched === ''
                    ? { inMailbox: mailboxId }
                    : { inMailbox: mailboxId, text: searched },
                sort: [{ property: 'receivedAt', isAscending: false }],
                limit
              })
              const get = builder.call('Email/get', {
                accountId,
                '#ids': query.ref('/ids'),
                properties: ['id', 'subject', 'preview', 'receivedAt']
              })
              return [query, get]
            },
            { signal }
          )
          return found.list.map((email): TemplateSummary => ({
            id: email.id,
            subject: email.subject ?? '',
            preview: email.preview,
            mailboxId,
            receivedAt: email.receivedAt
          }))
        })
      )
      return perFolder
        .flat()
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
        .slice(0, limit)
    }
  })
}
