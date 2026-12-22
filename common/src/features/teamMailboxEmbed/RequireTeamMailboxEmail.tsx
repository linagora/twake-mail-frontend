import type { ReactElement, ReactNode } from 'react'

import { ReadingShapes } from '@common/features/email/ReadingLoadingView'
import { useEmail } from '@common/features/email/useEmail'
import { AfterDelay } from '@common/features/loading/AfterDelay'
import { DefaultMailboxRedirect } from '@common/features/mailbox/DefaultMailboxRedirect'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'

import { useTeamMailboxScope } from './TeamMailboxEmbedContext'
import { findTeamMailboxRoot, hasTeamFolder } from './teamMailbox'

export interface RequireTeamMailboxEmailProps {
  emailId: string
  children: ReactNode
}

/**
 * Renders an email, or, in the facade of a team mailbox (and when the
 * mailbox switcher is on one), goes to its Inbox when the email is in none
 * of its folders: a personal email is never shown there, whatever the id in
 * the URL, not even while the folders load (the shapes of an email then).
 * In the webmail, the children render at once (and show the loading or
 * missing email), as they do for an email that cannot be read.
 */
export function RequireTeamMailboxEmail({
  emailId,
  children
}: RequireTeamMailboxEmailProps): ReactElement {
  const scopeId = useTeamMailboxScope()
  const mailboxes = useMailboxes()
  const email = useEmail(emailId)

  if (scopeId === null || email.isError || email.data === null) {
    return <>{children}</>
  }
  // Its error screen, with a retry
  if (mailboxes.isError) return <DefaultMailboxRedirect />
  if (mailboxes.data === undefined || email.data === undefined) {
    return (
      <AfterDelay>
        <ReadingShapes />
      </AfterDelay>
    )
  }
  const root = findTeamMailboxRoot(mailboxes.data, scopeId)
  if (
    root === null ||
    !hasTeamFolder(email.data.mailboxIds, mailboxes.data, root)
  ) {
    return <DefaultMailboxRedirect />
  }
  return <>{children}</>
}
