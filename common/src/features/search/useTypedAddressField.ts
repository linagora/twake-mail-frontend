import { useLocation, useMatch } from 'react-router'

import { findMailboxIdByRole } from '@common/features/mailbox/mailboxTree'
import { useMailboxes } from '@common/features/mailbox/useMailboxes'

import type { SearchScope } from './searchFilter'

export type TypedAddressField = 'from' | 'to'

/**
 * The navigation state of a search, carrying the field of its typed
 * addresses to the searches made from its results
 */
export interface SearchNavigationState {
  typedAddressField: TypedAddressField
}

function isSearchNavigationState(
  state: unknown
): state is SearchNavigationState {
  return (
    typeof state === 'object' &&
    state !== null &&
    'typedAddressField' in state &&
    (state.typedAddressField === 'from' || state.typedAddressField === 'to')
  )
}

/**
 * The filter an email address typed in the search bar goes to: To in Sent,
 * where every email is from the user, whether Sent is the folder searched,
 * the open folder, or the one the search on screen started from; From
 * elsewhere
 */
export function useTypedAddressField(scope: SearchScope): TypedAddressField {
  const match = useMatch('/mailbox/:mailboxId/*')
  const state: unknown = useLocation().state
  const { data: mailboxes = [] } = useMailboxes()
  const sentId = findMailboxIdByRole(mailboxes, 'sent')
  if (sentId === null) return 'from'
  if (scope.kind === 'mailbox')
    return scope.mailboxId === sentId ? 'to' : 'from'
  if (match !== null) return match.params.mailboxId === sentId ? 'to' : 'from'
  return isSearchNavigationState(state) ? state.typedAddressField : 'from'
}
