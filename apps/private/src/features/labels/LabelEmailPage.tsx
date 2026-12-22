import type { ReactElement } from 'react'
import { useParams } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import { labelPath } from '@common/features/labels/labelPaths'
import { RequireTeamMailboxEmail } from '@common/features/teamMailboxEmbed/RequireTeamMailboxEmail'

/**
 * `/label/:labelId/email/:emailId`: an email of a label; back goes to them.
 * In the facade of a team mailbox, only an email of that team mailbox.
 */
export function LabelEmailPage(): ReactElement {
  const { labelId = '', emailId = '' } = useParams()

  return (
    <RequireTeamMailboxEmail emailId={emailId}>
      <EmailView
        key={emailId}
        emailId={emailId}
        backPath={labelPath(labelId)}
      />
    </RequireTeamMailboxEmail>
  )
}
