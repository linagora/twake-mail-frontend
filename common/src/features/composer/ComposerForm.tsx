import {
  Icon,
  Answer,
  Archive,
  Attachment,
  Check,
  Cross,
  Dots,
  EmailNotification,
  InfoOutlined,
  Link,
  Lock,
  Note,
  Paperplane,
  Printer,
  Template,
  Trash,
  Warning,
  Assistant,
  FileOutline,
  EyeClosed,
  FromUser
} from '@linagora/twake-icons'
import {
  Box,
  Chip,
  IconButton,
  InputBase,
  ListItemIcon,
  Menu,
  MenuItem,
  Select,
  Tooltip,
  Typography
} from '@linagora/twake-mui'
import { useQuery } from '@tanstack/react-query'
import type { Editor } from '@tiptap/core'
import { JmapSetError, type EmailAddress } from '@linagora/jmap-client-ts'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode
} from 'react'

import {
  ActionIcon,
  ActionIconButton
} from '@/ds/ActionIconButton/ActionIconButton'
import { FieldLine } from '@/ds/FieldLine/FieldLine'
import { StyleCodeView } from '@/ds/FlutterIcons/FlutterIcons'
import { HtmlSourceField } from '@/ds/HtmlSourceField/HtmlSourceField'
import { MenuItemLabel } from '@/ds/MenuItemLabel/MenuItemLabel'
import {
  FileDropZone,
  ignoreFileDropsOutsideZones
} from '@/ds/FileDropZone/FileDropZone'
import { ThinProgressBar } from '@/ds/ThinProgressBar/ThinProgressBar'
import { IMAGE_TYPES, RichTextEditor } from '@/ds/RichTextEditor/RichTextEditor'
import { EditorIcon, EmojiMenuIcon } from '@/ds/RichTextEditor/editorIcons'
import type { InlineImageAttributes } from '@/ds/RichTextEditor/inlineImage'
import { PillButton } from '@/ds/PillButton/PillButton'
import { SendingDialog } from '@/ds/SendingDialog/SendingDialog'
import { SendMobileIcon } from '@/ds/ComposerIcons/ComposerIcons'
import { TopActionBar } from '@/ds/TopActionBar/TopActionBar'
import { useScreenSize } from '@/ds/useScreenSize/useScreenSize'
import { useAppConfig } from '@common/config/AppConfigProvider'
import {
  useAlert,
  useChoose,
  useConfirm
} from '@common/features/confirm/ConfirmProvider'
import {
  DRIVE_CARD_BLOCK,
  driveCardsBlock,
  hasDriveCards
} from '@common/features/drive/driveCard'
import type { DriveFile } from '@common/features/drive/driveIntent'
import { useDriveSdk } from '@common/features/drive/useDrivePicker'
import {
  useDriveUpload,
  type DriveUploadEnd
} from '@common/features/drive/useDriveUpload'
import { useDriveAttachmentPreference } from '@common/features/settings/driveAttachmentPreference'
import {
  delegatedAccountsQueryOptions,
  isSendingAs
} from '@common/features/delegation/queries'
import { ownIdentityName, useSendOnBehalfChoice } from './sendOnBehalf'
import type { TemplateSummary } from '@common/features/templates/queries'
import {
  ATTACHMENT_DRAG_TYPE,
  readAttachmentDrag
} from '@common/features/email/attachmentDrag'
import { scribeEndpoint } from '@common/features/scribe/scribe'
import { useScribePreference } from '@common/features/scribe/scribePreference'
import { editorText, suggestionHtml } from '@common/features/scribe/scribeText'
import { formatAddress } from '@common/features/email/addresses'
import { RemoteContentBanner } from '@common/features/email/RemoteContentBanner'
import { useRemoteContentPolicy } from '@common/features/email/remoteContentPolicy'
import {
  identityDisplayName,
  identitySender
} from '@common/features/identities/identityName'
import {
  IDENTITY_SORT_ORDER_CAPABILITY,
  identitiesQueryOptions,
  type IdentitySummary
} from '@common/features/identities/queries'
import { useIdentities } from '@common/features/identities/useIdentities'
import { useRestrictedDistributionStatus } from '@common/features/labels/restrictedDistribution'
import { useTeamMailboxRoot } from '@common/features/teamMailboxEmbed/TeamMailboxEmbedContext'
import {
  isTeamMailboxAddress,
  teamMailboxAddress
} from '@common/features/mailbox/mailboxTree'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import {
  useAllMailboxes,
  useMailboxes
} from '@common/features/mailbox/useMailboxes'
import { useMarkUnsubscribed } from '@common/features/email/useMarkUnsubscribed'
import { useNotify } from '@common/features/notifications/NotificationsProvider'
import { openPaywall } from '@common/features/paywall/openPaywall'
import { UpgradeStorageLink } from '@common/features/paywall/UpgradeStorageLink'
import { usePremiumCta } from '@common/features/paywall/usePremiumCta'
import {
  isAlwaysRequestingReadReceipts,
  isSendingAnonymouslyAsTeam,
  useServerSettings
} from '@common/features/settings/serverSettings'
import { useI18n, type TranslationKey } from '@common/i18n/useI18n'
import { useJmapClient } from '@common/jmap/JmapClientProvider'
import { useJmapSession } from '@common/jmap/JmapSessionProvider'
import { isSendAsSupported } from '@common/jmap/methodCapabilities'

import {
  buildEmail,
  identityReplyTo,
  destroyPreviousVersions,
  findStrayVersions,
  saveDraft,
  isInTeamMailbox,
  isRequestTooLarge,
  mailUserAgent,
  saveTemplate,
  sendEmail,
  type AttachedFile,
  type ComposedMessage,
  composerMailboxIds,
  type MailboxIds,
  type SendFailure
} from './composeEmail'
import {
  fingerprint,
  loadDraftContent,
  mailtoContent,
  newMessageContent,
  restoreSnapshotContent,
  identityBcc,
  NO_SEND_OPTIONS,
  type ComposerAttachment,
  type ComposerContent,
  type ComposerSnapshot,
  type SendOptions
} from './composerContent'
import { findAttachmentKeywords, writtenText } from './attachmentReminder'
import { TemplatePicker } from './TemplatePicker'
import { chooseTemplatesTarget, templatesTargetKey } from './templatesFolder'
import { EDITOR_TEST_IDS } from './editorTestIds'
import { showBlockedImages } from './editorImages'
import { blockDisplay } from './draftHtml'
import { InlineImageStore, resizeImage } from './InlineImageStore'
import { isLargeMessage } from './largeMessage'
import type { MailtoFields } from './mailto'
import {
  RecipientsEditor,
  type RecipientKind,
  type RecipientLists
} from './RecipientsEditor'
import {
  isValidEmail,
  mergeRecipients,
  parseRecipients,
  type Recipient
} from './recipients'
import { loadReplyContent } from './replyContent'
import { makeIsSelf, type ReplyAction } from './replyRecipients'
import { ComposerAttachmentsList } from './ComposerAttachmentsList'
import { removeSignatures, replaceSignature, signatureHtml } from './signature'
import { DRAFT_IDLE_MS } from './draftPolicy'
import { SEND_SLOW_MS } from './sendPolicy'
import { getEditorHtml, getEditorStorageHtml } from './editorHtml'
import { ComposerEmojiPicker } from './ComposerEmojiPicker'
import { DriveAttachButton } from './DriveAttachButton'
import { DriveUploadDialog } from './DriveUploadDialog'
import { ScribeMenu, type ScribeInput } from './ScribeMenu'
import {
  useComposerAttachments,
  useUploadLimits
} from './useComposerAttachments'
import { useEditorLabels } from './useEditorLabels'
import { useHtmlSource } from './useHtmlSource'
import { useMessageEditor } from './useMessageEditor'
import { usePrintDraft } from './usePrintDraft'

/**
 * What a composer opens: a new message, a draft of the server, or the
 * answer to an email
 */
export interface ComposerInit {
  draftId?: string
  reply?: { emailId: string; action: ReplyAction }
  /** A template of the Templates folder, opened as a new message */
  templateId?: string
  /**
   * The composer edits a template rather than a message: the one of
   * `templateId`, or a new one. It saves to the Templates folder with
   * "Save" (no Send) and keeps no draft
   */
  asTemplate?: boolean
  /** A `mailto:` link opened by the app (`/mailto` route) */
  mailto?: MailtoFields
  /** An email of the server edited as a new message ("Edit as new email") */
  editAsNewEmailId?: string
  /**
   * The email this message unsubscribes from (a `mailto:` unsubscribe
   * link): it gets the `$unsubscribe` keyword once the message is sent
   */
  unsubscribeEmailId?: string
}

/**
 * How a message left its composer: sent, its draft deleted, or saved as the
 * template it edits
 */
export type ComposerOutcome = 'sent' | 'discarded' | 'saved'

/** What the window asks its form */
export interface ComposerFormHandle {
  /**
   * Before the window closes: saves what is pending, asks to save a
   * modified message. Resolves false when the window must stay open (the
   * user cancelled, the save failed).
   */
  requestClose: () => Promise<boolean>
  /** What the browser keeps, null before the editor exists */
  snapshot: () => ComposerSnapshot | null
  /**
   * Writes the draft if the message has changes the server does not have
   * (before signing out); never rejects
   */
  saveIfUnsaved: () => Promise<void>
  /**
   * Nothing to keep: the message is as it opened and no draft exists for it
   * (a new message not typed in, a reply not touched)
   */
  isPristine: () => boolean
  /** Puts the focus back in the message (opened again) */
  focus: () => void
}

export interface ComposerFormProps {
  composerId: string
  init: ComposerInit
  /** What the browser kept of this composer (back after a reload) */
  restored?: ComposerSnapshot | null
  /** Takes the focus once loaded */
  autoFocus: boolean
  /** The message changed: the window keeps it in the browser */
  onChange?: () => void
  onTitleChange: (title: string) => void
  /** Who the message is for, as names: what tells it apart without subject */
  onRecipientsChange?: (names: string) => void
  /** Gives the window what it asks the form */
  onReady: (handle: ComposerFormHandle) => void
  /** The draft the composer edits changed (opened, saved, sent, deleted) */
  onDraftChange: (draftId: string | null) => void
  /** Sent, or its draft deleted: the window goes */
  onDone: (outcome: ComposerOutcome) => void
  /**
   * On a phone the form has the top bar of the window (no title bar): the
   * close button asks the window to close
   */
  onRequestClose?: () => void
  /** On a phone, more controls of the top bar, after the close button */
  topBarActions?: ReactNode
  /**
   * Closed with a draft made here, a toast offers to delete it; false when
   * the draft goes to another app (the intents page)
   */
  isDiscardOfferedOnClose?: boolean
}

const EMPTY_INPUTS: Record<RecipientKind, string> = {
  to: '',
  cc: '',
  bcc: '',
  replyTo: ''
}

type SaveState = 'idle' | 'saving' | 'saved' | 'failed'

const SAVE_STATE_KEYS: Record<SaveState, TranslationKey | null> = {
  idle: null,
  saving: 'composer.draft.saving',
  saved: 'composer.draft.autosaved',
  failed: 'composer.draft.notSaved'
}

const SEND_FAILURE_KEYS: Record<SendFailure, TranslationKey> = {
  tooLarge: 'composer.sendErrors.tooLarge',
  overQuota: 'composer.sendErrors.overQuota',
  forbiddenFrom: 'composer.sendErrors.forbiddenFrom',
  forbiddenToSend: 'composer.sendErrors.forbiddenToSend',
  invalidRecipients: 'composer.sendErrors.invalidRecipients',
  invalidArguments: 'composer.sendErrors.generic',
  other: 'composer.sendErrors.generic'
}

function withTypedRecipients(
  lists: RecipientLists,
  typed: Record<RecipientKind, string>
): RecipientLists {
  const merged = { ...lists }
  for (const kind of Object.keys(typed) as RecipientKind[]) {
    merged[kind] = mergeRecipients(merged[kind], parseRecipients(typed[kind]))
  }
  return merged
}

