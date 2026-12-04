import { Template } from '@linagora/twake-icons'
import { Typography } from '@linagora/twake-mui'
import { useMemo, useState, type ReactElement } from 'react'

import {
  FilterableListbox,
  matchesFilter,
  type FilterableListboxOption
} from '@/ds/FilterableListbox/FilterableListbox'
import { PickerSheet } from '@/ds/PickerSheet/PickerSheet'
import {
  isTeamTemplates,
  teamMailboxAddress
} from '@common/features/mailbox/mailboxTree'
import type { MailboxSummary } from '@common/features/mailbox/queries'
import type { TemplateSummary } from '@common/features/templates/queries'
import { useTemplates } from '@common/features/templates/useTemplates'
import { useI18n } from '@common/i18n/useI18n'
import { useDebouncedValue } from '@common/utils/useDebouncedValue'

import { listReadableTemplatesMailboxIds } from './templatesFolder'

export interface TemplatePickerProps {
  open: boolean
  onClose: () => void
  mailboxes: readonly MailboxSummary[]
  onPick: (template: TemplateSummary) => void
  /** What the picker opens above on desktop and tablets (the "More" button) */
  anchorEl?: HTMLElement | null
}

/** Pause in the typing before the server is searched */
export const TEMPLATE_SEARCH_DELAY_MS = 300

/**
 * "Insert template": the newest templates of the Templates folders (the
 * user's and the team mailboxes they read) in a flat list, a sheet on
 * phones, a card above `anchorEl` elsewhere. Its search field filters the
 * listed ones at once and asks the server (`Email/query` with `text`) for
 * the others, so that every template can be found, not only the ones
 * listed. Picking one hands it to `onPick`; what it does with the message
 * is up to the composer.
 */
export function TemplatePicker({
  open,
  onClose,
  mailboxes,
  onPick,
  anchorEl = null
}: TemplatePickerProps): ReactElement {
  const { t } = useI18n()
  const folderIds = useMemo(
    () => listReadableTemplatesMailboxIds(mailboxes),
    [mailboxes]
  )
  const [typed, setTyped] = useState('')
  // Closed, the field empties: so does the search
  if (!open && typed !== '') setTyped('')
  const filter = typed.trim()
  const searched = useDebouncedValue(filter, TEMPLATE_SEARCH_DELAY_MS)
  const isOpen = open && folderIds.length > 0
  const recent = useTemplates(folderIds, '', isOpen)
  const found = useTemplates(folderIds, searched, isOpen && searched !== '')
  const isSearchDone =
    searched !== '' && searched === filter && !found.isPlaceholderData
  const options = useMemo((): FilterableListboxOption[] => {
    const teamOf = new Map(
      mailboxes
        .filter(isTeamTemplates)
        .map(mailbox => [mailbox.id, teamMailboxAddress(mailbox)] as const)
    )
    const toOption = (template: TemplateSummary): FilterableListboxOption => ({
      id: template.id,
      label:
        template.subject === ''
          ? t('composer.template.noSubject')
          : template.subject,
      secondary:
        [teamOf.get(template.mailboxId), template.preview]
          .filter(part => part !== undefined && part !== null && part !== '')
          .join(' · ') || null,
      icon: Template
    })
    const listed = (recent.data ?? []).map(toOption)
    if (filter === '') return listed
    // The listed ones match as the user types (a word begun too), the
    // server adds the others its search finds (in the text too)
    const matching = listed.filter(option => matchesFilter(option, filter))
    const known = new Set(matching.map(option => option.id))
    const more = isSearchDone
      ? (found.data ?? [])
          .filter(template => !known.has(template.id))
          .map(toOption)
      : []
    return [...matching, ...more]
  }, [recent.data, found.data, isSearchDone, filter, mailboxes, t])

  const handleSelect = (option: FilterableListboxOption): void => {
    const template = [...(recent.data ?? []), ...(found.data ?? [])].find(
      item => item.id === option.id
    )
    if (template) onPick(template)
  }
  const isEmpty = recent.data?.length === 0
  const isSearching =
    filter !== '' && !isSearchDone && !(found.isError && searched === filter)
  const isSearchFailed = filter !== '' && found.isError && options.length === 0

  return (
    <PickerSheet
      open={open}
      onClose={onClose}
      title={t('composer.template.pickerTitle')}
      closeLabel={t('common.close')}
      disableRestoreFocus
      anchorEl={anchorEl}
      data-testid="template-picker"
      closeButtonTestId="template-picker-close-button"
    >
      {recent.isError ? (
        <Typography role="alert" className="u-p-1">
          {t('common.errorOccurred')}
        </Typography>
      ) : recent.isPending && folderIds.length > 0 ? (
        <Typography role="status" className="u-p-1">
          {t('common.loading')}
        </Typography>
      ) : isEmpty || folderIds.length === 0 ? (
        <Typography
          role="status"
          className="u-p-1"
          data-testid="template-picker-none"
        >
          {t('composer.template.none')}
        </Typography>
      ) : (
        <FilterableListbox
          options={options}
          onSelect={handleSelect}
          filterLabel={t('composer.template.filter')}
          fieldVariant="search"
          filtering="remote"
          onFilterChange={setTyped}
          isBusy={isSearching}
          listLabel={t('composer.template.list')}
          emptyLabel={
            isSearchFailed
              ? t('common.errorOccurred')
              : t('composer.template.empty')
          }
          resultsLabel={count =>
            t('composer.template.results', { smart_count: count })
          }
          testIds={{
            input: 'template-picker-search-input',
            listbox: 'template-picker-list',
            option: 'template-picker-item',
            results: 'template-picker-results'
          }}
        />
      )}
    </PickerSheet>
  )
}
