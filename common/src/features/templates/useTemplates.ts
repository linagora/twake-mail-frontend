import {
  keepPreviousData,
  useQuery,
  type UseQueryResult
} from '@tanstack/react-query'

import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'

import { templatesQueryOptions, type TemplateSummary } from './queries'

/**
 * The templates of the Templates folders matching `text`, read while
 * `enabled` (the picker is open); the previous list stays shown while the
 * next one loads
 */
export function useTemplates(
  mailboxIds: readonly string[],
  text: string,
  enabled: boolean
): UseQueryResult<TemplateSummary[]> {
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  return useQuery({
    ...templatesQueryOptions(client, accountId, mailboxIds, text),
    placeholderData: keepPreviousData,
    enabled
  })
}
