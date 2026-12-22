import type { ReactElement } from 'react'
import { useParams } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import { ACTION_REQUIRED_PATH } from '@common/features/mailbox/ActionRequiredTreeItem'
import { RequireTeamMailboxEmail } from '@common/features/teamMailboxEmbed/RequireTeamMailboxEmail'

/**
 * `/action-required/email/:emailId`: an email needing an action; back goes
 * to the list. In the facade of a team mailbox, only an email of that team
 * mailbox.
 */
export function ActionRequiredEmailPage(): ReactElement {
  const { emailId = '' } = useParams()

  return (
    <RequireTeamMailboxEmail emailId={emailId}>
      <EmailView
        key={emailId}
        emailId={emailId}
        backPath={ACTION_REQUIRED_PATH}
      />
    </RequireTeamMailboxEmail>
  )
}
