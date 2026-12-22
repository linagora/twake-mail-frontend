import {
  EmailOpen,
  FolderMoveto,
  Openwith,
  StarOutline,
  Trash,
  type IconProps
} from '@linagora/twake-icons'

import { emailActionItem } from '@common/features/emailActions/emailActionItems'
import type { TranslationKey } from '@common/i18n/useI18n'

import type { ListQuickActionId } from './listQuickActions'

export interface ListQuickActionItem {
  icon: IconProps['icon']
  label: TranslationKey
}

/**
 * How a quick action is drawn and named, in the settings and on the row:
 * the icon and the name of its button. A toggle (read, star) and an action
 * that depends on the folder (delete, spam) say both ways here; their
 * button says what it does for that email.
 */
export const LIST_QUICK_ACTION_ITEMS: Readonly<
  Record<ListQuickActionId, ListQuickActionItem>
> = {
  'open-in-new-tab': { icon: Openwith, label: 'thread.row.openInNewTab' },
  'toggle-seen': {
    icon: EmailOpen,
    label: 'settings.preferences.quickActions.toggleSeen'
  },
  'toggle-star': {
    icon: StarOutline,
    label: 'settings.preferences.quickActions.toggleStar'
  },
  archive: emailActionItem('archive'),
  move: { icon: FolderMoveto, label: 'emailActions.menu.moveMessage' },
  remove: { icon: Trash, label: 'settings.preferences.quickActions.remove' },
  spam: {
    icon: emailActionItem('mark-as-spam').icon,
    label: 'settings.preferences.quickActions.spam'
  },
  'label-as': emailActionItem('label-as')
}