function toAddresses(
  recipients: readonly Recipient[]
): { name: string | null; email: string }[] {
  return recipients.map(({ name, email }) => ({ name, email }))
}

function uploadedFiles(
  attachments: readonly ComposerAttachment[]
): AttachedFile[] {
  return attachments
    .filter(file => file.status === 'done')
    .map(({ blobId, type, name, size, charset }) => ({
      blobId,
      type,
      name,
      size,
      charset: charset ?? null
    }))
}

/**
 * Images dropped on the body go inline, where they are dropped; other
 * files, or images dropped elsewhere, are attached
 */
function isImageDropOnBody(event: DragEvent<HTMLElement>): boolean {
  // Not `instanceof`: the composer may be rendered in another document
  const target = event.target as Element
  if (target.nodeType !== Node.ELEMENT_NODE) return false
  if (target.closest('[contenteditable="true"]') === null) return false
  const items = Array.from(event.dataTransfer.items)
  return (
    items.length > 0 &&
    items.every(item => item.kind === 'file' && IMAGE_TYPES.includes(item.type))
  )
}

/** The translation key of a failed draft save */
function saveErrorKey(error: unknown): TranslationKey {
  if (isRequestTooLarge(error)) return 'composer.draft.tooLarge'
  if (error instanceof JmapSetError) {
    const types = Object.values(error.notCreated).map(setError => setError.type)
    if (types.includes('tooLarge')) return 'composer.draft.tooLarge'
    if (types.includes('overQuota')) return 'composer.draft.overQuota'
  }
  return 'composer.draft.saveFailed'
}

/**
 * The translation key of a sending that threw. As tmail-flutter, the
 * connectivity is read when it fails: offline, it says so.
 */
function sendErrorKey(error: unknown): TranslationKey {
  if (!navigator.onLine) return 'composer.sendErrors.offline'
  if (isRequestTooLarge(error)) return 'composer.sendErrors.tooLarge'
  return 'composer.sendErrors.generic'
}

interface LoadedFormProps extends ComposerFormProps {
  content: ComposerContent
  identities: IdentitySummary[]
  /** The Drafts and Sent of the user: the ones of a team mailbox follow the identity */
  ownMailboxIds: MailboxIds
  mailboxes: readonly MailboxSummary[]
  images: InlineImageStore
}

