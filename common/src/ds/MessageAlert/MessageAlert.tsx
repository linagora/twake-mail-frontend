// Upstream to twake-ui: partly. twake-mui re-exports `Alert` and
// `AlertTitle` (levels, icon, title, `onClose`); this wrapper only adds what
// they lack for a message the page carries: the level said in text (not by
// colour and icon alone), a static `group` instead of the live-region
// `role="alert"` of MUI, and an action beside a labelled dismiss button
// (MUI's `action` replaces its own close button). See
// docs/twake-mui-gaps.md "Message alerts".
import { Icon, Cross } from '@linagora/twake-icons'
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  IconButton,
  Tooltip
} from '@linagora/twake-mui'
import { useId, type ReactElement, type Ref } from 'react'

import { VISUALLY_HIDDEN } from './visuallyHidden'

export type MessageAlertLevel = 'info' | 'warn' | 'error'

const SEVERITIES: Record<MessageAlertLevel, 'info' | 'warning' | 'error'> = {
  info: 'info',
  warn: 'warning',
  error: 'error'
}

export interface MessageAlertAction {
  label: string
  onClick: () => void
  disabled?: boolean
  'data-testid'?: string
}

export interface MessageAlertDismiss {
  /** Name and tooltip of the button, e.g. "Dismiss" */
  label: string
  onClick: () => void
  disabled?: boolean
  'data-testid'?: string
}

export interface MessageAlertProps {
  level: MessageAlertLevel
  /** The level in words ("Warning", "Danger"), read before the title */
  levelLabel: string
  title: string
  description: string
  action?: MessageAlertAction
  dismiss?: MessageAlertDismiss
  dismissRef?: Ref<HTMLButtonElement>
  className?: string
  'data-testid'?: string
}

/**
 * A banner about a message, in three levels (info blue, warn yellow, error
 * red) with an icon, a title, a description, an optional ghost button and an
 * optional dismiss button. The content is part of the page, not an event:
 * it is a labelled `group`, not a live region. The level is in the text
 * (`levelLabel`, visually hidden), never only in the colour.
 */
export function MessageAlert({
  level,
  levelLabel,
  title,
  description,
  action,
  dismiss,
  dismissRef,
  className,
  'data-testid': testId
}: MessageAlertProps): ReactElement {
  const titleId = useId()
  return (
    <Alert
      role="group"
      aria-labelledby={titleId}
      severity={SEVERITIES[level]}
      className={className}
      data-testid={testId}
      action={
        action || dismiss ? (
          <Box className="u-flex u-flex-items-center">
            {action ? (
              <Button
                size="small"
                variant="ghost"
                color={SEVERITIES[level]}
                disabled={action.disabled}
                onClick={action.onClick}
                data-testid={action['data-testid']}
              >
                {action.label}
              </Button>
            ) : null}
            {dismiss ? (
              <Tooltip title={dismiss.label}>
                {/* A disabled button gets no pointer events: the tooltip
                    listens on its wrapper */}
                <span>
                  <IconButton
                    size="small"
                    color="inherit"
                    aria-label={dismiss.label}
                    disabled={dismiss.disabled}
                    onClick={dismiss.onClick}
                    ref={dismissRef}
                    data-testid={dismiss['data-testid']}
                  >
                    <Icon icon={Cross} size={16} />
                  </IconButton>
                </span>
              </Tooltip>
            ) : null}
          </Box>
        ) : undefined
      }
    >
      <AlertTitle id={titleId}>
        <Box component="span" sx={VISUALLY_HIDDEN}>{`${levelLabel}:`}</Box>{' '}
        {title}
      </AlertTitle>
      <Box sx={{ overflowWrap: 'anywhere' }}>{description}</Box>
    </Alert>
  )
}
