import {
  useQueryClient,
  type QueryCacheNotifyEvent
} from '@tanstack/react-query'
import { JmapMethodError } from '@linagora/jmap-client-ts'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'

import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { useI18n } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import {
  useJmapSession,
  useMailboxView
} from '@common/jmap/JmapSessionProvider'
import { reloadSession } from '@common/jmap/queries'

import { useContactName } from './useContactNames'

/** What James answers on an account the user may no longer reach */
const NO_ACCESS_ERRORS = ['accountNotFound', 'forbidden']

/** The error of a fetch that failed, whether the query retries it or not */
function fetchError(event: QueryCacheNotifyEvent): unknown {
  if (event.type !== 'updated') return null
  const { action } = event
  if (action.type === 'failed' || action.type === 'error') return action.error
  return null
}

function isNoAccessError(error: unknown): boolean {
  return (
    error instanceof JmapMethodError && NO_ACCESS_ERRORS.includes(error.type)
  )
}

/**
 * A delegated mailbox taken back from the user while shown: a request
 * refused on its account reads the session again (the regular catching up
 * does too), whose new list of accounts gives the user's own mailbox back
 * (`JmapSessionProvider`); then they land on their Inbox, told why.
 *
 * The session is read again on the first refused attempt, while the query
 * still retries and shows its skeleton: waiting for the query to give up
 * would show (and announce) its error state on the way (#1299).
 */
export function DelegatedAccessGuard(): null {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { notify } = useNotify()
  const client = useJmapClient()
  const queryClient = useQueryClient()
  const { accountId, ownAccountId } = useJmapSession()
  const { lostAccess, dismissLostAccess } = useMailboxView()
  const isDelegated = accountId !== ownAccountId
  // The owner as the mailbox switcher named them, not by their address
  const ownerName = useContactName(lostAccess?.name ?? null)

  /** The session being read again: the queries refused together share it */
  const reloading = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (!isDelegated) return undefined
    return queryClient.getQueryCache().subscribe(event => {
      if (!isNoAccessError(fetchError(event)) || reloading.current !== null) {
        return
      }
      reloading.current = reloadSession(client, queryClient)
        .catch((reason: unknown) => {
          console.error('[delegation] Cannot read the session again', reason)
        })
        .finally(() => {
          reloading.current = null
        })
    })
  }, [isDelegated, client, queryClient])

  useEffect(() => {
    if (lostAccess === null) return
    // Once their name is known (the contacts went with the delegated cache)
    if (lostAccess.name !== null && ownerName === null) return
    dismissLostAccess()
    void navigate('/', { replace: true })
    notify({
      message:
        ownerName === null
          ? t('delegation.toasts.lostAccess')
          : t('delegation.toasts.left', { name: ownerName }),
      severity: 'info'
    })
  }, [lostAccess, ownerName, dismissLostAccess, navigate, notify, t])

  return null
}
