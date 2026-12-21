import { useEffect, useRef, type ReactElement } from 'react'
import { Navigate } from 'react-router'

import { useComposer } from '@common/features/composer/ComposerProvider'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { EmailListPageSkeleton } from '@common/features/thread/EmailListSkeleton'

import { useTeamMailboxRoot } from './TeamMailboxEmbedContext'

/**
 * `/compose`, the "Create" action of TwakeSpace: opens a new message from
 * the address of the team mailbox, then shows its Inbox. Nothing opens
 * before the team mailbox is found, so that the message never starts from
 * the personal address; a team mailbox the user cannot see leads to the
 * Inbox fallback alone.
 */
export function ComposeRedirect(): ReactElement {
  const mailboxes = useMailboxes()
  const teamRoot = useTeamMailboxRoot()
  const { openComposer } = useComposer()
  const openedRef = useRef(false)

  useEffect(() => {
    // Once, the effect running twice in development
    if (teamRoot === null || openedRef.current) return
    openedRef.current = true
    openComposer()
  }, [teamRoot, openComposer])

  if (mailboxes.isPending) return <EmailListPageSkeleton />
  return <Navigate to="/" replace />
}
