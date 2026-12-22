import type { CallOptions, JmapClient } from '@linagora/jmap-client-ts'

import { getInChunks } from '@common/jmap/maxObjectsInGet'

import type { TargetEmail } from './planEmailChanges'

/**
 * The mailboxes and keywords of `ids` as the server holds them now, in
 * chunks of `maxObjectsInGet`. An email gone since is not in the list.
 * Read before an undo: the email may have been moved since by another tab
 * or client, and the loaded lists may not know where it is (it left them).
 */
export async function fetchCurrentEmails(
  client: JmapClient,
  accountId: string,
  ids: readonly string[],
  options: CallOptions = {}
): Promise<TargetEmail[]> {
  if (ids.length === 0) return []
  const { list } = await getInChunks(
    client,
    ids,
    (builder, chunk) =>
      builder.call('Email/get', {
        accountId,
        ids: chunk,
        properties: ['id', 'mailboxIds', 'keywords']
      }),
    options
  )
  return list.map(({ id, mailboxIds, keywords }) => ({
    id,
    mailboxIds,
    keywords
  }))
}
