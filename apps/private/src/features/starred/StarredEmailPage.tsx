import type { ReactElement } from 'react'
import { useParams } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import { STARRED_PATH } from '@common/features/mailbox/StarredTreeItem'
import { RequireTeamMailboxEmail } from '@common/features/teamMailboxEmbed/RequireTeamMailboxEmail'

/**
 * `/starred/email/:emailId`: a starred email; back goes to the starred list.
 * In the facade of a team mailbox, only an email of that team mailbox.
 */
export function StarredEmailPage(): ReactElement {
  const { emailId = '' } = useParams()

  return (
    <RequireTeamMailboxEmail emailId={emailId}>
      <EmailView key={emailId} emailId={emailId} backPath={STARRED_PATH} />
    </RequireTeamMailboxEmail>
  )
}
