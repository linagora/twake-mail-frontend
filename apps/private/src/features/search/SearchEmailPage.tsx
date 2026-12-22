import type { ReactElement } from 'react'
import { useLocation, useParams } from 'react-router'

import { EmailView } from '@common/features/email/EmailView'
import { RequireTeamMailboxEmail } from '@common/features/teamMailboxEmbed/RequireTeamMailboxEmail'

/**
 * `/search/email/:emailId?…`: a search result; back goes to the results.
 * In the facade of a team mailbox, only an email of that team mailbox.
 */
export function SearchEmailPage(): ReactElement {
  const { emailId = '' } = useParams()
  const { search } = useLocation()

  return (
    <RequireTeamMailboxEmail emailId={emailId}>
      <EmailView
        key={emailId}
        emailId={emailId}
        backPath={`/search${search}`}
      />
    </RequireTeamMailboxEmail>
  )
}
