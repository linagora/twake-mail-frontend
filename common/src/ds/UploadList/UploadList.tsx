// Upstream to twake-ui: yes. A list of files being sent (attachments of a
// message, files of a chat or a Drive upload): type icon or thumbnail, name,
// size, progress, retry, remove, and a "show more / less" fold. twake-mui
// has neither the list nor the item.
import {
  Icon,
  CheckCircle,
  Cross,
  Refresh,
  Warning
} from '@linagora/twake-icons'
import {
  Box,
  ButtonBase,
  IconButton,
  LinearProgress,
  Tooltip,
  Typography
} from '@linagora/twake-mui'
import { useState, type ReactElement, type ReactNode } from 'react'

import {
  ATTACHMENT_CARD_WIDTH,
  AttachmentTextButton,
  useElementWidth,
  visibleAttachmentCount
} from '@/ds/AttachmentCard/AttachmentCard'

export type UploadStatus = 'uploading' | 'done' | 'failed'

export interface UploadListItem {
  id: string
  name: string
  /** Formatted size, e.g. "12 KB" */
  size: string
  status: UploadStatus
  /** 0 to 100, while uploading */
  progress: number
  /** The file type icon (20 px), when there is no thumbnail */
  icon: ReactNode
  /** A small picture of the file (an image), replacing the icon */
  thumbnailUrl?: string
  /**
   * What a click on an uploaded file does, e.g. "Preview" or "Download":
   * the file can be opened when the list has `onOpen` and the item a label
   */
  openLabel?: string
}

export interface UploadListLabels {
  /** Name of the list, e.g. "Attachments (2)" */
  list: string
  /** Name of the button removing a file (or cancelling its upload) */
  remove: (name: string) => string
  /** Name of the button uploading a failed file again */
  retry: (name: string) => string
  /** Name of the progress bar of a file */
  progress: (name: string) => string
  /** Said of a file whose upload failed */
  failed: string
  /** Said of a file that was uploaded (an icon shows it) */
  done: string
  /** E.g. "Hide 5" */
  showLess: (hidden: number) => string
  /** E.g. "Show +5 more" */
  showMore: (hidden: number) => string
}

export interface UploadTestIds {
  list?: string
  item?: string
  open?: string
  remove?: string
  retry?: string
  toggle?: string
}

export interface UploadListProps {
  items: readonly UploadListItem[]
  labels: UploadListLabels
  onRemove: (id: string) => void
  onRetry: (id: string) => void
  /** Opens (previews or downloads) an uploaded file */
  onOpen?: (id: string) => void
  /**
   * Offers to fold the list, as the attachments of a received email, to the
   * files that fit on one row and "Show +N more", once every file is
   * uploaded. It starts folded when it opens with files (a draft opened
   * again), and unfolds when files are added, with "Hide N"
   */
  isFoldable?: boolean
  /** Announced politely (e.g. "report.pdf uploaded") */
  status?: string
  testIds?: UploadTestIds
}

export const UPLOAD_CHIP_WIDTH = 280
const LIST_PADDING = 12
const TAIL_LENGTH = 6

/**
 * A 20 px button in a chip. The theme gives buttons 44 px on touch screens:
 * the negative margin keeps the chip at its height while the target stays 44
 */
const SMALL_BUTTON_SX = {
  width: 20,
  height: 20,
  minWidth: 20,
  p: 0,
  flexShrink: 0,
  '@media (pointer: coarse), (max-width: 599.95px)': {
    width: 44,
    height: 44,
    minWidth: 44,
    m: '-12px'
  }
} as const

const NAME_SX = {
  display: 'flex',
  minWidth: 0,
  flex: 1,
  fontSize: 14,
  fontWeight: 500,
  lineHeight: '20px',
  letterSpacing: '0.1px',
  color: 'text.primary'
} as const

/** The open button lays out its icon, name and size as the chip does */
const OPEN_SX = {
  gap: '8px',
  minWidth: 0,
  justifyContent: 'flex-start',
  textAlign: 'start',
  borderRadius: '4px'
} as const

const SIZE_SX = { flexShrink: 0, color: 'text.secondary' } as const

/**
 * The filled look of the attachments of a received email
 * (`ds/AttachmentCard`): a 32 px chip on `background.default`, a 16 px icon,
 * the name in caption, the size in light grey, then 20 px actions
 */
const FILLED_NAME_SX = {
  ...NAME_SX,
  typography: 'caption',
  fontSize: undefined,
  fontWeight: 500,
  letterSpacing: '0.5px',
  lineHeight: '15.8px'
} as const

const FILLED_SIZE_SX = {
  flexShrink: 0,
  typography: 'caption',
  fontWeight: 400,
  letterSpacing: 0,
  lineHeight: '15.8px',
  whiteSpace: 'nowrap'
} as const

/** A 20 px action, 16 px boxes as in the chips of a received email */
const FILLED_BUTTON_SX = {
  ...SMALL_BUTTON_SX,
  color: 'text.primary'
} as const

