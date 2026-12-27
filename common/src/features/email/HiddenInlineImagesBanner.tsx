import type { ReactElement } from 'react'

import { NoticeBanner } from '@/ds/NoticeBanner/NoticeBanner'
import { useI18n } from '@common/i18n/useI18n'

export interface HiddenInlineImagesBannerProps {
  /** How many inline images are not downloaded */
  count: number
  /** Downloads and shows them */
  onShow: () => void
}

/**
 * Tells that some inline images of the email were not downloaded (past
 * `MAX_INLINE_IMAGES`: an email can reference thousands), and offers to
 * show them. A polite live region: screen readers hear it once the email is
 * open.
 */
export function HiddenInlineImagesBanner({
  count,
  onShow
}: HiddenInlineImagesBannerProps): ReactElement {
  const { t } = useI18n()
  return (
    <NoticeBanner
      role="status"
      className="u-mv-1"
      actions={[
        {
          label: t('email.hiddenInlineImages.show'),
          onClick: onShow,
          'data-testid': 'hidden-inline-images-show-button'
        }
      ]}
      data-testid="hidden-inline-images-banner"
    >
      {t('email.hiddenInlineImages.hidden', { smart_count: count })}
    </NoticeBanner>
  )
}
