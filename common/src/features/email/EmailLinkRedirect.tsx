import type { ReactElement } from 'react'
import { Navigate, useParams } from 'react-router'

import { DefaultMailboxRedirect } from '@common/features/mailbox/DefaultMailboxRedirect'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'
import { EmailListPageSkeleton } from '@common/features/thread/EmailListSkeleton'

import { useEmail } from './useEmail'

/** The link of an email that does not depend on its folder (`/email/:emailId`) */
export function emailLink(emailId: string): string {
  return `${window.location.origin}/email/${encodeURIComponent(emailId)}`
}

/**
 * `/email/:emailId`, the link given to other apps (a task of Twake
 * Project), which names the email and not its folder, so that it still
 * works once the email is moved: goes to the email in the first folder that
 * holds it. An email that does not exist (any more) leads to the Inbox.
 */
export function EmailLinkRedirect(): ReactElement {
  const { emailId = '' } = useParams()
  const mailboxes = useMailboxes()
  const email = useEmail(emailId)

  if (mailboxes.isPending || email.isPending) return <EmailListPageSkeleton />

  const detail = email.data
  const folder =
    mailboxes.data === undefined || !detail
      ? undefined
      : mailboxes.data.find(mailbox => detail.mailboxIds[mailbox.id] === true)
  if (folder === undefined) return <DefaultMailboxRedirect />

  return (
    <Navigate
      to={`/mailbox/${encodeURIComponent(folder.id)}/email/${encodeURIComponent(emailId)}`}
      replace
    />
  )
}