/** The name cut in the middle ("Super Thur…pptx"): its end is kept */
function MiddleEllipsis({
  name,
  isFilled
}: {
  name: string
  isFilled: boolean
}): ReactElement {
  const tail = name.length > TAIL_LENGTH * 2 ? name.slice(-TAIL_LENGTH) : ''
  const head = tail === '' ? name : name.slice(0, -TAIL_LENGTH)
  return (
    // The whole name in the tooltip of the app (not the browser's)
    <Tooltip title={name}>
      <Typography component="span" sx={isFilled ? FILLED_NAME_SX : NAME_SX}>
        <Box
          component="span"
          sx={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {head}
        </Box>
        {tail === '' ? null : (
          <Box component="span" sx={{ flexShrink: 0, whiteSpace: 'pre' }}>
            {tail}
          </Box>
        )}
      </Typography>
    </Tooltip>
  )
}

export interface UploadChipProps {
  item: UploadListItem
  labels: Pick<
    UploadListLabels,
    'remove' | 'retry' | 'progress' | 'failed' | 'done'
  >
  onRemove: (id: string) => void
  /** Without it, a failed file says so and offers no retry */
  onRetry?: (id: string) => void
  onOpen?: (id: string) => void
  /**
   * The filled look of the attachments of a received email (the composer);
   * outlined by default (the upload popups)
   */
  isFilled?: boolean
  testIds?: UploadTestIds
}

/**
 * One file: icon, name, size, progress bar, retry and remove buttons. Once
 * uploaded, its icon, name and size may be a button opening it
 */
export function UploadChip({
  item,
  labels,
  onRemove,
  onRetry,
  onOpen,
  isFilled = false,
  testIds = {}
}: UploadChipProps): ReactElement {
  const isFailed = item.status === 'failed'
  const isUploading = item.status === 'uploading'
  const iconSize = isFilled ? 16 : 20
  const summary = (
    <>
      {item.thumbnailUrl === undefined ? (
        <Box
          className="u-flex u-flex-shrink-0"
          sx={{
            color: isFailed ? 'error.main' : undefined,
            '& svg': { width: iconSize, height: iconSize }
          }}
          aria-hidden="true"
        >
          {isFailed ? (
            <Icon
              icon={Warning}
              size={iconSize}
              color="var(--twake-palette-error-main)"
            />
          ) : (
            item.icon
          )}
        </Box>
      ) : (
        <Box
          component="img"
          src={item.thumbnailUrl}
          alt=""
          sx={{
            width: iconSize,
            height: iconSize,
            flexShrink: 0,
            borderRadius: '2px',
            objectFit: 'cover'
          }}
        />
      )}
      <MiddleEllipsis name={item.name} isFilled={isFilled} />
      <Typography
        component="span"
        variant="overline"
        sx={
          isFilled
            ? { ...FILLED_SIZE_SX, color: isFailed ? 'error.main' : 'grey.600' }
            : { ...SIZE_SX, color: isFailed ? 'error.main' : 'text.secondary' }
        }
      >
        {isFailed ? labels.failed : item.size}
      </Typography>
    </>
  )
  return (
    <Box
      component="li"
      className="u-flex u-flex-items-center"
      sx={
        isFilled
          ? {
              position: 'relative',
              gap: '4px',
              height: 32,
              pl: '12px',
              pr: '6px',
              boxSizing: 'border-box',
              maxWidth: '100%',
              width: ATTACHMENT_CARD_WIDTH,
              flexShrink: 0,
              bgcolor: 'background.default',
              // A failed file keeps its red frame: not the colour alone, it
              // also says so in words
              border: isFailed ? '1px solid' : 'none',
              borderColor: 'error.main',
              borderRadius: '8px'
            }
          : {
              gap: '12px',
              p: '8px',
              boxSizing: 'border-box',
              maxWidth: '100%',
              width: UPLOAD_CHIP_WIDTH,
              flexShrink: 0,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: isFailed ? 'error.main' : 'divider',
              borderRadius: '8px'
            }
      }
      data-testid={testIds.item}
      data-status={item.status}
    >
      <Box
        className="u-flex u-flex-column u-flex-auto"
        sx={{ gap: '6px', minWidth: 0 }}
      >
        <Box
          className="u-flex u-flex-items-center"
          sx={{ gap: isFilled ? '4px' : '8px' }}
        >
          {onOpen !== undefined &&
          item.openLabel !== undefined &&
          item.status === 'done' ? (
            <ButtonBase
              className="u-flex u-flex-items-center u-flex-auto"
              sx={isFilled ? { ...OPEN_SX, gap: '4px' } : OPEN_SX}
              aria-label={`${item.openLabel} ${item.name} (${item.size})`}
              onClick={() => {
                onOpen(item.id)
              }}
              data-testid={testIds.open}
            >
              {summary}
            </ButtonBase>
          ) : (
            summary
          )}
          {item.status === 'done' ? (
            <>
              <Box
                className="u-flex u-flex-shrink-0 u-flex-items-center u-flex-justify-center"
                sx={
                  isFilled
                    ? { width: 20, height: 20, color: 'success.main' }
                    : { color: 'success.main' }
                }
                aria-hidden="true"
              >
                <Icon
                  icon={CheckCircle}
                  size={isFilled ? 13 : 16}
                  color="currentColor"
                />
              </Box>
              <span className="u-visuallyhidden">{labels.done}</span>
            </>
          ) : null}
        </Box>
        {/* As tmail-flutter: a bar while the file uploads, none once it
            is uploaded or failed */}
        {isUploading ? (
          <LinearProgress
            variant="determinate"
            value={item.progress}
            aria-label={labels.progress(item.name)}
            sx={{
              height: 2,
              borderRadius: '1px',
              // Under the line of the filled chip, which keeps its 32 px
              ...(isFilled
                ? { position: 'absolute', left: 12, right: 8, bottom: 4 }
                : {}),
              '& .MuiLinearProgress-bar': {
                transition: 'transform 200ms linear',
                '@media (prefers-reduced-motion: reduce)': {
                  transition: 'none'
                }
              }
            }}
          />
        ) : null}
      </Box>
      {isFailed && onRetry !== undefined ? (
        <Tooltip title={labels.retry(item.name)}>
          <IconButton
            aria-label={labels.retry(item.name)}
            onClick={() => {
              onRetry(item.id)
            }}
            sx={isFilled ? FILLED_BUTTON_SX : SMALL_BUTTON_SX}
            data-testid={testIds.retry}
          >
            <Icon icon={Refresh} size={isFilled ? 13 : 16} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      ) : null}
      <Tooltip title={labels.remove(item.name)}>
        <IconButton
          aria-label={labels.remove(item.name)}
          onClick={() => {
            onRemove(item.id)
          }}
          sx={isFilled ? FILLED_BUTTON_SX : SMALL_BUTTON_SX}
          data-testid={testIds.remove}
        >
          {isFilled ? (
            <Icon icon={Cross} size={10} aria-hidden="true" />
          ) : (
            <Box
              component="span"
              className="u-flex u-flex-items-center u-flex-justify-center"
              sx={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                bgcolor: 'action.selected'
              }}
            >
              <Icon icon={Cross} size={12} aria-hidden="true" />
            </Box>
          )}
        </IconButton>
      </Tooltip>
    </Box>
  )
}

