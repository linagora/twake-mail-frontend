import { Box } from '@linagora/twake-mui'
import type { Label } from '@linagora/jmap-client-ts/linagora'
import type { ReactElement } from 'react'

import { ColorTag } from '@/ds/ColorTag/ColorTag'
import { InlineGroup } from '@/ds/InlineGroup/InlineGroup'
import { useFocusFallback } from '@/ds/useFocusFallback/useFocusFallback'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { useI18n } from '@common/i18n/useI18n'

import { labelDisplayName } from './labelDisplayName'
import { DEFAULT_LABEL_COLOR } from './queries'

/** The labels of an email among `labels`, in their order */
export function labelsOfEmail(
  labels: readonly Label[],
  email: { keywords: Record<string, true> }
): Label[] {
  return labels.filter(label => label.keyword in email.keywords)
}

export interface LabelChipsProps {
  labels: readonly Label[]
  /** Shows that many, then "+N" */
  max?: number
  /** Gives each chip a × taking the label off */
  onRemove?: (label: Label) => void
  /** The labels that cannot be taken off: no × (all can by default) */
  isRemovable?: (label: Label) => boolean
  /** `small`: the tags of a list row (11 / 14) */
  size?: 'small' | 'medium'
  /** Keeps the chips on one line (a list row) instead of wrapping them */
  nowrap?: boolean
  className?: string
}

/** The labels of an email, as coloured tags */
export function LabelChips({
  labels,
  max,
  onRemove,
  isRemovable = () => true,
  size = 'medium',
  nowrap = false,
  className
}: LabelChipsProps): ReactElement | null {
  const { t } = useI18n()
  // A chip taken off with its × leaves the focus on the next control
  const focusFallbackRef = useFocusFallback<HTMLSpanElement>()
  const isPhone = useScreenSize() === 'mobile'
  if (labels.length === 0) return null
  const shown = max === undefined ? labels : labels.slice(0, max)
  const hidden = labels.length - shown.length
  // The names of the labels the "+N" stands for
  const hiddenNames = labels
    .slice(shown.length)
    .map(label => labelDisplayName(label, t))
    .join(', ')

  return (
    // tmail-flutter's `LabelTagListWidget`: 12 px between the tags
    <InlineGroup
      component="span"
      role="list"
      aria-label={t('labels.listLabel')}
      gap={1.5}
      isWrapping={!nowrap}
      // On a phone, wrapped tags keep 4 px between their lines
      rowGap={isPhone ? 0.5 : 0}
      className={className}
      data-testid="label-chips"
    >
      {shown.map(label => (
        // No wider than the list: a long name is cut, its × stays in view.
        // A flex box: no line box, so the tag lines up with the other tags
        // of the line instead of sitting on a text baseline
        <Box
          component="span"
          role="listitem"
          key={label.id}
          ref={focusFallbackRef}
          className="u-flex u-maw-100"
        >
          <ColorTag
            label={labelDisplayName(label, t)}
            color={label.color ?? DEFAULT_LABEL_COLOR}
            size={size}
            maxLength={max === undefined ? undefined : 16}
            hasTooltip
            removeLabel={t('labels.removeFromEmail', {
              name: labelDisplayName(label, t)
            })}
            onRemove={
              onRemove && isRemovable(label)
                ? () => {
                    onRemove(label)
                  }
                : undefined
            }
            data-testid="label-chip"
          />
        </Box>
      ))}
      {hidden > 0 ? (
        <Box component="span" role="listitem" className="u-flex">
          <span aria-hidden className="u-flex">
            <ColorTag
              label={`+${hidden}`}
              color="var(--twake-palette-background-default)"
              textColor="var(--twake-palette-text-primary)"
              size={size}
              tooltip={hiddenNames}
              data-testid="label-chip-more"
            />
          </span>
          <span className="u-visuallyhidden">
            {t('labels.moreNames', { smart_count: hidden, names: hiddenNames })}
          </span>
        </Box>
      ) : null}
    </InlineGroup>
  )
}