function LoadedComposerForm({
  init,
  restored,
  autoFocus,
  onTitleChange,
  onRecipientsChange,
  onReady,
  onChange,
  onDraftChange,
  onDone,
  onRequestClose,
  topBarActions,
  isDiscardOfferedOnClose = true,
  content,
  identities,
  ownMailboxIds,
  mailboxes,
  images
}: LoadedFormProps): ReactElement {
  const { t, lang } = useI18n()
  const appConfig = useAppConfig()
  const client = useJmapClient()
  /** A template in the making: saved by "Save" only, never as a draft */
  const isTemplateEditor = init.asTemplate === true
  /** `saveAsTemplate` of the last render, for the close question above it */
  const saveAsTemplateRef = useRef<() => Promise<boolean>>(() =>
    Promise.resolve(false)
  )
  const { accountId, ownAccountId, session, view } = useJmapSession()
  const { notify } = useNotify()
  // In a mailbox delegated to the user whose owner lets them send only on
  // their behalf, the message names the user in Sender
  // Before the server has it, every delegate sends as the owner
  const isDelegationChecked =
    view.kind === 'delegated' && isSendAsSupported(session)
  const delegatedAccounts = useQuery({
    ...delegatedAccountsQueryOptions(client, ownAccountId),
    enabled: isDelegationChecked
  })
  // Until the server tells, the message cannot be sent: it would go out as
  // the owner while the owner may have ruled it out
  const isDelegationPending = isDelegationChecked && delegatedAccounts.isPending
  // Not known: on behalf, which the server always accepts
  const isDelegationUnknown = isDelegationChecked && delegatedAccounts.isError
  const ownerName =
    view.kind === 'delegated'
      ? (session.accounts[view.accountId]?.name ?? null)
      : null
  const delegationOfOwner =
    ownerName === null || !isSendAsSupported(session)
      ? undefined
      : (delegatedAccounts.data ?? []).find(
          delegation =>
            delegation.username.toLowerCase() === ownerName.toLowerCase()
        )
  // Set by the owner: the user cannot send as them
  const isOnBehalfForced =
    isDelegationUnknown ||
    (delegationOfOwner !== undefined && !isSendingAs(delegationOfOwner))
  // Else the user may still choose to show themselves as the sender
  const canChooseOnBehalf =
    !isDelegationUnknown &&
    delegationOfOwner !== undefined &&
    isSendingAs(delegationOfOwner)
  // The choice remembered for this user and owner
  const [isOnBehalfChosen, chooseOnBehalf] = useSendOnBehalfChoice(
    session.username,
    ownerName
  )
  const isOnBehalf = isOnBehalfForced || (canChooseOnBehalf && isOnBehalfChosen)
  const handleToggleOnBehalf = (): void => {
    if (ownerName === null) return
    setMoreAnchor(null)
    const isOn = !isOnBehalfChosen
    // Kept for the next messages from this mailbox
    chooseOnBehalf(isOn)
    notify({
      message: t(
        isOn
          ? 'composer.options.sendOnBehalfEnabled'
          : 'composer.options.sendOnBehalfDisabled'
      ),
      severity: 'success'
    })
  }
  // In a delegated mailbox, the user's own identities, for their name
  // (cached, as in their mailbox)
  const ownIdentities = useQuery({
    ...identitiesQueryOptions(
      client,
      ownAccountId,
      IDENTITY_SORT_ORDER_CAPABILITY in session.capabilities,
      session.username
    ),
    enabled: view.kind === 'delegated'
  })
  const markUnsubscribed = useMarkUnsubscribed()
  const choose = useChoose()
  const confirm = useConfirm()
  const alert = useAlert()
  const isPhone = useScreenSize() === 'mobile'
  const subjectId = useId()
  const sendErrorId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [identityId, setIdentityId] = useState(content.identityId)
  // Read after an await (a template loading): the identity chosen meanwhile
  const identityIdRef = useRef(identityId)
  useEffect(() => {
    identityIdRef.current = identityId
  })
  // The identity selector opens on request (the "From" button), unless the
  // message already has its own identity (a draft, an answer, a template,
  // another than the default): the sender must be seen. In a mailbox other
  // than the user's own, it goes out in someone else's name: always seen.
  const [isFromShown, setIsFromShown] = useState(
    (view.kind !== 'own' && identities.length > 0) ||
      (identities.length > 1 &&
        (init.reply !== undefined ||
          init.draftId !== undefined ||
          init.templateId !== undefined ||
          content.identityId !== identities[0]?.id))
  )
  const fromId = useId()
  // Sent as a team mailbox, the message goes through its Drafts and Sent
  const identityEmail =
    identities.find(item => item.id === identityId)?.email ?? null
  const mailboxIds = useMemo(
    () => composerMailboxIds(mailboxes, identityEmail, ownMailboxIds),
    [mailboxes, identityEmail, ownMailboxIds]
  )
  // Sent as a team mailbox, the message names the user in Sender, unless
  // they send it anonymously. An extra sender sees only the root of the team
  // mailbox, which the folder list hides: every mailbox is looked at.
  const allMailboxes = useAllMailboxes().data ?? mailboxes
  const isTeamIdentity =
    identityEmail !== null && isTeamMailboxAddress(allMailboxes, identityEmail)
  const sentById = useId()
  const isAnonymousByDefault = isSendingAnonymouslyAsTeam(
    useServerSettings().settings ?? {}
  )
  const [recipients, setRecipientsState] = useState<RecipientLists>(
    content.recipients
  )
  // The lists as last set: the body can take the focus, which folds them,
  // before the render of lists just set (a template inserted)
  const recipientsRef = useRef(recipients)
  const setRecipients = (
    update: RecipientLists | ((current: RecipientLists) => RecipientLists)
  ): void => {
    recipientsRef.current =
      typeof update === 'function' ? update(recipientsRef.current) : update
    setRecipientsState(recipientsRef.current)
  }
  const [inputs, setInputs] = useState(EMPTY_INPUTS)
  const [shown, setShown] = useState<ReadonlySet<RecipientKind>>(
    new Set(content.shown)
  )
  // As it was left (back after a reload); else an answer with its
  // recipients opens on the text, the recipients folded (tmail-flutter),
  // anything else in To
  const hasRecipients = content.recipients.to.length > 0
  const opensOnText =
    content.opensOn === null
      ? content.answering !== null && content.draftId === null && hasRecipients
      : content.opensOn === 'text' && hasRecipients
  // A new message given its recipients (a mailto link, the participants of
  // an event) opens folded as well, maybe on hundreds: on the subject first
  const isPrefilled =
    content.opensOn === null &&
    content.answering === null &&
    content.draftId === null &&
    hasRecipients
  const opensOnSubject = isPrefilled && content.subject === ''
  const opensOnBody = opensOnText || (isPrefilled && !opensOnSubject)
  const [isCollapsed, setIsCollapsed] = useState(opensOnText || isPrefilled)
  const [subject, setSubject] = useState(content.subject)
  const [options, setOptions] = useState<SendOptions>(content.options)
  // Restricted distribution shows only once the account is known to have
  // it; until then a restricted draft or answer keeps it all the same
  const restrictedStatus = useRestrictedDistributionStatus()
  const offersRestricted = restrictedStatus === 'on'
  /** Answering a restricted email: on for good, and no recipient added */
  const isRestrictedLocked =
    content.isRestrictedRequired && restrictedStatus !== 'off'
  // The lock of the last render: labels may resolve while a template loads
  const isRestrictedLockedRef = useRef(isRestrictedLocked)
  useEffect(() => {
    isRestrictedLockedRef.current = isRestrictedLocked
  }, [isRestrictedLocked])
  const isRestrictedSent =
    restrictedStatus !== 'off' &&
    (options.isRestricted || content.isRestrictedRequired)
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null)
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null)
  const [focusField, setFocusField] = useState<RecipientKind | null>(null)
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  /** What the template picker opens above: the "More" button */
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null)
  const isMoreFocusDueRef = useRef(false)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  /**
   * What the live region says of an autosave. A save asked for says it in
   * a toast: one voice for each message, never the line and the toast
   */
  const [saveAnnouncement, setSaveAnnouncement] = useState('')
  const [isSending, setIsSending] = useState(false)
  /**
   * A sending under way, read by the saves and the closing: the dialog
   * may be closed while it goes on (`tf#2603`)
   */
  const isSendingRef = useRef(false)
  /** The server is slow to answer the sending: the dialog may be closed */
  const [isSendSlow, setIsSendSlow] = useState(false)
  const [isSendingDialogClosed, setIsSendingDialogClosed] = useState(false)
  const sendSlowTimerRef = useRef<number | null>(null)
  // Set synchronously: two clicks or Ctrl+Enter in a row both read the
  // same `isSending` from their render, before it turns true
  const sendingRef = useRef(false)
  // The step tmail-flutter's sending dialog says: the email is built (its
  // images and attachments uploaded), then sent
  const [sendingStep, setSendingStep] = useState<'creating' | 'sending'>(
    'creating'
  )
  const [sendError, setSendError] = useState<string | null>(null)
  const [isSendOverQuota, setIsSendOverQuota] = useState(false)
  /** The addresses the server refused at the last sending */
  const [refusedRecipients, setRefusedRecipients] = useState<string[]>([])
  const premiumCta = usePremiumCta()
  const [hasBlockedImages, setHasBlockedImages] = useState(
    content.hasBlockedImages
  )
  const editorRef = useRef<Editor | null>(null)
  const htmlSource = useHtmlSource(editorRef, () => ({
    urlFor: cid => images.urlFor(cid),
    isBlockingImages: hasBlockedImages
  }))
  const isHtmlSourceShown = htmlSource.value !== null
  const messageEditor = useMessageEditor({
    testIds: {
      ...EDITOR_TEST_IDS,
      formattingButton: 'composer-formatting-button'
    },
    buttonClassName: isPhone ? undefined : 'u-ml-half',
    isDisabled: isHtmlSourceShown
  })
  const { labels, actions: editorActions } = messageEditor
  /** Counts the changes: each one (re)schedules an autosave */
  const [changes, setChanges] = useState(0)
  const draftIdRef = useRef<string | null>(content.draftId)
  /** Previous versions a save failed to destroy: the next one tries again */
  const leftoversRef = useRef<string[]>(content.leftovers)
  /** The template "Save as template" replaces, if any */
  const templateIdRef = useRef(content.templateId)
  /** The Templates folders a save created (by target), before the folders know them */
  const createdTemplatesRef = useRef(new Map<string, string>())
  /** A save lost its answer: it may have left a version (`findStrayVersions`) */
  const mayHaveStraysRef = useRef(content.mayHaveStrays)
  /** The draft was created by this composer: "Discard" may destroy it */
  const createdHereRef = useRef(false)
  /** The message as last saved (or opened): what "modified" compares to */
  const savedRef = useRef<string | null>(content.savedFingerprint)
  const savingRef = useRef<Promise<unknown>>(Promise.resolve())
  const timerRef = useRef<number | null>(null)
  const isMountedRef = useRef(false)
  const markChanged = (): void => {
    setChanges(count => count + 1)
  }
  const uploadLimits = useUploadLimits()
  const printDraft = usePrintDraft(images)
  const files = useComposerAttachments(
    content.attachments,
    () => images.totalSize(),
    markChanged
  )

  /** Recipients, with what is still typed in the fields */
  const allRecipients = (): RecipientLists =>
    withTypedRecipients(recipients, inputs)

  const fingerprintOf = (editor: Editor): string => {
    htmlSource.flush()
    return fingerprint(
      identityId,
      allRecipients(),
      subject,
      getEditorStorageHtml(editor),
      files.attachments,
      // What is saved: the option only counts once the account is known
      { ...options, isRestricted: isRestrictedSent }
    )
  }

  const currentFingerprint = (): string | null => {
    const editor = editorRef.current
    return editor ? fingerprintOf(editor) : null
  }

  /**
   * The user, who writes the message of a team mailbox, or on behalf of the
   * owner of a mailbox delegated to them (`Sender`): the server compares the
   * address to the user it authenticated, the name comes from the identity
   * sending from that address
   */
  const userAddress = (): EmailAddress => ({
    name: ownIdentityName(
      view.kind === 'delegated' ? (ownIdentities.data ?? []) : identities,
      session.username
    ),
    email: session.username
  })

  const isTeamSenderShown = isTeamIdentity && !options.isAnonymous
  const messageSender = (): EmailAddress | null =>
    isTeamSenderShown || isOnBehalf ? userAddress() : null

  const composed = (editor: Editor): ComposedMessage => {
    htmlSource.flush()
    const identity = identities.find(item => item.id === identityId)
    const lists = allRecipients()
    return {
      identityId,
      from: {
        name: identity ? identityDisplayName(identity) : null,
        email: identity?.email ?? ''
      },
      sender: messageSender(),
      to: toAddresses(lists.to),
      cc: toAddresses(lists.cc),
      bcc: toAddresses(lists.bcc),
      replyTo: toAddresses(lists.replyTo),
      subject,
      editorHtml: getEditorHtml(editor),
      inReplyTo: content.inReplyTo,
      references: content.references,
      attachments: uploadedFiles(files.currentAttachments()),
      answering: content.answering,
      draftSession: content.draftSession,
      readReceiptTo: options.requestReadReceipt
        ? (content.readReceiptAddress ?? session.username)
        : null,
      isImportant: options.isImportant,
      isRestricted: isRestrictedSent,
      // Answers to a restricted email go to its conversation only
      identityReplyTo: isRestrictedLocked ? [] : identityReplyTo(identity),
      userAgent: mailUserAgent(
        appConfig?.appVersion ?? 'dev',
        navigator.userAgent
      ),
      language: lang
    }
  }

  const setDraftId = (id: string | null): void => {
    draftIdRef.current = id
    onDraftChange(id)
  }

  /** The draft and the versions left by earlier saves */
  const draftVersions = (): string[] =>
    draftIdRef.current === null
      ? [...leftoversRef.current]
      : [draftIdRef.current, ...leftoversRef.current]

  /**
   * Adds to the versions to destroy the ones a save whose answer was lost
   * may have created. Tried again next time when the server cannot tell.
   */
  const collectStrays = async (): Promise<void> => {
    if (!mayHaveStraysRef.current) return
    try {
      const strays = await findStrayVersions(
        client,
        accountId,
        mailboxIds.drafts,
        content.draftSession,
        draftVersions()
      )
      leftoversRef.current = [...leftoversRef.current, ...strays]
      mayHaveStraysRef.current = false
    } catch (error: unknown) {
      console.warn('Lost draft versions not looked for', error)
    }
  }

  /** Said when the user acts on a message whose sending is not answered */
  const notifyStillSending = (): void => {
    notify({ message: t('composer.sendingDialog.stillSending') })
  }

  /**
   * Saves the message as a draft, one save at a time (each replaces the
   * previous version, destroyed once the new one exists). An autosave
   * skips an unchanged message; a save asked for creates the draft of an
   * untouched one. A template being edited is never a draft: "Save" puts
   * it in Templates (`saveAsTemplate`)
   */
  const save = (kind: 'auto' | 'manual'): Promise<boolean> => {
    if (isTemplateEditor) return Promise.resolve(false)
    const run = savingRef.current.then(async (): Promise<boolean> => {
      const editor = editorRef.current
      if (!editor) return false
      // The sending may create the draft or destroy its versions: a save
      // meanwhile would leave a copy of the message
      if (isSendingRef.current) {
        if (kind === 'manual') notifyStillSending()
        return false
      }
      const current = fingerprintOf(editor)
      const isUnchanged = current === savedRef.current
      if (isUnchanged && (kind === 'auto' || draftIdRef.current !== null)) {
        return true
      }
      setSaveState('saving')
      setSaveAnnouncement('')
      await collectStrays()
      try {
        // The files as they are now: what the save sends, and rebases
        const sent = files.currentAttachments()
        const email = await buildEmail(composed(editor), images, mailboxIds)
        const result = await saveDraft(
          client,
          accountId,
          email,
          draftVersions(),
          images
        )
        if (draftIdRef.current === null) createdHereRef.current = true
        leftoversRef.current = result.leftovers
        setDraftId(result.emailId)
        files.rebase(sent, result.attachments)
        savedRef.current = current
        setSaveState('saved')
        if (kind === 'auto') setSaveAnnouncement(t('composer.draft.autosaved'))
        // The browser keeps the id of the draft and what it holds
        onChange?.()
        return true
      } catch (error: unknown) {
        console.error(error)
        // Not refused but unanswered: it may have been created all the same
        if (!(error instanceof JmapSetError)) mayHaveStraysRef.current = true
        setSaveState('failed')
        if (kind === 'auto') setSaveAnnouncement(t('composer.draft.notSaved'))
        // The versions this save may have left
        onChange?.()
        if (kind === 'manual') {
          const paywallUrl =
            saveErrorKey(error) === 'composer.draft.overQuota' &&
            premiumCta.status === 'available'
              ? premiumCta.url
              : null
          notify({
            message: t(saveErrorKey(error)),
            severity: 'error',
            action:
              paywallUrl === null
                ? null
                : {
                    label: t('quota.increase'),
                    onClick: () => {
                      openPaywall(paywallUrl)
                    },
                    'data-testid': 'composer-draft-upgrade-button'
                  }
          })
        }
        return false
      }
    })
    savingRef.current = run
    return run
  }

  const cancelAutosave = (): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  /** Waits for the save running, with none pending after it */
  const flush = async (): Promise<void> => {
    cancelAutosave()
    await savingRef.current
  }

  // The fields changed (not when they show first)
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true
      return
    }
    markChanged()
  }, [identityId, recipients, options, isRestrictedSent])

  /**
   * The subject, the change and the title of the window in one update: set
   * from effects, each key started more renders, and keys the page delivers
   * one after the other added them up to React's limit (#1367)
   */
  const changeSubject = (value: string): void => {
    setSubject(value)
    markChanged()
    onTitleChange(value)
  }

  // Kept in the browser at once (the window debounces it), on the server
  // once the user stopped changing the message for `DRAFT_IDLE_MS`
  useEffect(() => {
    if (changes === 0) return
    onChange?.()
    if (isTemplateEditor) return
    cancelAutosave()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void save('auto')
    }, DRAFT_IDLE_MS)
    // `save` reads the fields of the last render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changes])

  useEffect(() => cancelAutosave, [])

  /** What the timers and the editor call: the closures of the last render */
  const latestRef = useRef({ save, onChange })
  useEffect(() => {
    latestRef.current = { save, onChange }
  })

  /**
   * The text changed: the same scheduling as `markChanged`, without a render of the form.
   * Typing in a long message with 200 recipients or 50 files rendered every chip and every
   * file at each key (60 ms at 4 times slower CPU); the text lives in the editor, which the
   * saves read themselves, so nothing on the screen depends on it
   */
  const handleEditorUpdate = (editor: Editor): void => {
    htmlSource.handleEditorUpdate(editor)
    latestRef.current.onChange?.()
    if (isTemplateEditor) return
    cancelAutosave()
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      void latestRef.current.save('auto')
    }, DRAFT_IDLE_MS)
  }

  // What is typed in a recipient field, not yet a recipient: kept as well
  const inputsMountedRef = useRef(false)
  useEffect(() => {
    if (!inputsMountedRef.current) {
      inputsMountedRef.current = true
      return
    }
    onChange?.()
    // The window reads the form itself when it writes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputs])

  const destroyDraft = async (): Promise<void> => {
    await collectStrays()
    const ids = draftVersions()
    if (ids.length === 0) return
    await client.call('Email/set', { accountId, destroy: ids })
    leftoversRef.current = []
    setDraftId(null)
    onChange?.()
  }

  /** Last try for the versions earlier saves left, as the window goes */
  const destroyLeftovers = (): void => {
    const ids = leftoversRef.current
    if (ids.length === 0) return
    void destroyPreviousVersions(client, accountId, ids)
      .then(left => {
        leftoversRef.current = left
      })
      .catch((error: unknown) => {
        console.error(error)
      })
  }

  // As tmail-flutter: a bar at the top of the body while images go inline
  const [inlineUploads, setInlineUploads] = useState(0)
  // The same count, read by a save queued before the last render
  const inlineUploadsRef = useRef(0)
  // Templates being inserted: their content lands after a save took its copy
  const [templateInsertions, setTemplateInsertions] = useState(0)
  const templateInsertionsRef = useRef(0)
  /**
   * Why the template cannot be saved yet: a file or an inline image still
   * on its way, or a failed file, would be left out, and lost when "Save"
   * closes the window
   */
  const templateSaveBlockerOf = (
    attached: readonly ComposerAttachment[],
    isInsertingImages: boolean,
    isInsertingTemplate: boolean
  ): string | null => {
    if (isInsertingTemplate) return t('composer.template.waitForInsertion')
    if (
      isInsertingImages ||
      attached.some(file => file.status === 'uploading')
    ) {
      return t('composer.template.waitForUploads')
    }
    const failed = attached.filter(file => file.status === 'failed').length
    return failed === 0
      ? null
      : t('composer.sendChecks.failedUploadsTitle', { smart_count: failed })
  }
  const currentTemplateSaveBlocker = (): string | null =>
    templateSaveBlockerOf(
      files.currentAttachments(),
      inlineUploadsRef.current > 0,
      templateInsertionsRef.current > 0
    )

  const requestClose = async (): Promise<boolean> => {
    if (isSendingRef.current) {
      // Neither saved nor discarded while the server may be sending it
      notifyStillSending()
      return false
    }
    await flush()
    const current = currentFingerprint()
    if (current === null) return true
    // A file on its way or failed is not in the fingerprint: a template
    // holding one has changes to save
    const hasPendingTemplateFiles =
      isTemplateEditor && currentTemplateSaveBlocker() !== null
    if (current === savedRef.current && !hasPendingTemplateFiles) {
      destroyLeftovers()
      // Saved meanwhile: say so, and offer to drop a draft made here
      if (
        isDiscardOfferedOnClose &&
        createdHereRef.current &&
        draftIdRef.current !== null
      ) {
        notify({
          message: t('composer.draft.saved'),
          severity: 'success',
          action: {
            label: t('composer.draft.discard'),
            onClick: () => {
              void destroyDraft().catch((error: unknown) => {
                console.error(error)
              })
            },
            'data-testid': 'composer-discard-draft-button'
          }
        })
      }
      return true
    }
    if (isTemplateEditor) {
      const templateChoice = await choose({
        title: t('composer.template.close.title'),
        message: t('composer.template.close.message'),
        confirmLabel: t('composer.template.close.save'),
        alternativeLabel: t('composer.template.close.discard'),
        hasCancelButton: false
      })
      if (templateChoice === 'cancel') return false
      if (templateChoice === 'alternative') return true
      return saveAsTemplateRef.current()
    }
    const choice = await choose({
      title: t('composer.close.title'),
      message: t('composer.close.message'),
      confirmLabel: t('composer.close.save'),
      alternativeLabel: t('composer.close.discard'),
      hasCancelButton: false
    })
    if (choice === 'cancel') return false
    if (choice === 'alternative') return true
    const saved = await save('manual')
    if (saved) {
      destroyLeftovers()
      notify({ message: t('composer.draft.saved'), severity: 'success' })
    }
    return saved
  }

  const snapshot = (): ComposerSnapshot | null => {
    htmlSource.flush()
    const editor = editorRef.current
    if (!editor) return null
    return {
      identityId,
      recipients: allRecipients(),
      shown: [...shown],
      subject,
      html: getEditorStorageHtml(editor),
      images: images.toJSON(),
      attachments: uploadedFiles(files.currentAttachments()),
      draftId: draftIdRef.current,
      leftovers: leftoversRef.current,
      savedFingerprint: savedRef.current,
      inReplyTo: content.inReplyTo,
      references: content.references,
      answering: content.answering,
      draftSession: content.draftSession,
      mayHaveStrays: mayHaveStraysRef.current,
      options,
      isRestrictedRequired: content.isRestrictedRequired,
      readReceiptAddress: content.readReceiptAddress,
      templateId: templateIdRef.current,
      // The recipients fold once the focus leaves them for the text
      opensOn: isCollapsed ? 'text' : 'recipients'
    }
  }

  const saveIfUnsaved = async (): Promise<void> => {
    await flush()
    const current = currentFingerprint()
    if (current === null || current === savedRef.current) return
    await save('auto')
  }

  const isPristine = (): boolean => {
    const current = currentFingerprint()
    return (
      current !== null &&
      current === savedRef.current &&
      draftIdRef.current === null
    )
  }

  // Asked a frame after showing the composer again: it may be unmounted by then
  const focus = htmlSource.focus

  // The window reads the latest closures: they change with every field
  useEffect(() => {
    onReady({ requestClose, snapshot, isPristine, saveIfUnsaved, focus })
  })

  // The title of the window when it shows; `changeSubject` keeps it
  useEffect(() => {
    onTitleChange(content.subject)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const recipientNames = [...recipients.to, ...recipients.cc, ...recipients.bcc]
    .map(recipient => recipient.name ?? recipient.email)
    .join(', ')
  useEffect(() => {
    onRecipientsChange?.(recipientNames)
  }, [recipientNames, onRecipientsChange])

  useEffect(() => {
    if (content.draftId !== null) onDraftChange(content.draftId)
    // The draft it opens with, once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleEditorReady = (editor: Editor): void => {
    editorRef.current = editor
    // A new message or a reopened draft: what it is now is what is saved
    // Back from the browser without a version on the server: everything
    // typed is a change not saved (closing asks, the idle delay saves it)
    if (restored && savedRef.current === null) savedRef.current = ''
    savedRef.current ??= fingerprintOf(editor)
    if (savedRef.current !== fingerprintOf(editor)) markChanged()
  }

  /** The remote images of a reopened draft, loaded once asked */
  const handleShowImages = (): void => {
    setHasBlockedImages(false)
    const editor = editorRef.current
    if (editor) showBlockedImages(editor)
    htmlSource.focus()
  }

  const handleIdentityChange = (id: string): void => {
    const previous = identities.find(candidate => candidate.id === identityId)
    const next = identities.find(candidate => candidate.id === id)
    setIdentityId(id)
    // Another sender: the user's preference again for "Send anonymously"
    setOptions(current => ({
      ...current,
      isAnonymous: isAnonymousByDefault
    }))
    if (editorRef.current && next) {
      replaceSignature(editorRef.current, signatureHtml(next))
    }
    // The Bcc of the identity goes with it (tmail-flutter)
    const left = new Set(
      identityBcc(previous).map(recipient => recipient.email.toLowerCase())
    )
    // Nobody is added to the answer to a restricted email
    const added = isRestrictedLocked ? [] : identityBcc(next)
    if (left.size === 0 && added.length === 0) return
    setRecipients(current => ({
      ...current,
      bcc: mergeRecipients(
        current.bcc.filter(
          recipient => !left.has(recipient.email.toLowerCase())
        ),
        added
      )
    }))
    if (added.length > 0) setShown(current => new Set([...current, 'bcc']))
  }

  /** A "More" option switched on or off, said in a toast (tmail-flutter) */
  const handleToggleOption = (option: keyof SendOptions): void => {
    setMoreAnchor(null)
    if (option === 'isRestricted' && isRestrictedLocked) return
    const isOn = !options[option]
    setOptions(current => ({ ...current, [option]: isOn }))
    const messages: Record<
      keyof SendOptions,
      [TranslationKey, TranslationKey]
    > = {
      requestReadReceipt: [
        'composer.options.readReceiptEnabled',
        'composer.options.readReceiptDisabled'
      ],
      isImportant: [
        'composer.options.importantEnabled',
        'composer.options.importantDisabled'
      ],
      isRestricted: [
        'composer.options.restrictedDistributionEnabled',
        'composer.options.restrictedDistributionDisabled'
      ],
      isAnonymous: [
        'composer.options.anonymousEnabled',
        'composer.options.anonymousDisabled'
      ]
    }
    const [enabled, disabled] = messages[option]
    notify({ message: t(isOn ? enabled : disabled), severity: 'success' })
  }

  const handleImageFiles = async (
    added: File[]
  ): Promise<InlineImageAttributes[]> => {
    setInlineUploads(count => count + 1)
    inlineUploadsRef.current += 1
    const stored = await (async () => {
      // Checked once resized: a big photo shrinks, a GIF stays as it is
      const resized = await Promise.all(
        added.map(async file => ({ file, resize: await resizeImage(file) }))
      )
      if (!files.fits(resized.map(({ resize }) => resize.blob.size))) return []
      return Promise.all(
        resized.map(({ file, resize }) => images.add(file, resize))
      )
    })().finally(() => {
      setInlineUploads(count => count - 1)
      inlineUploadsRef.current -= 1
    })
    // The editor takes the HTML typed meanwhile before the images, or loses it
    htmlSource.flush()
    return stored.map(image => ({
      src: image.url ?? '',
      // Empty: decorative until the author writes what the image says (the
      // name of the file says nothing to a screen reader)
      alt: '',
      reference: image.cid,
      width: null
    }))
  }

  /** Leaving the recipients for the subject or the body folds them */
  const collapseRecipients = (): void => {
    const lists = withTypedRecipients(recipientsRef.current, inputs)
    setRecipients(lists)
    setInputs(EMPTY_INPUTS)
    if (lists.to.length + lists.cc.length + lists.bcc.length > 0) {
      setIsCollapsed(true)
    }
  }

  const handleOpenMore = (event: MouseEvent<HTMLElement>): void => {
    setFocusField(null)
    setMoreAnchor(event.currentTarget)
  }

  /** Prints the message as written; remote images when they are shown */
  const handlePrint = (): void => {
    setMoreAnchor(null)
    const editor = editorRef.current
    if (!editor) return
    void printDraft(composed(editor), !hasBlockedImages)
  }

  const handleSaveDraft = (): void => {
    setMoreAnchor(null)
    void flush()
      .then(() => save('manual'))
      .then(saved => {
        if (saved) {
          notify({ message: t('composer.draft.saved'), severity: 'success' })
        }
      })
  }

  /**
   * A draft reopened from a team mailbox is shared: saving it as a template
   * deletes it for everyone, so the user is asked. What they chose: the
   * draft goes, stays, or nothing is saved.
   */
  const askAboutDraft = async (): Promise<'delete' | 'keep' | 'cancel'> => {
    const draftId = draftIdRef.current
    // Made here, it is the working copy of this message
    if (draftId === null || createdHereRef.current) return 'delete'
    const isShared = await isInTeamMailbox(client, accountId, draftId).catch(
      (error: unknown) => {
        console.warn('Draft sharing not read', error)
        // Not known: better ask than destroy
        return true
      }
    )
    if (!isShared) return 'delete'
    const choice = await choose({
      title: t('composer.template.shared.title'),
      message: t('composer.template.shared.message'),
      confirmLabel: t('composer.template.shared.delete'),
      alternativeLabel: t('composer.template.shared.keep'),
      isDestructive: true
    })
    return choice === 'confirm'
      ? 'delete'
      : choice === 'alternative'
        ? 'keep'
        : 'cancel'
  }

  /**
   * "Save as template" (tmail-flutter): the message goes to Templates (the
   * one of the team mailbox of the identity, when it has one and the rights
   * allow it), replacing the template it was opened from or last saved as.
   * It is kept there: the draft goes, the one this composer made and the
   * one it was opened on (asked first when it is shared), and closing it
   * asks nothing until it changes again.
   */
  // As tmail-flutter (`SavingTemplateDialogView`): a dialog while it saves
  const [isSavingTemplate, setIsSavingTemplate] = useState(false)
  /** Resolves whether the template is saved */
  const saveAsTemplate = (): Promise<boolean> => {
    setMoreAnchor(null)
    const blocker = currentTemplateSaveBlocker()
    if (blocker !== null) {
      notify({ message: blocker, severity: 'error' })
      return Promise.resolve(false)
    }
    cancelAutosave()
    const run = savingRef.current.then(async (): Promise<boolean> => {
      const editor = editorRef.current
      if (!editor) return false
      const previous = templateIdRef.current
      try {
        const draftFate = await askAboutDraft()
        if (draftFate === 'cancel') return false
        // Again once the saves before it are done: a file may have come meanwhile
        const blocker = currentTemplateSaveBlocker()
        if (blocker !== null) {
          notify({ message: blocker, severity: 'error' })
          return false
        }
        setIsSavingTemplate(true)
        const sent = files.currentAttachments()
        const email = await buildEmail(
          composed(editor),
          images,
          mailboxIds,
          'template'
        )
        const target = chooseTemplatesTarget(mailboxes, identityEmail)
        const targetKey = templatesTargetKey(target)
        const result = await saveTemplate(
          client,
          accountId,
          email,
          {
            ...target,
            mailboxId:
              target.mailboxId ??
              createdTemplatesRef.current.get(targetKey) ??
              null
          },
          previous,
          images
        )
        createdTemplatesRef.current.set(targetKey, result.mailboxId)
        templateIdRef.current = result.emailId
        files.rebase(sent, result.attachments)
        savedRef.current = fingerprintOf(editor)
        setSaveState('idle')
        onChange?.()
        if (draftFate === 'delete') {
          createdHereRef.current = false
          await destroyDraft().catch((error: unknown) => {
            console.warn('Drafts of a template not destroyed', error)
          })
        }
        notify({
          message: t(
            previous === null
              ? 'composer.template.saved'
              : 'composer.template.updated'
          ),
          severity: 'success'
        })
        return true
      } catch (error: unknown) {
        console.error(error)
        notify({ message: t('composer.template.failed'), severity: 'error' })
        return false
      } finally {
        setIsSavingTemplate(false)
      }
    })
    savingRef.current = run.then(() => undefined)
    return run
  }
  useEffect(() => {
    saveAsTemplateRef.current = saveAsTemplate
  })
  const handleSaveTemplate = (): void => {
    void saveAsTemplate()
  }
  /** "Save" of a template being edited: saved, the window goes */
  const handleSaveEditedTemplate = (): void => {
    void saveAsTemplate().then(isSaved => {
      if (isSaved) onDone('saved')
    })
  }

  const handleOpenTemplatePicker = (): void => {
    setMoreAnchor(null)
    isMoreFocusDueRef.current = false
    setPickerAnchor(moreButtonRef.current)
    setIsPickerOpen(true)
  }

  const handleClosePicker = (): void => {
    setIsPickerOpen(false)
    isMoreFocusDueRef.current = true
  }
  // After the render that closes the picker: until then the focus trap of
  // a phone's sheet pulls the focus back into it
  useEffect(() => {
    if (isPickerOpen || !isMoreFocusDueRef.current) return
    isMoreFocusDueRef.current = false
    moreButtonRef.current?.focus()
  }, [isPickerOpen])

  /**
   * The files of a template to attach: the ones not attached already (the
   * same name, size and type: saving the draft gives the files new blobs),
   * all of them when they replace the files there. Null, said in an alert,
   * when they go over the size limits: then nothing of the template goes in
   */
  const templateFilesToAdd = (
    templateFiles: readonly AttachedFile[],
    isReplacing: boolean
  ): AttachedFile[] | null => {
    const attached = files.currentAttachments()
    const toAdd = isReplacing
      ? [...templateFiles]
      : templateFiles.filter(
          file =>
            !attached.some(
              item =>
                item.status !== 'failed' &&
                item.name === file.name &&
                item.size === file.size &&
                item.type === file.type
            )
        )
    const replaced = isReplacing ? attached.map(item => item.id) : []
    return files.fits(
      toAdd.map(file => file.size),
      replaced
    )
      ? toAdd
      : null
  }

  /**
   * "Insert template" into a new message brings the whole template:
   * recipients, subject, body, files and options (read receipt, important,
   * restricted distribution). Into an empty message, the body
   * goes where the cursor is, above the signature. Into a message with
   * something written, the user says: at the cursor (the subject is kept
   * unless it is empty, the recipients and files of the template are added
   * to the ones there, its options switched on), or the whole message
   * replaced by the template (its recipients, files and options too), the one choice that loses nothing by
   * default. The signature is the identity's, not the template's: the one
   * of the template is dropped and the message keeps (or gets back) the
   * signature of its current identity, never two, and its automatic Bcc.
   *
   * An answer (reply, reply all, forward) only gets text: the body goes at
   * the cursor (at the top, above the signature, when the body never had
   * it), without asking and without replacing a selection; its recipients,
   * identity, subject (so the thread holds), signature, quote and options
   * (read receipt, important, restricted distribution) stay. The
   * files of the template are added to the ones already attached. One
   * transaction: Ctrl/⌘+Z undoes the inserted text (the files stay).
   * So does an answer to a restricted email (the lock), even a draft of
   * another client that does not say what it answers: no recipient of the
   * template, nor automatic Bcc of the identity, reaches it.
   *
   * Files of the template over the size limits: the alert says so, and
   * nothing of the template goes in.
   */
  const handleInsertTemplate = async (
    template: TemplateSummary
  ): Promise<void> => {
    const editor = editorRef.current
    if (!editor) return
    setIsPickerOpen(false)
    setTemplateInsertions(count => count + 1)
    templateInsertionsRef.current += 1
    try {
      const loaded = await loadDraftContent(
        client,
        accountId,
        template.id,
        identities,
        images,
        { isTemplate: true }
      )
      if (content.answering !== null || isRestrictedLockedRef.current) {
        const toAdd = templateFilesToAdd(loaded.attachments, false)
        if (toAdd === null) return
        const { to } = editor.state.selection
        editor
          .chain()
          .focus()
          .setTextSelection(to)
          .insertContent(removeSignatures(loaded.html))
          .run()
        for (const file of toAdd) files.addUploaded(file)
        if (loaded.hasBlockedImages) setHasBlockedImages(true)
        markChanged()
        notify({
          message: t('composer.template.inserted'),
          severity: 'success'
        })
        return
      }
      const isEmpty =
        subject.trim() === '' &&
        writtenText('', getEditorHtml(editor)).trim() === ''
      let mode: 'insert' | 'replace' = 'insert'
      if (!isEmpty) {
        const choice = await choose({
          title: t('composer.template.insertTitle'),
          message: t('composer.template.insertMessage'),
          confirmLabel: t('composer.template.insertHere'),
          alternativeLabel: t('composer.template.replace')
        })
        if (choice === 'cancel') {
          moreButtonRef.current?.focus()
          return
        }
        mode = choice === 'confirm' ? 'insert' : 'replace'
      }
      const toAdd = templateFilesToAdd(loaded.attachments, mode === 'replace')
      if (toAdd === null) return
      const body = removeSignatures(loaded.html)
      // The identity may have changed while the template loaded
      const current = identities.find(
        candidate => candidate.id === identityIdRef.current
      )
      if (mode === 'replace') {
        editor.chain().focus().setContent(body).run()
        replaceSignature(editor, current ? signatureHtml(current) : null)
        changeSubject(loaded.subject)
        const bcc = mergeRecipients(loaded.recipients.bcc, identityBcc(current))
        setRecipients({ ...loaded.recipients, bcc })
        // The automatic Bcc of the identity stays seen
        setShown(
          new Set([
            ...loaded.shown,
            ...(bcc.length > 0 ? ['bcc' as const] : [])
          ])
        )
        // Sending anonymously belongs to the identity, which stays
        setOptions(current => ({
          ...loaded.options,
          isAnonymous: current.isAnonymous
        }))
        for (const file of files.currentAttachments()) files.remove(file.id)
        for (const file of toAdd) files.addUploaded(file)
      } else {
        if (subject.trim() === '') changeSubject(loaded.subject)
        editor.chain().focus().insertContent(body).run()
        setRecipients(lists => ({
          to: mergeRecipients(lists.to, loaded.recipients.to),
          cc: mergeRecipients(lists.cc, loaded.recipients.cc),
          bcc: mergeRecipients(lists.bcc, loaded.recipients.bcc),
          replyTo: mergeRecipients(lists.replyTo, loaded.recipients.replyTo)
        }))
        setShown(kinds => new Set([...kinds, ...loaded.shown]))
        // The options the template has go on, the message's stay
        setOptions(current => ({
          ...current,
          requestReadReceipt:
            current.requestReadReceipt || loaded.options.requestReadReceipt,
          isImportant: current.isImportant || loaded.options.isImportant,
          isRestricted: current.isRestricted || loaded.options.isRestricted
        }))
        for (const file of toAdd) files.addUploaded(file)
      }
      if (loaded.hasBlockedImages) setHasBlockedImages(true)
      markChanged()
      notify({ message: t('composer.template.inserted'), severity: 'success' })
    } catch (error: unknown) {
      console.error(error)
      notify({
        message: t('composer.template.insertFailed'),
        severity: 'error'
      })
    } finally {
      setTemplateInsertions(count => count - 1)
      templateInsertionsRef.current -= 1
    }
  }

  const handleDeleteDraft = (): void => {
    cancelAutosave()
    void savingRef.current
      .then(destroyDraft)
      .then(() => {
        notify({ message: t('composer.draft.deleted') })
        onDone('discarded')
      })
      .catch((error: unknown) => {
        console.error(error)
        notify({ message: t('common.errorOccurred'), severity: 'error' })
      })
  }

  // The sparkle under the selection opens the assistant's menu on it
  const [scribeAnchor, setScribeAnchor] = useState<HTMLElement | null>(null)
  const [isScribeOn] = useScribePreference()
  const hasScribe = isScribeOn && scribeEndpoint(session, accountId) !== null

  // The AI assistant works on the selection, else on what the user wrote
  const scribeInput = (): ScribeInput => {
    const editor = editorRef.current
    if (!editor) return { text: '', isSelection: false }
    const { from, to, empty } = editor.state.selection
    return empty
      ? { text: editorText(getEditorHtml(editor)), isSelection: false }
      : {
          text: editor.state.doc.textBetween(from, to, '\n'),
          isSelection: true
        }
  }

  const handleScribeReplace = (text: string): void => {
    editorRef.current?.chain().focus().insertContent(suggestionHtml(text)).run()
    markChanged()
  }

  const handleScribeInsert = (text: string): void => {
    const editor = editorRef.current
    if (!editor) return
    editor
      .chain()
      .focus()
      .insertContentAt(editor.state.selection.to, suggestionHtml(text))
      .run()
    markChanged()
  }

  // Twake Drive files shared by link: their cards where the caret is
  const handleDriveLinks = (picked: DriveFile[]): void => {
    editorRef.current
      ?.chain()
      .focus()
      .insertHtmlBlock({
        html: driveCardsBlock(picked, t('composer.drive.openInDrive')),
        kind: DRIVE_CARD_BLOCK,
        display: 'inline'
      })
      .run()
    markChanged()
  }

  // The failed files stay in the dialog, which says so
  const handleDriveUploadEnd = ({ links }: DriveUploadEnd): void => {
    if (links.length === 0) return
    handleDriveLinks(links)
    notify({
      message: t('composer.drive.linked', {
        smart_count: links.length,
        name: links[0]?.name ?? ''
      }),
      severity: 'success'
    })
  }
  const driveSdk = useDriveSdk()
  const { isEnabled: isDriveAttachmentEnabled } = useDriveAttachmentPreference()
  const driveUpload = useDriveUpload(
    isDriveAttachmentEnabled ? driveSdk : null,
    t('composer.driveUpload.frameTitle'),
    handleDriveUploadEnd
  )
  const [driveUploadLimit, setDriveUploadLimit] = useState<number | null>(null)

  // Files over the size limit of the server go to Twake Drive, as links,
  // when it is there (tmail-flutter); the size alert otherwise
  const addLocalFiles = (picked: File[]): void => {
    const limit = files.exceededLimit(picked.map(file => file.size))
    if (limit !== null && driveUpload.start(picked)) {
      setDriveUploadLimit(limit)
      return
    }
    files.addFiles(picked)
  }

  const handlePickFiles = (event: ChangeEvent<HTMLInputElement>): void => {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (picked.length > 0) addLocalFiles(picked)
  }

  /**
   * The send check asked for recipients: the focus goes to the To field, not back to Send
   * (the dialog gives it back once closed, hence the wait)
   */
  const focusRecipients = (): void => {
    window.setTimeout(() => {
      fileInputRef.current
        ?.closest('[role="dialog"]')
        ?.querySelector<HTMLInputElement>('input[role="combobox"]')
        ?.focus()
    }, 50)
  }

  /** Whether the message can go: the checks of tmail-flutter, in its order */
  const checkBeforeSending = async (
    lists: RecipientLists
  ): Promise<boolean> => {
    if (lists.to.length + lists.cc.length + lists.bcc.length === 0) {
      await alert({
        title: t('composer.sendChecks.failedTitle'),
        message: t('composer.sendChecks.noRecipient'),
        confirmLabel: t('composer.sendChecks.addRecipients')
      })
      setIsCollapsed(false)
      focusRecipients()
      return false
    }
    const all = [...lists.to, ...lists.cc, ...lists.bcc, ...lists.replyTo]
    if (all.some(recipient => !isValidEmail(recipient.email))) {
      await alert({
        title: t('composer.sendChecks.failedTitle'),
        message: t('composer.sendChecks.invalid'),
        confirmLabel: t('composer.sendChecks.fixAddresses')
      })
      setIsCollapsed(false)
      focusRecipients()
      return false
    }
    if (files.isUploading) {
      await alert({
        title: t('composer.sendChecks.failedTitle'),
        message: t('composer.sendChecks.uploading'),
        confirmLabel: t('composer.gotIt')
      })
      return false
    }
    if (!(await checkFailedUploads())) return false
    if (
      subject.trim() === '' &&
      !(await confirm({
        title: t('composer.sendChecks.emptySubjectTitle'),
        message: t('composer.sendChecks.emptySubject'),
        confirmLabel: t('composer.sendChecks.sendAnyway')
      }))
    ) {
      return false
    }
    if (!(await checkAttachmentReminder())) return false
    return checkLargeMessage()
  }

  /**
   * More than 10 MB of regular attachments may be refused by the mail
   * systems of the recipients (tmail-flutter `tf#2644`, `tf#3151`): asks
   * before sending. Inline images are not counted.
   */
  const checkLargeMessage = async (): Promise<boolean> => {
    if (!isLargeMessage(files.attachments)) return true
    return confirm({
      title: t('composer.sendChecks.largeMessageTitle'),
      message: t('composer.sendChecks.largeMessage'),
      confirmLabel: t('composer.sendChecks.sendAnyway')
    })
  }

  /**
   * Files whose upload failed would not leave with the message: asks
   * whether to send without them, or to upload them again
   */
  const checkFailedUploads = async (): Promise<boolean> => {
    const failed = files.attachments.filter(file => file.status === 'failed')
    if (failed.length === 0) return true
    const choice = await choose({
      title: t('composer.sendChecks.failedUploadsTitle', {
        smart_count: failed.length
      }),
      message: t('composer.sendChecks.failedUploads', {
        smart_count: failed.length,
        names: failed.map(file => `"${file.name}"`).join(', ')
      }),
      confirmLabel: t('composer.sendChecks.sendWithout'),
      alternativeLabel: t('composer.sendChecks.retryUploads')
    })
    if (choice === 'alternative') {
      failed.forEach(file => {
        files.retry(file.id)
      })
    }
    return choice === 'confirm'
  }

  /**
   * A message saying a file is attached, without any: asks before sending
   * (tmail-flutter `validateAttachmentReminder`). Inline images and files
   * whose upload failed are no attachment; the quote and the signature are not read. A Twake Drive
   * card is a file shared: no reminder.
   */
  const checkAttachmentReminder = async (): Promise<boolean> => {
    const editor = editorRef.current
    const attached = files.attachments.filter(file => file.status !== 'failed')
    if (!editor || attached.length > 0) return true
    if (hasDriveCards(getEditorHtml(editor))) return true
    const keywords = findAttachmentKeywords(
      writtenText(subject, getEditorHtml(editor))
    )
    if (keywords.length === 0) return true
    return confirm({
      title: t('composer.attachmentReminder.title'),
      message: t('composer.attachmentReminder.message', {
        keyword: keywords.map(keyword => `"${keyword}"`).join(', ')
      }),
      confirmLabel: t('composer.attachmentReminder.send')
    })
  }

  const clearSendSlowTimer = (): void => {
    if (sendSlowTimerRef.current !== null) {
      window.clearTimeout(sendSlowTimerRef.current)
      sendSlowTimerRef.current = null
    }
  }

  useEffect(
    () => () => {
      if (sendSlowTimerRef.current !== null) {
        window.clearTimeout(sendSlowTimerRef.current)
      }
    },
    []
  )

  const handleSend = async (): Promise<void> => {
    htmlSource.flush()
    if (sendingRef.current) {
      // Never sent again blindly: the first sending may reach the server
      if (isSendingDialogClosed) notifyStillSending()
      return
    }
    sendingRef.current = true
    try {
      await send()
    } finally {
      sendingRef.current = false
    }
  }

  const send = async (): Promise<void> => {
    // Its dialog is up: the message waits for the links of the files
    if (driveUpload.files.length > 0) return
    // Whether it may go out as the owner is not known yet
    if (isDelegationPending) return
    const editor = editorRef.current
    const identity = identities.find(item => item.id === identityId)
    if (!editor || !identity) return
    setSendError(null)
    setIsSendOverQuota(false)
    setRefusedRecipients([])
    const lists = allRecipients()
    setRecipients(lists)
    setInputs(EMPTY_INPUTS)
    if (!(await checkBeforeSending(lists))) return
    setSendingStep('creating')
    isSendingRef.current = true
    setIsSending(true)
    setIsSendSlow(false)
    setIsSendingDialogClosed(false)
    sendSlowTimerRef.current = window.setTimeout(() => {
      sendSlowTimerRef.current = null
      setIsSendSlow(true)
    }, SEND_SLOW_MS)
    try {
      await flush()
      await collectStrays()
      const email = await buildEmail(
        composed(editor),
        images,
        mailboxIds,
        'send'
      )
      setSendingStep('sending')
      const result = await sendEmail(
        client,
        accountId,
        identity.id,
        email,
        mailboxIds,
        draftVersions(),
        content.answering
      )
      if (result.ok) {
        leftoversRef.current = []
        setDraftId(null)
        notify({ message: t('composer.sent'), severity: 'success' })
        if (init.unsubscribeEmailId !== undefined) {
          markUnsubscribed(init.unsubscribeEmailId, null).catch(
            (error: unknown) => {
              console.error('[composer] Cannot mark as unsubscribed', error)
            }
          )
        }
        onDone('sent')
        return
      }
      if (result.draftId !== null) {
        // Created but not sent: it is the draft now
        leftoversRef.current = result.leftovers
        setDraftId(result.draftId)
        savedRef.current = fingerprintOf(editor)
      }
      setIsSendOverQuota(result.reason === 'overQuota')
      const message = t(SEND_FAILURE_KEYS[result.reason], {
        invalidRecipients: result.invalidRecipients.join(', ')
      })
      setSendError(message)
      if (result.invalidRecipients.length > 0) {
        // The refused addresses show in red, in the fields unfolded
        setRefusedRecipients(result.invalidRecipients)
        setIsCollapsed(false)
        notify({ message, severity: 'error' })
      }
    } catch (error: unknown) {
      console.error(error)
      setSendError(t(sendErrorKey(error)))
    } finally {
      clearSendSlowTimer()
      isSendingRef.current = false
      setIsSending(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      if (isTemplateEditor) handleSaveEditedTemplate()
      else void handleSend()
    }
  }

  const saveStateKey = SAVE_STATE_KEYS[saveState]

  const gap = isPhone ? undefined : 'u-ml-half'
  // On a phone the link is in the More menu, as the bar has no room for it
  const { formattingButton, imageButton, linkButton } = messageEditor

  /** An attachment of an open email dropped on the body (`tf#2172`) */
  const handleAttachmentDrop = (value: string): void => {
    const dragged = readAttachmentDrag(value)
    // A blob of another account (another tab) cannot be attached here
    if (dragged?.accountId !== accountId) return
    files.addUploaded({
      blobId: dragged.blobId,
      type: dragged.type,
      name: dragged.name,
      size: dragged.size,
      charset: dragged.charset
    })
  }

  const attachButton = (
    <ActionIconButton
      label={t('composer.attachments.attach')}
      onClick={() => fileInputRef.current?.click()}
      className={gap}
      data-testid="composer-attach-file-button"
    >
      <ActionIcon icon={Attachment} />
    </ActionIconButton>
  )
  const emojiButton = (
    <ActionIconButton
      label={t('composer.emoji.open')}
      aria-haspopup="dialog"
      aria-expanded={emojiAnchor !== null}
      disabled={isHtmlSourceShown}
      onClick={event => {
        setEmojiAnchor(event.currentTarget)
      }}
      className={gap}
      data-testid="composer-emoji-button"
    >
      <EditorIcon name="emoji" fontSize="medium" />
    </ActionIconButton>
  )
  const driveButton = (
    <DriveAttachButton
      maxFileSize={uploadLimits.maxFileSize}
      onLinks={handleDriveLinks}
      onAttach={files.addFiles}
    />
  )
  const scribeMenu = isHtmlSourceShown ? null : (
    <ScribeMenu
      externalAnchor={scribeAnchor}
      onExternalClose={() => {
        setScribeAnchor(null)
      }}
      getInput={scribeInput}
      onReplace={handleScribeReplace}
      onInsert={handleScribeInsert}
    />
  )
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      multiple
      hidden
      onChange={handlePickFiles}
      data-testid="composer-file-input"
    />
  )
  const saveStatus = (
    <>
      {/* To read, not announced: see `saveAnnouncement` */}
      <Typography
        variant="caption"
        color="textPrimary"
        className={isPhone ? 'u-visuallyhidden' : 'u-flex-auto u-ph-1'}
        data-testid="composer-save-status"
      >
        {saveStateKey === null ? '' : t(saveStateKey)}
      </Typography>
      {/* Always mounted: a live region only announces changes */}
      <Box
        role="status"
        className="u-visuallyhidden"
        data-testid="composer-save-announcement"
      >
        {saveAnnouncement}
      </Box>
    </>
  )
  const moreButton = (
    <ActionIconButton
      ref={moreButtonRef}
      label={t('composer.more')}
      aria-haspopup="menu"
      aria-expanded={moreAnchor !== null}
      onClick={handleOpenMore}
      className={gap}
      data-testid="composer-more-button"
    >
      <ActionIcon icon={Dots} />
    </ActionIconButton>
  )
  // As tmail-flutter: "Save as draft" beside "Delete", the menu holds it
  // on a phone only
  const saveDraftButton = (
    <ActionIconButton
      label={t('composer.saveAsDraft')}
      onClick={handleSaveDraft}
      className="u-ml-half"
      data-testid="composer-save-draft-button"
    >
      <ActionIcon icon={FileOutline} />
    </ActionIconButton>
  )
  // As tmail-flutter on phones: the arrow up in a primary disc, grey while
  // there is no recipient (a click still says why it cannot go)
  const canSend =
    !isDelegationPending &&
    recipients.to.length + recipients.cc.length + recipients.bcc.length > 0
  const sendButton = isPhone ? (
    <ActionIconButton
      label={t('composer.send')}
      onClick={() => {
        void handleSend()
      }}
      aria-describedby={sendError === null ? undefined : sendErrorId}
      data-testid="composer-send-button"
    >
      <Icon
        icon={SendMobileIcon}
        size={30}
        color={
          canSend
            ? 'var(--twake-palette-primary-main)'
            : 'var(--twake-palette-text-disabled)'
        }
        aria-hidden="true"
      />
    </ActionIconButton>
  ) : (
    // As tmail-flutter: the button stays as it is, the sending dialog
    // covers the window (and `handleSend` refuses a second send)
    <PillButton
      label={t('composer.send')}
      icon={Paperplane}
      width={128}
      disabled={isDelegationPending}
      onClick={() => {
        void handleSend()
      }}
      aria-describedby={sendError === null ? undefined : sendErrorId}
      data-testid="composer-send-button"
    />
  )
  // A template being edited is saved, not sent
  const saveBlocker = templateSaveBlockerOf(
    files.attachments,
    inlineUploads > 0,
    templateInsertions > 0
  )
  const saveTemplateButton = isPhone ? (
    <ActionIconButton
      label={saveBlocker ?? t('composer.template.saveButton')}
      disabled={saveBlocker !== null}
      onClick={handleSaveEditedTemplate}
      data-testid="composer-save-template-button"
    >
      <ActionIcon icon={Archive} />
    </ActionIconButton>
  ) : (
    // A disabled button gets no pointer events: its wrapper shows the tooltip
    <Tooltip title={saveBlocker ?? ''}>
      <span className="u-flex">
        <PillButton
          label={t('composer.template.saveButton')}
          icon={Archive}
          width={128}
          disabled={saveBlocker !== null}
          onClick={handleSaveEditedTemplate}
          data-testid="composer-save-template-button"
        />
      </span>
    </Tooltip>
  )
  const primaryButton = isTemplateEditor ? saveTemplateButton : sendButton
  const sendingDialog = (
    <SendingDialog
      open={isSending && !isSendingDialogClosed}
      title={t('composer.sending')}
      statusLabel={t('composer.sendingDialog.status')}
      status={t(
        sendingStep === 'creating'
          ? 'composer.sendingDialog.creating'
          : 'composer.sending'
      )}
      progressLabel={t('composer.sendingDialog.progress')}
      slowMessage={isSendSlow ? t('composer.sendingDialog.slow') : null}
      closeLabel={t('common.close')}
      onClose={() => {
        setIsSendingDialogClosed(true)
      }}
      data-testid="composer-sending-dialog"
    />
  )
  const savingTemplateDialog = (
    <SendingDialog
      open={isSavingTemplate}
      title={t('composer.template.saving')}
      statusLabel={t('composer.sendingDialog.status')}
      status={t('composer.sendingDialog.creating')}
      progressLabel={t('composer.sendingDialog.progress')}
      data-testid="composer-saving-template-dialog"
    />
  )
  // Between read receipt and important, as tmail-flutter's More menu
  const htmlSourceItem = (
    <MenuItem
      key="htmlSource"
      role="menuitemcheckbox"
      aria-checked={isHtmlSourceShown}
      onClick={() => {
        setMoreAnchor(null)
        collapseRecipients()
        htmlSource.toggle()
      }}
      data-testid="composer-html-source-item"
    >
      <ListItemIcon>
        <Icon icon={StyleCodeView} aria-hidden="true" />
      </ListItemIcon>
      <MenuItemLabel label={t('composer.htmlSource.toggle')} />
      {isHtmlSourceShown ? (
        <Icon
          icon={Check}
          aria-hidden="true"
          className="u-ml-1 u-flex-shrink-0"
          data-testid="composer-html-source-item-check"
        />
      ) : null}
    </MenuItem>
  )
  const moreMenu = (
    <Menu
      anchorEl={moreAnchor}
      open={moreAnchor !== null}
      disableRestoreFocus={focusField !== null}
      onClose={() => {
        setMoreAnchor(null)
      }}
    >
      {isPhone ? (
        <MenuItem
          onClick={() => {
            setMoreAnchor(null)
            editorActions.current?.openLinkDialog()
          }}
          disabled={isHtmlSourceShown}
          data-testid="composer-link-item"
        >
          <ListItemIcon>
            <Icon icon={Link} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={labels.link} />
        </MenuItem>
      ) : null}
      {isPhone && !isTemplateEditor ? (
        <MenuItem
          onClick={handleSaveDraft}
          data-testid="composer-save-draft-item"
        >
          <ListItemIcon>
            <Icon icon={FileOutline} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.saveAsDraft')} />
        </MenuItem>
      ) : null}
      {isPhone ? null : (
        <MenuItem
          onClick={() => {
            setMoreAnchor(null)
            setEmojiAnchor(moreButtonRef.current)
          }}
          disabled={isHtmlSourceShown}
          data-testid="composer-emoji-item"
        >
          <ListItemIcon>
            <EmojiMenuIcon />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.emoji.open')} />
        </MenuItem>
      )}
      {isPhone || shown.has('replyTo') || isRestrictedLocked ? null : (
        <MenuItem
          onClick={() => {
            setMoreAnchor(null)
            setShown(current => new Set([...current, 'replyTo']))
            setIsCollapsed(false)
            setFocusField('replyTo')
          }}
          data-testid="composer-show-reply-to-item"
        >
          <ListItemIcon>
            <Icon icon={Answer} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.fields.replyTo')} />
        </MenuItem>
      )}
      <MenuItem
        onClick={handleOpenTemplatePicker}
        data-testid="composer-insert-template-item"
      >
        <ListItemIcon>
          <Icon icon={Template} aria-hidden="true" />
        </ListItemIcon>
        <MenuItemLabel label={t('composer.template.insert')} />
      </MenuItem>
      {/* The answer to a restricted email quotes it: no copy of it in
          Templates, from where it could go to anyone, and no print */}
      {isRestrictedLocked || isTemplateEditor ? null : (
        <MenuItem
          onClick={handleSaveTemplate}
          data-testid="composer-save-template-item"
        >
          <ListItemIcon>
            <Icon icon={Note} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.template.save')} />
        </MenuItem>
      )}
      {isRestrictedLocked ? null : (
        <MenuItem onClick={handlePrint} data-testid="composer-print-item">
          <ListItemIcon>
            <Icon icon={Printer} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.print')} />
        </MenuItem>
      )}
      {(
        [
          [
            'requestReadReceipt',
            EmailNotification,
            'composer.options.readReceipt',
            'composer-read-receipt-item'
          ],
          [
            'isImportant',
            InfoOutlined,
            'composer.options.markAsImportant',
            'composer-mark-important-item'
          ],
          ...(isTeamIdentity
            ? ([
                [
                  'isAnonymous',
                  EyeClosed,
                  'composer.options.sendAnonymously',
                  'composer-send-anonymously-item'
                ]
              ] as const)
            : [])
        ] as const
      ).flatMap(([option, icon, label, testId]) => [
        option === 'isImportant' ? htmlSourceItem : null,
        <MenuItem
          key={option}
          role="menuitemcheckbox"
          aria-checked={options[option]}
          onClick={() => {
            handleToggleOption(option)
          }}
          data-testid={testId}
        >
          <ListItemIcon>
            <Icon icon={icon} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t(label)} />
          {options[option] ? (
            <Icon
              icon={Check}
              aria-hidden="true"
              className="u-ml-1 u-flex-shrink-0"
              data-testid={`${testId}-check`}
            />
          ) : null}
        </MenuItem>
      ])}
      {offersRestricted ? (
        <MenuItem
          role="menuitemcheckbox"
          aria-checked={isRestrictedSent}
          // Answering a restricted email, it cannot be turned off; still
          // reached with the arrows, which read why
          aria-disabled={isRestrictedLocked || undefined}
          onClick={() => {
            handleToggleOption('isRestricted')
          }}
          data-testid="composer-restricted-distribution-item"
        >
          <ListItemIcon>
            <Icon icon={Lock} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel
            label={t('restrictedDistribution.name')}
            secondary={
              isRestrictedLocked ? t('restrictedDistribution.required') : null
            }
          />
          {isRestrictedSent ? (
            <Icon
              icon={Check}
              aria-hidden="true"
              className="u-ml-1 u-flex-shrink-0"
              data-testid="composer-restricted-distribution-item-check"
            />
          ) : null}
        </MenuItem>
      ) : null}
      {canChooseOnBehalf ? (
        <MenuItem
          role="menuitemcheckbox"
          aria-checked={isOnBehalfChosen}
          onClick={handleToggleOnBehalf}
          data-testid="composer-send-on-behalf-item"
        >
          <ListItemIcon>
            <Icon icon={FromUser} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.options.sendOnBehalf')} />
          {isOnBehalfChosen ? (
            <Icon
              icon={Check}
              aria-hidden="true"
              className="u-ml-1 u-flex-shrink-0"
              data-testid="composer-send-on-behalf-item-check"
            />
          ) : null}
        </MenuItem>
      ) : null}
      {isPhone && !isTemplateEditor ? (
        <MenuItem
          onClick={() => {
            setMoreAnchor(null)
            handleDeleteDraft()
          }}
          data-testid="composer-delete-draft-item"
        >
          <ListItemIcon>
            <Icon icon={Trash} aria-hidden="true" />
          </ListItemIcon>
          <MenuItemLabel label={t('composer.draft.delete')} />
        </MenuItem>
      ) : null}
    </Menu>
  )

  return (
    // Only the body takes dropped files, as tmail-flutter: elsewhere they
    // do nothing
    <Box
      className="u-flex u-flex-column u-flex-auto u-ov-hidden"
      onDragOver={ignoreFileDropsOutsideZones}
      onDrop={ignoreFileDropsOutsideZones}
    >
      {/* Ctrl+Enter sends, from any field of the message */}
      <div
        role="presentation"
        className="u-flex u-flex-column u-flex-auto u-ov-hidden"
        onKeyDown={handleKeyDown}
      >
        {isPhone ? (
          <TopActionBar
            data-testid="composer-top-bar"
            start={
              <ActionIconButton
                label={t('composer.window.close')}
                onClick={onRequestClose}
                data-testid="composer-close-button"
              >
                <Icon icon={Cross} size={24} aria-hidden="true" />
              </ActionIconButton>
            }
          >
            {topBarActions}
            {scribeMenu}
            {formattingButton}
            {attachButton}
            {imageButton}
            {driveButton}
            {primaryButton}
            {moreButton}
            {fileInput}
            {saveStatus}
          </TopActionBar>
        ) : null}
        <Box className="u-flex-shrink-0">
          <RecipientsEditor
            recipients={recipients}
            onChange={(kind, list) => {
              setRecipients(current => ({ ...current, [kind]: list }))
            }}
            inputs={inputs}
            onInputChange={(kind, value) => {
              setInputs(current => ({ ...current, [kind]: value }))
            }}
            shown={shown}
            focusField={focusField}
            onShow={kind => {
              setShown(current => new Set([...current, kind]))
            }}
            onHide={kind => {
              setShown(current => {
                const next = new Set(current)
                next.delete(kind)
                return next
              })
              setRecipients(current => ({ ...current, [kind]: [] }))
              setInputs(current => ({ ...current, [kind]: '' }))
            }}
            fromLine={
              // Sent on behalf, the user is named even with From folded
              isFromShown || isTeamIdentity || isOnBehalf ? (
                <>
                  {isFromShown || isTeamIdentity ? (
                    <FieldLine
                      label={t('composer.fields.from')}
                      labelId={fromId}
                    >
                      <Select
                        variant="standard"
                        disableUnderline
                        fullWidth
                        labelId={fromId}
                        value={identityId ?? ''}
                        onChange={event => {
                          handleIdentityChange(event.target.value)
                        }}
                        SelectDisplayProps={{
                          // @ts-expect-error data attributes are valid on the display
                          'data-testid': 'composer-identity-select'
                        }}
                      >
                        {identities.map(identity => (
                          <MenuItem key={identity.id} value={identity.id}>
                            {identitySender(identity)}
                          </MenuItem>
                        ))}
                      </Select>
                    </FieldLine>
                  ) : null}
                  {/* Team mailbox: sent anonymously, no one but the team
                      shows. Delegated mailbox: read only, set by the owner,
                      or in the More menu */}
                  {isTeamSenderShown || isOnBehalf ? (
                    <FieldLine
                      label={t('composer.fields.sentBy')}
                      htmlFor={sentById}
                      endActions={
                        isTeamSenderShown ? (
                          // A shortcut for "Send anonymously" of "More"
                          <Tooltip
                            title={t('composer.options.sendAnonymously')}
                          >
                            <IconButton
                              size="xsmall"
                              aria-label={t('composer.options.sendAnonymously')}
                              onClick={() => {
                                handleToggleOption('isAnonymous')
                                // The line goes: the focus to the menu
                                // holding the option
                                moreButtonRef.current?.focus()
                              }}
                              data-testid="composer-hide-sent-by-button"
                            >
                              <Icon icon={Cross} size={16} aria-hidden="true" />
                            </IconButton>
                          </Tooltip>
                        ) : null
                      }
                    >
                      {isTeamSenderShown || isOnBehalfForced ? (
                        <Icon
                          icon={Lock}
                          size={14}
                          aria-hidden="true"
                          className="u-mr-half u-flex-shrink-0"
                        />
                      ) : null}
                      <Typography
                        component="output"
                        id={sentById}
                        variant="body2"
                        color="text.secondary"
                        noWrap
                        data-testid="composer-sent-by"
                      >
                        {formatAddress(userAddress())}
                      </Typography>
                    </FieldLine>
                  ) : null}
                </>
              ) : null
            }
            onShowFrom={
              identities.length > 1 && !isFromShown
                ? () => {
                    setIsFromShown(true)
                  }
                : null
            }
            isCollapsed={isCollapsed}
            refused={refusedRecipients}
            onExpand={() => {
              setFocusField(null)
              setIsCollapsed(false)
            }}
            autoFocusTo={autoFocus && !opensOnText && !isPrefilled}
            canAdd={!isRestrictedLocked}
          />
          <FieldLine
            label={t('composer.fields.subject')}
            htmlFor={subjectId}
            isLabelHidden
            endActions={
              offersRestricted && isRestrictedSent ? (
                <Chip
                  size="small"
                  icon={<Icon icon={Lock} size={14} aria-hidden="true" />}
                  label={t(
                    isRestrictedLocked
                      ? 'restrictedDistribution.chipRequired'
                      : 'restrictedDistribution.name'
                  )}
                  data-testid="composer-restricted-distribution-chip"
                />
              ) : null
            }
          >
            <InputBase
              id={subjectId}
              value={subject}
              placeholder={t('composer.fields.subject')}
              onChange={event => {
                changeSubject(event.target.value)
              }}
              onFocus={collapseRecipients}
              autoFocus={autoFocus && opensOnSubject}
              fullWidth
              inputProps={{ 'data-testid': 'composer-subject-input' }}
            />
          </FieldLine>
        </Box>
        {hasBlockedImages ? (
          <Box className="u-ph-1 u-pt-half u-flex-shrink-0">
            <RemoteContentBanner
              onShow={handleShowImages}
              onAlwaysShow={null}
            />
          </Box>
        ) : null}
        {/* Focusing the body folds the recipients, as the subject does.
            Files dropped on the body are attached, as tmail-flutter (images
            dropped in the text go inline) */}
        <FileDropZone
          label={t('composer.attachments.dropHere')}
          onFiles={addLocalFiles}
          dataType={ATTACHMENT_DRAG_TYPE}
          onData={handleAttachmentDrop}
          isForChild={isImageDropOnBody}
          className="u-flex u-flex-column u-flex-auto u-ov-hidden"
          data-testid="composer-drop-zone"
        >
          {inlineUploads > 0 ? (
            <Box className="u-ph-1 u-flex-shrink-0">
              <ThinProgressBar
                value={null}
                height={2}
                label={t('composer.images.inserting')}
                data-testid="composer-inline-image-progress"
              />
            </Box>
          ) : null}
          {htmlSource.value === null ? null : (
            <HtmlSourceField
              label={t('composer.htmlSource.field')}
              value={htmlSource.value}
              onChange={htmlSource.change}
              onBlur={htmlSource.flush}
              inputRef={htmlSource.fieldRef}
              data-testid="composer-html-source-field"
            />
          )}
          {/* Kept while the HTML shows: it holds the message that is sent */}
          <Box
            hidden={isHtmlSourceShown}
            className={
              isHtmlSourceShown
                ? undefined
                : 'u-flex u-flex-column u-flex-auto u-ov-hidden'
            }
            onFocus={event => {
              if (event.target.getAttribute('role') === 'textbox') {
                collapseRecipients()
              }
            }}
          >
            <RichTextEditor
              {...messageEditor.editorProps}
              content={content.html}
              onImageFiles={handleImageFiles}
              htmlBlock={{
                displayOf: blockDisplay,
                toggleLabel: (kind, isFolded) =>
                  kind === 'signature'
                    ? t(
                        isFolded
                          ? 'composer.showSignature'
                          : 'composer.hideSignature'
                      )
                    : null,
                toggleTestId: kind =>
                  kind === 'signature' ? 'composer-signature-toggle' : undefined
              }}
              selectionAction={
                hasScribe
                  ? {
                      label: t('composer.scribe.assistant'),
                      icon: (
                        <Icon icon={Assistant} size={12} aria-hidden="true" />
                      ),
                      onSelect: setScribeAnchor,
                      testId: 'composer-scribe-selection-button'
                    }
                  : undefined
              }
              footerBlockKinds={['signature']}
              autoFocus={autoFocus && opensOnBody}
              fill
              onReady={handleEditorReady}
              onUpdate={handleEditorUpdate}
            />
          </Box>
        </FileDropZone>
        <Box className="u-flex-shrink-0">
          <ComposerAttachmentsList files={files} />
          {sendError === null ? null : (
            <Typography
              id={sendErrorId}
              role="alert"
              variant="body2"
              color="textPrimary"
              className="u-ph-1 u-pv-half u-flex u-flex-items-center"
              data-testid="composer-send-error"
            >
              <Icon
                icon={Warning}
                color="var(--twake-palette-error-main)"
                aria-hidden="true"
                className="u-mr-half"
              />
              {sendError}
              {isSendOverQuota ? (
                <>
                  {' '}
                  <UpgradeStorageLink
                    label={t('quota.increase')}
                    data-testid="composer-upgrade-link"
                  />
                </>
              ) : null}
            </Typography>
          )}
        </Box>
        {isPhone ? null : (
          <Box className="u-flex u-flex-items-center u-flex-shrink-0 u-flex-wrap u-p-1">
            {formattingButton}
            {attachButton}
            {imageButton}
            {linkButton}
            {emojiButton}
            {driveButton}
            {scribeMenu}
            {moreButton}
            {fileInput}
            {saveStatus}
            {/* A template being edited has no draft to delete: closing
                the window drops its changes */}
            {isTemplateEditor ? null : (
              <>
                <ActionIconButton
                  label={t('composer.draft.delete')}
                  onClick={handleDeleteDraft}
                  data-testid="composer-delete-draft-button"
                >
                  <ActionIcon icon={Trash} />
                </ActionIconButton>
                {saveDraftButton}
              </>
            )}
            <span className="u-ml-1">{primaryButton}</span>
          </Box>
        )}
        {moreMenu}
        <ComposerEmojiPicker
          anchor={emojiAnchor}
          onClose={() => {
            setEmojiAnchor(null)
          }}
          onInsert={emoji => {
            editorActions.current?.insertText(emoji)
          }}
          onDismiss={() => editorActions.current?.focus()}
        />
        {sendingDialog}
        {savingTemplateDialog}
        <DriveUploadDialog upload={driveUpload} maxSize={driveUploadLimit} />
        <TemplatePicker
          open={isPickerOpen}
          onClose={handleClosePicker}
          anchorEl={pickerAnchor}
          mailboxes={mailboxes}
          onPick={template => {
            void handleInsertTemplate(template)
          }}
        />
      </div>
    </Box>
  )
}

/**
 * The content of a composer window: identity, recipients, subject, body,
 * attached files and actions. It opens a new message, a draft, or what a
 * reload left. Loaded on demand with the editor (TipTap).
 */
export function ComposerForm(props: ComposerFormProps): ReactElement {
  const { t } = useI18n()
  const client = useJmapClient()
  const { accountId } = useJmapSession()
  const [images] = useState(() => new InlineImageStore(client, accountId))
  useEffect(() => () => images.dispose(), [images])
  const identities = useIdentities()
  const mailboxes = useMailboxes()
  const drafts = mailboxes.data?.find(mailbox => mailbox.role === 'drafts')
  const sent = mailboxes.data?.find(mailbox => mailbox.role === 'sent')
  const draftsId = drafts?.id ?? null
  const sentId = sent?.id ?? null
  const ownMailboxIds = useMemo(
    () => (draftsId === null ? null : { drafts: draftsId, sent: sentId }),
    [draftsId, sentId]
  )
  const { session } = useJmapSession()
  const { lang } = useI18n()
  const { quote } = useEditorLabels()
  const serverSettings = useServerSettings()
  const allowsRemoteContent = useRemoteContentPolicy()
  const { composerId, init } = props
  // The facade of a team mailbox writes from its address
  const teamRoot = useTeamMailboxRoot()
  const teamAddress =
    teamRoot === null
      ? null
      : (teamMailboxAddress(teamRoot)?.toLowerCase() ?? null)
  // Read once per composer: the key only says which one
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  const content = useQuery({
    queryKey: ['composer', accountId, composerId, 'content'],
    queryFn: async (): Promise<ComposerContent> => {
      const list = identities.data ?? []
      // The preferences of the user (tmail-flutter: compose, reply, forward)
      const options: SendOptions = {
        ...NO_SEND_OPTIONS,
        requestReadReceipt: isAlwaysRequestingReadReceipts(
          serverSettings.settings ?? {}
        ),
        isAnonymous: isSendingAnonymouslyAsTeam(serverSettings.settings ?? {})
      }
      const kept = props.restored ?? null
      if (kept) return restoreSnapshotContent(kept, images)
      if (init.draftId !== undefined) {
        return loadDraftContent(client, accountId, init.draftId, list, images)
      }
      if (init.editAsNewEmailId !== undefined) {
        return loadDraftContent(
          client,
          accountId,
          init.editAsNewEmailId,
          list,
          images,
          { asNew: true }
        )
      }
      if (init.templateId !== undefined) {
        return loadDraftContent(
          client,
          accountId,
          init.templateId,
          list,
          images,
          { isTemplate: true, isAnonymousByDefault: options.isAnonymous }
        )
      }
      if (init.reply !== undefined) {
        return loadReplyContent(
          client,
          accountId,
          init.reply,
          list,
          mailboxes.data ?? [],
          images,
          {
            quote,
            replyPrefix: t('composer.prefix.reply'),
            forwardPrefix: t('composer.prefix.forward')
          },
          lang,
          makeIsSelf([
            session.username,
            ...list.map(identity => identity.email)
          ]),
          allowsRemoteContent,
          options
        )
      }
      if (init.mailto !== undefined) {
        return mailtoContent(list, init.mailto, options)
      }
      return newMessageContent(list, options, teamAddress)
    },
    // The folders tell the team mailbox an answered email is in
    enabled:
      identities.data !== undefined &&
      mailboxes.data !== undefined &&
      serverSettings.isSettled,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false
  })

  // A phone has no title bar: loading and failing keep a way out
  const isPhone = useScreenSize() === 'mobile'
  const waiting = (message: ReactElement): ReactElement => (
    <>
      {isPhone ? (
        <TopActionBar
          start={
            <ActionIconButton
              label={t('composer.window.close')}
              onClick={props.onRequestClose}
              data-testid="composer-close-button"
            >
              <Icon icon={Cross} size={16} aria-hidden="true" />
            </ActionIconButton>
          }
        >
          {props.topBarActions}
        </TopActionBar>
      ) : null}
      {message}
    </>
  )

  if (
    identities.isError ||
    mailboxes.isError ||
    content.isError ||
    (mailboxes.data && !drafts)
  ) {
    return waiting(
      <Typography role="alert" className="u-p-1">
        {t('common.errorOccurred')}
      </Typography>
    )
  }
  if (!identities.data || !ownMailboxIds || !content.data) {
    return waiting(
      <Typography role="status" className="u-p-1">
        {t('common.loading')}
      </Typography>
    )
  }
  return (
    <LoadedComposerForm
      {...props}
      content={content.data}
      identities={identities.data}
      ownMailboxIds={ownMailboxIds}
      mailboxes={mailboxes.data ?? []}
      images={images}
    />
  )
}