/**
 * The files of a message, as a named list that wraps: each says its name and
 * size, shows its progress (a named `progressbar` while it uploads), says
 * when it failed (an icon and the words, not a colour only) and offers a
 * retry, and has a button removing it or cancelling its upload. Once all
 * are uploaded and they do not fit on one row, a chip folds the list
 * ("Show +N more", "Hide N") as the attachments of a received email.
 * Changes are announced through a live region.
 */
export function UploadList({
  items,
  labels,
  onRemove,
  onRetry,
  onOpen,
  isFoldable = false,
  status,
  testIds = {}
}: UploadListProps): ReactElement {
  // Folded when it opens with files (a draft opened again, as a received
  // email); unfolded when files are attached, which stay in view
  const [isFolded, setIsFolded] = useState(items.length > 0)
  const [count, setCount] = useState(items.length)
  if (items.length !== count) {
    if (items.length > count) setIsFolded(false)
    setCount(items.length)
  }
  const { ref: rowRef, width: listWidth } = useElementWidth()
  // The row of chips, inside the padding of the list
  const rowWidth = listWidth === null ? null : listWidth - 2 * LIST_PADDING
  const foldedCount = visibleAttachmentCount(items.length, rowWidth, false)
  const hidden = items.length - foldedCount
  const canFold =
    isFoldable && hidden > 0 && items.every(item => item.status === 'done')
  const shown = canFold && isFolded ? items.slice(0, foldedCount) : items
  const toggleLabel = isFolded
    ? labels.showMore(hidden)
    : labels.showLess(hidden)

  return (
    <Box>
      {items.length > 0 ? (
        <Box
          component="ul"
          ref={rowRef}
          aria-label={labels.list}
          className="u-flex u-flex-wrap u-flex-items-center"
          sx={{
            listStyle: 'none',
            m: 0,
            p: `${LIST_PADDING}px`,
            gap: '12px',
            maxHeight: 190,
            overflowY: 'auto'
          }}
          data-testid={testIds.list}
        >
          {shown.map(item => (
            <UploadChip
              key={item.id}
              item={item}
              labels={labels}
              onRemove={onRemove}
              onRetry={onRetry}
              {...(onOpen === undefined ? {} : { onOpen })}
              isFilled
              testIds={testIds}
            />
          ))}
          {canFold ? (
            <Box component="li" sx={{ display: 'flex', maxWidth: '100%' }}>
              {/* A chip as the "Show +N more" of a received email */}
              <AttachmentTextButton
                label={toggleLabel}
                isExpanded={!isFolded}
                onClick={() => {
                  setIsFolded(folded => !folded)
                }}
                {...(testIds.toggle === undefined
                  ? {}
                  : { 'data-testid': testIds.toggle })}
              />
            </Box>
          ) : null}
        </Box>
      ) : null}
      {/* Always mounted: a live region only announces changes */}
      <Box role="status" className="u-visuallyhidden">
        {status}
      </Box>
    </Box>
  )
}
