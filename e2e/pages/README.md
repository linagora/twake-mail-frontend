# Page objects and the `data-testid` contract

The specs never hold a selector: they call the page objects of this folder, and the page
objects locate elements by `data-testid` (kebab-case, Twake convention) or, when it is
unambiguous, by accessible role and name. This file is the contract between the suite and
the app: **the app must expose these ids**. Add the id to the component when you build it,
add it here when a page object starts using it.

| Page object | Patrol robots it replaces |
|---|---|
| `LoginPage` | `login_robot.dart`, `web/web_login_robot.dart` |
| `MailboxPage` | `mailbox_folder_robot.dart`, `mailbox_menu_robot.dart`, `mailbox_navigation_robot.dart`, `mailbox_assertion_robot.dart`, `mailbox_empty_trash_robot.dart`, `thread_robot.dart`, `thread_assertion_robot.dart`, `thread_empty_trash_robot.dart` |
| `EmailPage` | `email_robot.dart`, `email_address_dialog_robot.dart` |
| `ComposerPage` | `composer_robot.dart`, `web/web_composer_robot.dart`, `identities_list_menu_robot.dart` |
| `SearchPage` | `search_robot.dart`, `search_*_robot.dart`, `web/web_search_*_robot.dart` |
| (to write) `SettingsPage` | `setting_robot.dart`, `preferences_robot.dart`, `profiles_robot.dart`, `language_robot.dart`, `identity_creator_robot.dart`, `web/web_email_rules_setting_robot.dart`, `web/web_rules_filter_creator_robot.dart` |
| (to write) `LabelModals` | `labels/*_robot.dart` |

Conventions:

- One id per *kind* of element, not per instance: rows share `mailbox-item` / `email-list-item`
  and carry what identifies them as `data-*` attributes (`data-mailbox-id`,
  `data-mailbox-role`, `data-email-id`) or as their text. No `mailbox-item-${id}`.
- State is exposed the accessible way first (`aria-current="page"` on the selected folder,
  `aria-expanded`, `aria-pressed` / `aria-checked`, `disabled`), then as `data-*` when no ARIA
  attribute fits (`data-unread="true"`). Never through a CSS class.
- Ids are derived from the Flutter keys (`lib/features/base/model/ui_keys.dart`, `Key('…')`
  used by the robots) when one exists, so that porting a scenario is a mechanical translation.
  The Flutter key is in the last column.

## Phase 0 — login, folder tree, email list, reading

### Login (basic auth)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `login-username-input` | username / email input | `login_username_input` |
| `login-password-input` | password input | `login_password_input` |
| `login-submit-button` | submit button | `loginSubmitForm` |
| `login-error` | error message (bad credentials, server unreachable) | — |
| `login-sso-button` | "Sign in with SSO" (OIDC, phase 1) | — |
| `login-privacy-policy-link` | issue #225: "Privacy policy" link under the submit button (new tab) | `PrivacyLinkWidget` |

### Application shell

| `data-testid` | Element | Flutter key |
|---|---|---|
| `twake-bar` | the platform bar of Twake Workplace (`@linagora/twake-bar`, `data-status` `public` / `waiting` / `ready`), absent inside an iframe of the Workplace; its own ids: `twake-bar-home`, `twake-bar-apps-button`, `twake-bar-user-button`, `twake-bar-logout` | `UiKeys.userAvatar`, `UiKeys.toggleAppGridButton` |
| `logout-button` | Sign out button of the platform bar while it has no account menu (no Workplace, or the Workplace refused the token) | — |
| `mobile-mailbox-menu-button` | top bar button opening the folder drawer, below 1200 px | `UiKeys.mobileMailboxMenuButton` |
| `mailbox-drawer` | the folder drawer (`role="dialog"` named "Navigation"), holding `mailbox-tree` | — |
| `mailbox-drawer-close-button` | its close button | — |
| `top-bar-folder-name` | name of the current folder in the top bar, on phones | — |
| `twake-feedback-button` | the draggable "Send feedback" button of `@linagora/twake-feedback`, only with `SENTRY_FEEDBACK_ENABLED` and the opt-in to error reporting; its menu (`twake-feedback-menu`, Shift+F10) moves it to a side | — |
| `compose-email-button` | "New message": in the sidebar on a desktop, a floating button below 1200 px; in the facade of a team mailbox, at the end of the list toolbar, a floating button below 600 px | `UiKeys.composeEmailButton` |

### Folder tree (sidebar)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `mailbox-tree` | the sidebar folder tree (`role="tree"`, named by `mailbox-tree-title`) | — |
| `mailbox-tree-title` | the "Folders" heading above the tree | — |
| `mailbox-item` | one folder row (`role="treeitem"`), with `data-mailbox-id`, `data-mailbox-role` (JMAP role, absent for personal folders), `aria-current="page"` when selected, `aria-expanded` when it has children | — (found by name in Patrol) |
| `mailbox-item-name` | the folder name inside the row | — |
| `mailbox-unread-count` | unread badge inside the row (absent when 0) | — |
| `mailbox-expand-button` | expand / collapse arrow | — |
| `mailbox-more-button` | ⋮ button shown on hover or focus (always on touch screens), named "Actions on <folder>" | `UiKeys.mailboxMoreActionButton` |
| `mailbox-context-menu` | folder actions menu (⋮, right click, menu key or Shift+F10); items `mailbox-action-<action>`: `new-subfolder`, `mark-as-read`, `empty-trash`, `empty-spam`, `move`, `rename`, `hide`, `show`, `delete` | — |
| `add-new-folder-button` | "+" new folder in the "Folders" header | `UiKeys.addNewFolderButton` |
| `mailbox-item-hidden` | "hidden" beside a hidden folder found by the folder search or listed on demand (the row has `data-hidden="true"`) | — |
| `mailbox-name-dialog` / `mailbox-name-input` / `mailbox-name-location-button` / `mailbox-name-submit-button` / `mailbox-name-cancel-button` | the dialog naming a folder to create or rename it, and where it goes | `create_new_mailbox_*` |
| `mailbox-search-button` | magnifier in the "Folders" header | `UiKeys.mailboxSearchButton` |
| `team-mailboxes-section` | "Team mailboxes" category of the Folders section and its tree, after the folders of the user; its roots, at the level of the category, show the avatar of the team mailbox (`team-mailbox-avatar`), their address on a second line and the unread emails of its folders that show an unread count (not Trash, for instance) | — |
| `team-mailbox-unavailable` / `team-mailbox-session-expired` | the facade of a team mailbox (`/embed/team-mailboxes/<id of its root>`, TwakeSpace, no sidebar: `compose-email-button` ends the list toolbar): the screen of a mailbox the user is not a member of, the screen of a silent login refused by the SSO (`-action` retries) | — |
| `mailbox-item` with `data-mailbox-role="favorite"` | the Starred virtual folder (`/starred`), after the Inbox | `favorite` folder |
| `quota-indicator` (`data-used`) + `quota-refresh-button`, `quota-text` / `quota-banner` / `storage-settings` | the storage used at the bottom of the sidebar, the banner past the warning limit, Settings > Storage | `MailboxSidebarFooter`, `QuotasBannerWidget` |
| `mailbox-action-recover-deleted-messages` / `recovery-dialog` + `recovery-deletion-select`, `recovery-reception-select`, `recovery-deletion-date-button`, `recovery-reception-date-button`, `recovery-range-dialog` (`recovery-range-start-input`, `recovery-range-end-input`, `recovery-range-cancel-button`, `recovery-range-confirm-button`), `recovery-subject-input`, `recovery-recipients-input`, `recovery-sender-input`, `recovery-cancel-button`, `recovery-restore-button`, `recovery-error` / `recovery-banner` / `recovery-open-button` | "Recover deleted messages" of the Trash menu, its progress banner and the "Open" of its toast | `recoverDeletedMessages` |
| `show-hidden-folders-button` | eye in the "Folders" header listing the hidden folders in the tree, marked hidden (`aria-pressed`), shown when some are hidden | — (Settings > Folder visibility in tmail-flutter) |

### Email list (thread view)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `email-list` | the list: a `table` named "Messages", column headers for screen readers only; each row holds one link (`[data-row-focus]`) that opens the email, the arrow keys move between rows | — |
| `email-list-item` | one row, with `data-email-id`, `data-thread-id`, `data-unread="true"` when unread, `aria-selected` when selected | `EmailTileBuilder` |
| `email-list-item-subject` | subject inside the row | — |
| `email-list-item-sender` | sender inside the row; the participants of a conversation ("Alice, Bob, Me") | — |
| `email-list-item-preview` | preview text inside the row | — |
| `email-list-item-date` | date inside the row | — |
| `unread-status-icon` | unread marker of the row | `UiKeys.unreadStatusIcon` |
| `email-list-item-star` | star toggle (`aria-pressed`) | — |
| `email-list-item-toggle-seen` | "Mark as read" / "Mark as unread", shown on row hover or focus | — |
| `email-list-item-remove` | "Move to trash" / "Delete permanently" (Trash, Spam, Drafts), shown on row hover or focus | `move_to_trash` hover action |
| `email-list-item-more` | ⋮ opening the actions menu of the row (wide list) | `more` hover action |
| `email-context-menu` | the actions menu of a row: ⋮, right click, menu key or Shift+F10; items `email-action-<action>` | — |
| `email-list-item-checkbox` | selection checkbox (Shift+click selects a range) | `UiKeys.tabletEmailSelectionAvatar` |
| `important-flag-icon` | "important" marker | `important_flag_icon` |
| `empty-thread-view` | empty folder view | `UiKeys.emptyThreadView` |
| `quick-filter-attachments` / `quick-filter-unread` / `quick-filter-starred` | items of the "Filter" menu of the list toolbar (filter the folder in place) | `attachments_filter`, `unread_filter`, `starred_filter` |
| `scroll-to-top-button` | floating "back to top" button | `ScrollToTopButtonWidget` |
| `selection-toolbar` | toolbar shown when emails are selected (a `section` named "Selection actions") | — |
| `selection-toolbar-count` / `selection-toolbar-select-all` / `selection-toolbar-select-folder` / `selection-toolbar-clear` | "N selected" (`role="status"`), select all (on a phone and a touch tablet, the "Select all" checkbox under the bar, in the place of the search; on a tablet with a mouse, a button with `aria-pressed`, tmail-flutter's ticked box; the toolbar takes the place of the bar of the mail on both; none on desktops, as tmail-flutter: "Select all" of the list toolbar), "Select all N messages in this folder", clear | — |
| `selected-email-action-<action>` | its buttons, by `EmailActionId`: `not-spam`, `move-to-trash`, `delete-permanently`, `archive`, `mark-as-read`, `mark-as-unread`, `star`, `unstar`, `move`, `mark-as-spam`; `more` on phones and tablets (menu `selection-toolbar-menu`, a sheet from the bottom edge with all the actions, as tmail-flutter) | `<action>_selected_email_button` |
| `empty-trash-banner` / `empty-trash-banner-button` | "Empty trash now" / "Delete all spam emails now" banner and its button | `empty_trash_banner`, `UiKeys.cleanMessageBannerNotVisible` |
| `mailbox-picker` / `mailbox-picker-search-input` / `mailbox-picker-list` / `mailbox-picker-item` | the folder picker ("Move To"), as tmail-flutter's destination picker: a search field (`role="combobox"`) driving one list box per block (the system folders, "Personal folders" and "Team mailboxes", folding from their header buttons); subfolders are folded (ArrowRight / ArrowLeft, or the chevron), the folder concerned has a tinted row with a check and `aria-disabled`; a search lists every matching folder | `destination_picker` |
| `new-emails-status` | live region announcing the emails pushed into the list | — |

### Reading an email

| `data-testid` | Element | Flutter key |
|---|---|---|
| `email-view` | the opened email (reading pane or full screen) | — |
| `email-view-subject` | subject | `EmailSubjectWidget` |
| `email-view-from` / `email-view-to` / `email-view-cc` / `email-view-bcc` | address lines; each address is an `email-address` button | `InformationSenderAndReceiverBuilder` |
| `email-view-date` | received date | — |
| `email-view-body` | the body, **a sandboxed iframe** (the page object enters it with `contentFrame()`) | — |
| `remote-content-banner` | "Remote images hidden", above the body when the email has remote images, backgrounds or fonts | — (web app only) |
| `twp-warnings` + `twp-warning-<index>`, `twp-warning-dismiss-<index>`, `twp-warning-not-spam-<index>`, `email-view-danger-badge` / `conversation-message-danger-badge` | The banners of the `X-TWP-Message` warnings of an email (position of the header), their dismiss and "Not spam" buttons, the red badge replacing the sender avatar | — (`TwpWarningBanner`, `UiKeys.twpWarningBannerPrefix`) |
| `remote-content-show-button` / `remote-content-always-show-button` | show them for this email / always for this sender | — |
| `email-view-back-button` | back to the list | `EmailViewBackButton` |
| `email-view-empty` | "No email selected", beside the list from 900 to 1199 px | `EmailViewEmptyWidget` |
| `attachment-item` | one attachment chip (name as text) | `AttachmentItemWidget` |
| `download-all-attachments-button` | "Download all" | `UiKeys.downloadAllAttachmentsButton` |
| `reply-email-button` / `reply-all-emails-button` / `reply-to-list-email-button` / `forward-email-button` | reply actions, under the email and under each expanded message of a conversation (group `email-reply-actions`); "Reply all" when the email reaches more than one other address, "Reply to list" with a `List-Post` | same keys, kebab-cased |
| `email-view-actions` | the actions beside the back button; also in each expanded message of a conversation (a `group` named "Actions on the message from <sender>, <date>"), with the ids below | — |
| `email-view-star-button` | star toggle (`aria-pressed`) | — |
| `email-view-action-<action>` | the main actions as buttons, not on phones: `archive`, `move-to-trash` / `delete-permanently`, `mark-as-unread`, `move`, `mark-as-spam` / `not-spam`; in a message of a conversation `mark-as-unread`, `move-to-trash` / `delete-permanently` only | — |
| `email-view-more-button` / `email-view-menu` | "more" button and its menu, holding every action | `email_detailed_more_button` |
| `email-action-<action>` | the items of every email actions menu: `reply`, `forward`, `reply-all`, `reply-to-list` (one email, not in Drafts, in tmail-flutter's order), `not-spam`, `move-to-trash`, `delete-permanently`, `archive`, `mark-as-read`, `mark-as-unread`, `star`, `unstar`, `move`, `mark-as-spam` (`label-as` later) | `markAsStarred_action`, `moveToSpam_action`, `labelAs_action`… |
| `delete-thread-button` | delete the whole thread | `delete_thread_button` |
| `email-address` / `email-address-menu` + `email-address-copy-item`, `email-address-compose-item`, `email-address-create-rule-item` | the sender of an email (reading view of one email, each expanded message of a conversation) and its menu: copy, "Compose email", "Create a rule with this email" | `copy_email_address`, `compose_email`, `quickCreatingRule` |
| `calendar-event-card` | iMIP invitation card ("Orange Bar"), a `region` named "Event: <title>", above the body (`CalendarEventCard` page object) | `CalendarEventCardWidget` |
| `calendar-event-banner` | the state badge, who did what ("… has invited you to a meeting", "… has proposed changes to the event") | — |
| `calendar-event-when` (+ `calendar-event-recurrence`) / `calendar-event-where` / `calendar-event-video` (+ `calendar-event-video-link`, `calendar-event-copy-link`) / `calendar-event-who` | the details rows | — |
| `calendar-event-description` | the description of the event, as text, after the card | `CalendarEventDetailWidget` |
| `calendar-event-people` + `calendar-event-person` / `calendar-event-see-all-attendees` | organizer and attendees, each with its answer; past six people "See all attendees (n)" / "Hide" (`aria-expanded`) | `seeAllAttendees` |
| `calendar-event-replies` + `calendar-event-reply-yes` / `-maybe` / `-no` | "Attending?" group, each answer `aria-pressed`; only "Yes" on a counter proposal | `yesEventAction`, `maybeEventAction`, `noEventAction` |
| `calendar-event-mail-to-attendees` / `calendar-event-open-in-calendar` | "Mail to attendees"; "See in your Calendar" (with `CALENDAR_SPA_URL`) | `mailToAttendees` |
| `calendar-event-not-invited` / `calendar-event-busy` | "You are not invited…", "You have another event at that same time" | — |

## Phase 2 — search (`SearchPage`)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `search-bar` | the search field of the top bar and its suggestions | `SearchInputFormWidget` |
| `search-input` | the field (`role="combobox"`, `aria-expanded`, `aria-activedescendant`) | `search_email_text_field` |
| `search-clear-button` | clears the field | — |
| `search-suggestions` | the suggestions (`role="listbox"`, groups "Recent", "Contacts", "Messages") | — |
| `search-suggestion-show-all` | "Search for "…"": every result; "Search emails", in the primary colour, when the field is empty and filters are picked | `showingResultsFor` row |
| `search-suggestion-recent` / `search-suggestion-contact` / `search-suggestion-item` | a recent search, a contact, an email | `RecentSearchItemTileWidget`, `ContactQuickSearchItem`, `EmailQuickSearchItemTileWidget` |
| `quick-search-filters` + `quick-search-filter-<filter>` (`has-attachment`, `last-7-days`, `from-me`, `starred`) | quick filters above the suggestions (`aria-pressed`) | `quick_search_filter_button_<filter>` |
| `advanced-search-button` | opens the advanced search | `UiKeys.openAdvancedSearchButton` |
| `advanced-search-dialog` | the advanced search (`role="dialog"`); fields `advanced-search-{from,to,subject,text,not-words}-input`, `advanced-search-folder-select` (a button opening the folder picker `mailbox-picker`, as tmail-flutter), `advanced-search-{date,sort}-select` (comboboxes opening a listbox), `advanced-search-date-button` (the calendar beside the date, opening the date range picker), checkboxes by label | `advanced_search_view` |
| `advanced-search-submit-button` / `advanced-search-clear-button` | Search / Clear filter | `UiKeys.advancedSearchSearchButton`, `clear_filter_button` |
| `advanced-search-cancel-button` | Cancel: closes the advanced search without searching (the only way out of the full screen dialog on a phone) | — |
| `search-page` / `search-results` | the results screen (`/search?…`) and its list pane | — |
| `search-results-title` / `search-results-back-button` | its heading (focused when it opens) and back to the mailboxes (below the desktop size in the bar, before the search field, as tmail-flutter's search view; the order of the results is then the last chip, `search-filter-sort-by`) | `search_email_back_button` |
| `search-filters-bar` | the filters above the results (`role="toolbar"`) | — |
| `search-filter-<filter>` (`folder`, `date-time`, `has-attachment`, `starred`, `unread`; `sort-by` is the order button at the end of the list toolbar, not in the row) | a filter (`aria-pressed`, or `aria-haspopup="menu"` for folder, date and order) | `<filter>_search_filter_button`, `sortBy_search_filter_button` |
| `search-filter-menu` | the menu of a filter (`menuitemradio` items) | — |
| `search-filter-removable` | a subject or excluded words filter, removed on click | — |
| `search-clear-filter-button` | "Clear filter" | `clear_filter_button` |
| `email-list-item-mailbox` | the folders of a result, in its row | `mailboxContain` |
| `empty-search-view` | no result | `UiKeys.emptySearchEmailView` |

## Phase 2 — conversations (`ConversationPage`)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `thread-setting-toggle` / `split-view-setting-toggle` / `read-receipts-setting-toggle` / `sender-priority-setting-toggle` | switches of Settings > Preferences (each holds the `switch` input) | `ValueKey(AppLocalizations().thread)`, `setting_option_switch_on` |
| `language-select` | Settings > Language | `language_drop_down_button` |
| `vacation-form` + `vacation-status`, `vacation-enable-toggle`, `vacation-start-choice` (`-now`, `-pick`), `vacation-start-date-input`, `vacation-start-time-input`, `vacation-end-choice` (`-off`, `-pick`), `vacation-end-date-input`, `vacation-end-time-input`, `vacation-subject-input`, `vacation-message-editor`, `vacation-error`, `vacation-cancel-button`, `vacation-save-button` | Settings > Vacation | `VacationView` |
| `vacation-banner` + `vacation-end-now-button`, `vacation-settings-button` | the banner of an active vacation response, over every screen | `VacationNotificationMessageWidget` |
| `folder-visibility-personal` / `folder-visibility-team` / `folder-visibility-item` (`data-mailbox-name`, `data-hidden`) + `folder-visibility-toggle` | Settings > Folder visibility | `MailboxVisibilityView` |
| `email-list-item-thread-count` | number of messages of a conversation row, "(3)" (absent for one email) | — |
| `conversation-view` | an email shown with its conversation | `ThreadDetailView` |
| `conversation-header` | its subject, labels (`label-chip`, the labels of all its emails, shown only here, once, as tmail-flutter (issue #668); × takes one off every email of the conversation) and count | `EmailSubjectWidget` of the first email |
| `conversation-subject` / `conversation-count` | its subject (`h1`) and "N messages" | — |
| `conversation-toolbar` | the actions of the conversation (back, read, star, archive…), sticky at the top of the scrolling area | — |
| `conversation` | the messages (`ol` named "Messages of the conversation") | — |
| `conversation-message` | a message (`data-expanded`) | `ThreadDetailCollapsedEmail`, `EmailView` |
| `conversation-message-toggle` | its header, a button (`aria-expanded`); ArrowUp / ArrowDown / Home / End move between them | — |
| `conversation-message-from` / `conversation-message-preview` / `conversation-message-unread` | in the header: sender name, preview (collapsed), unread marker | — |
| `conversation-message-sender` / `conversation-message-to` / `conversation-message-cc` / `conversation-message-bcc` | in an expanded message: "From:" with the address menu (`email-address`), recipients; then its actions (`email-view-actions`); no label chips (they are in `conversation-header`, issue #668) | `EmailView` of the thread detail |
| `conversation-toggle-seen` / `conversation-toggle-star` | mark the conversation read or unread, star or unstar it (`aria-pressed`) | `thread_detail_app_bar` buttons |
| `email-view-back-button` / `email-view-body` | back to the list, the body of an expanded message | same ids as the reading view |
| `conversation-message-draft` | the "Draft" marker of a draft of the conversation | — |
| `conversation-draft-actions`, `conversation-draft-edit-button` / `conversation-draft-delete-button` | under an expanded draft, instead of the answers: edit it in the composer, delete it | — (tmail-flutter opens drafts in the composer) |

## Later phases (planned, used by `ComposerPage` already)

| `data-testid` | Element | Flutter key |
|---|---|---|
| `composer` | a composer window (`role="dialog"` named by its subject; `data-mode`: `normal`, `minimized`, `fullscreen`), the newest first; `composer-dock` holds them | — |
| `composer-minimize-button` / `composer-fullscreen-button` | minimize (then "Show"), full screen (then "Exit fullscreen"), desktop only; minimized, the title comes first, then show, full screen and close | `minimize`, `fullscreen` buttons of `desktop_app_bar_composer_widget` |
| `composer-overflow-button` / `composer-overflow-menu` / `composer-overflow-item` | "+N messages", the composers left out for lack of room (at the start of the dock, or in the title bar of the composer filling the screen), its menu and its items | — (web app only) |
| `composer-recipients-summary` | the recipient fields folded into one line (focus on the subject or the body), unfolds them | `RecipientsCollapsedComposerWidget` |
| `composer-to-suggestions` (… `-cc-`, `-bcc-`, `-reply-to-`) | the contact suggestions of a field (`role="listbox"`) | — |
| `composer-to-input` / `composer-cc-input` / `composer-bcc-input` / `composer-reply-to-input` | recipient inputs | `prefix_to_recipient_composer_widget`… |
| `composer-to-field` (… `-cc-`, `-bcc-`, `-reply-to-`) + `recipient-chip` | recipient chips of a field | — |
| `composer-show-cc-button` / `composer-show-bcc-button` / `composer-show-reply-to-button` | reveal hidden fields, on the To line (a phone: one chevron; `composer-show-reply-to-item` is the Reply to item of the More menu, desktop and tablet) | `prefix_cc_recipient_expand_button`… |
| `composer-subject-input` | subject | — |
| `composer-editor` | rich text editor (contenteditable) | `mobile_editor` |
| `rich-text-<item>-button` (`undo`, `redo`, `bold`, `italic`, `underline`, `strike`, `color`, `size`, `align`, `bullet-list`, `ordered-list`, `blockquote`, `link`, `image`, `clear-formatting`) | buttons of the formatting toolbar (Alt+F10) | — |
| `link-dialog-text-input` / `link-dialog-url-input` / `link-dialog-apply-button` | the insert link dialog (Ctrl+K) | — |
| `rich-text-image-toolbar` + `rich-text-image-<item>-button` (`small`, `medium`, `large`, `original`, `smaller`, `larger`, `remove`) | toolbar of the selected image (arrows select it, Enter opens it) | — |
| `composer-send-button` | send | `UiKeys.sendEmailButton` |
| `composer-close-button` | close (saves a draft when dirty) | `UiKeys.closeComposerButton` |
| `composer-more-button` + `composer-save-draft-item` (phones only), `composer-save-template-item`, `composer-read-receipt-item`, `composer-mark-important-item` | more menu (`…`): in the footer on a desktop and a tablet, after the insertions, in the top bar on a phone | `UiKeys.composerMoreButton`, `save_as_draft_popup_item`, `saveAsTemplatePopupItem`, `read_receipt_popup_item`, `mark_as_important_popup_item` |
| `composer-attach-file-button` / `composer-file-input` | "Attach file" and its hidden file input | `attach_file` |
| `composer-drive-button` | "Attach from Drive" (`TDRIVE_ENABLED`, signed in to the Workplace, with Drive) | `attachFromDrive` |
| `composer-scribe-button` + `composer-scribe-menu` (`composer-scribe-actions`: `ai-scribe-category` with `data-category`, its `ai-scribe-submenu` of `ai-scribe-action` with `data-action`; `composer-scribe-task` the "Help me write" prompt, `composer-scribe-task-send`) | the AI assistant (with `com:linagora:params:jmap:aibot`) and what it opens above its button, as tmail-flutter: the menu of categories (alone "Help me write" when nothing is written) | `AiAssistantButton`, `AiScribeContextMenu`, `AIScribeBar` |
| `composer-scribe-dialog` + `ai-scribe-suggestion-loading`, `-result`, `-error`, `-copy`, `-retry`, `-improve` (with `composer-scribe-improve-menu`), `-replace`, `-insert`, `-close` | the answer of the assistant, a card above its button | `AiScribeSuggestionWidget` |
| `drive-picker-dialog` + `drive-picker-frame`, `drive-picker-skeleton`, `drive-picker-retry-button` | the Twake Drive picker: dialog "Twake Drive", the box of its iframe, the skeleton over it until the picker is ready, "Retry" after a failure | `DriveIntentWebViewModal` |
| `drive-upload-dialog` | "Attaching file": files over the size limit of the server going to Twake Drive as links, each with its progress and cancel, and "Cancel" | `DriveOversizeUploadDialogView` |
| `composer-attachments` + `composer-attachment-item` (`data-status`: `uploading`, `done`, `failed`) + `composer-attachment-remove-button` | the attached files (a list named "Attachments (n)"), each removed (or its upload cancelled) by its button | `AttachmentItemComposerWidget` |
| `composer-drop-zone` | the composer, where dropped files are attached | `dropFileHereToAttachThem` |
| `composer-save-status` | what the autosave did ("Saving…", "Draft saved", "Draft not saved"), a `status` | — |
| `composer-send-error` | why the server refused the message (`role="alert"`) | — |
| `composer-delete-draft-button` / `composer-discard-draft-button` | delete the draft and close; "Discard" of the "Draft saved" toast after a close | `discard` |
| `composer-identity-select` | From identity picker, shown with more than one identity | `identities_list_menu_robot` |
| `confirm-dialog-alternative-button` | the third button of a choice (`useChoose`), e.g. "Discard changes" when closing a modified message | — |
| `settings-menu-<section>` (`profiles`, `preferences`, `keyboard-shortcuts`, later `email-rules`, `language-region`…) | settings navigation: the sidebar on a desktop, the list of sections below | `setting_preferences`, `setting_profiles`, `setting_email_rules`, `setting_language_region` |
| `settings-sidebar` / `settings-nav` / `settings-section-list` | the settings column (desktop), its navigation, the list of the sections (phones and tablets) | `setting_menu` |
| `settings-back-button` / `settings-section-back-button` | back to the mail; back from a section to the list (below the desktop size) | `back_to_dashboard_button` |
| `settings-section-<section>` | the section opened (its heading is the `h1` of the page) | — |
| `create-new-identity-button` / `identity-list` / `identity-item` (`data-identity-name`, `data-default`) + `identity-item-name`, `identity-item-signature` (the signature as written, under the row), `identity-default-radio` (the default one: no badge, as tmail-flutter), `identity-edit-button`, `identity-delete-button` | Settings > Profiles | `create_new_identity_button`, `IdentityListTileBuilder` |
| `identity-form-dialog` + `identity-name-input`, `identity-email-select`, `identity-reply-to-input`, `identity-bcc-input`, `identity-signature-editor`, `identity-default-checkbox`, `identity-cancel-button`, `save-identity-button`, `identity-form-error` | the identity creator | `IdentityCreatorView`, `save_identity_button` |
| `add-rule-button` / `email-rule-list` / `email-rule-item` (`data-rule-name`) + `email-rule-name`, `email-rule-edit-button`, `email-rule-delete-button` / `email-rules-empty` | Settings > Email rules | `addARule`, `editEmailRuleButton_<name>` |
| `rule-form-dialog` + `rule-name-input`, `rule-combiner-select`, `rule-condition` (group "Condition N": `rule-condition-field-select`, `rule-condition-comparator-select`, `rule-condition-value-input`, `rule-condition-remove-button`), `rule-add-condition-button`, `rule-action` (group "Action N": `rule-action-select`, `rule-action-folder-button`, `rule-action-forward-input` and `rule-action-forward-keep-copy-checkbox` for "Forward to", `rule-action-remove-button`), `rule-add-action-button`, `rule-form-error`, `rule-cancel-button`, `create-rule-button` | the rule creator | `RuleFilterCreatorView`, `UiKeys.createRuleButton`, `UiKeys.addActionButton` |
| `forward-input` / `forward-add-button` / `forward-list` / `forward-item` (`data-email`) + `forward-remove-button` / `forward-local-copy-toggle` / `forward-warning-banner` | Settings > Forwarding | `forward_*` |
| `labels-section` / `label-item` (`data-label-name`) + `label-item-menu-button`, `label-item-menu` (`label-edit-item`, `label-delete-item`) / `add-new-label-button` | the labels of the sidebar | `UiKeys.addNewLabelButton`, `label_action_type_context_menu` |
| `label-modal` + `label-name-input`, `label-description-input`, `label-color-picker`, `label-cancel-button`, `label-save-button` | create or edit a label | `create_new_label_modal`, `edit_label_modal`, `label_name_input_field`, `save_label_button_action` |
| `choose-label-modal` + `choose-label-list`, `choose-label-item`, `choose-label-empty`, `choose-label-create-button`, `choose-label-apply-button`, `choose-label-cancel-button` | "Label as" (`email-action-label-as` in the email menus) | `add_label_to_email_modal`, `ChooseLabelModal`, `NoLabelYetWidget` |
| `label-page` (`data-label-id`) / `label-chips` + `label-chip`, `label-chip-more` | the emails of a label; the labels of an email (list rows: inline, before the subject; with a × elsewhere) | `LabelWidget` |
| `advanced-search-label-select` | the label of the advanced search (a combobox opening a listbox) | `UiKeys.advancedSearchLabelDropDown` |
| `confirm-dialog` / `confirm-dialog-confirm-button` / `confirm-dialog-cancel-button` | confirmation dialogs (the focus starts on Cancel) | `confirm_dialog_action` |
| `toast` | the toast shown (`data-severity`); its message is announced by live regions always in the page (`role="status"`, `role="alert"` for errors) | — |
| `toast-undo-button` / `toast-retry-button` / `toast-close-button` | its action ("Undo" after an action, "Retry" after a failure) and close | — |
| `shortcuts-dialog` / `shortcuts-enabled-switch` | keyboard shortcuts list (`?`), the switch turning them off; its cross is twake-mui's: `getByRole('button', { name: 'Close' })` | `keyboardShortcuts` setting |
| `email-list-item-avatar` | the gradient avatar of the sender, its first letter (decorative, `aria-hidden`), in a list row: 20 px on a desktop, 40 px on a compact row | — |
| `search-row` / `settings-button` | desktop only: the row at the top of the page, level with the compose button, holding the search (`search-bar`) and, at its far end, the settings button (behind `account-menu-button` instead without the platform of Twake Workplace; below the desktop size the search and `settings-button` are in `top-bar`) | `manage_account` item |
| `list-toolbar` | the toolbar above the list while nothing is selected (a `section` named "List actions"); it becomes `selection-toolbar` once rows are selected | — |
| `mailbox-item-address` / `folder-visibility-address` | the address of a team mailbox, beside the name of its root (sidebar, Settings > Folder visibility) | — |
| `mailbox-search-button` (implemented) | the magnifier opens the folder search in place of the "Folders" header, the folders and the labels; Back or Escape closes it and focuses it again | `UiKeys.mailboxSearchButton` |
| `mailbox-search` / `mailbox-search-input` / `mailbox-search-clear-button` | the folder search panel (`role="search"`), its field (focused on open) and its clear button | `SearchMailboxView` |
| `mailbox-search-status` / `mailbox-search-results` | the count of folders found announced (`role="status"`), or "No folder matches your search"; the results, `mailbox-item` rows with the path under the name (a team root keeps its address beside it), hidden folders included (`data-hidden`) | `MailboxSearchedItemBuilder` |
| `mailbox-search-visibility-link` | link to Settings > Folder visibility, at the end of the search panel | — (Settings menu in tmail-flutter) |
| `list-refresh-button` / `list-refresh-spinner` | refresh (the spinner replaces the button while it runs) | `refresh_all_mailbox_and_email_button` |
| `list-select-all-button` | "Select all", named "Select all messages of this page" (hidden for an empty list; icon alone on phones) | — |
| `list-filter-button` / `list-filter-menu` / `list-filter-clear-button` | the "Filter" dropdown (shows the active filter, hidden in an empty Trash or Spam and in search results, where `search-filters-bar` sits above the list, under the search; desktop only, below it the search field has the filters), its menu (`menuitemradio`, items `quick-filter-*`: they filter the folder in place) and the button clearing the filter | `FilterMessageButton` |
| `recover-deleted-messages-button` | personal Trash, when the server keeps deleted messages: opens the recovery | `recover_deleted_messages_button` |
| `help-button` | top bar, when the server gives a support contact (`com:linagora:params:jmap:contact:support`): a link, or a message to the support address. Under the Workplace bar: in that bar on a desktop, in the bar of the mail on a tablet and a phone | `icHelp` button |
| `composer-show-from-button` | "From" on the To line (only with several identities): opens the From line holding `composer-identity-select`; a draft, an answer or a template with an identity of its own opens it already | `prefix_from_recipient_from_button` |
| `composer-hide-cc-button` / `composer-hide-bcc-button` / `composer-hide-reply-to-button` | the close button at the end of the line of an optional field: hides it and empties it, the focus goes back to To | `prefix_*_recipient_delete_button` |
| `composer-formatting-button` | footer, first button: shows or hides the formatting toolbar (`aria-pressed`, shown by default) | — |
| `rich-text-link-button` / `rich-text-image-button` | the link and image buttons moved from the formatting toolbar to the footer of the composer (same ids; the vacation editor keeps them in its toolbar) | `insertLinkButton`, `insertImageButton` |
| `error-reporting-setting-toggle` | switch of Settings > Preferences, "Send error reports", shown when error reporting is configured and the server keeps the setting (holds the `switch` input) | `errorReporting` option (`sentry-reporting`) |
| `action-required-tag` | the "Action required" tag of an email, with a × on the line of the subject of the opened email, under the header of a message of a conversation | `ActionRequiredTag`, `EmailActionRequiredTag` |
| `ai-scribe-setting-toggle`, `ai-label-categorization-setting-toggle` | the AI options of Settings > Preferences | `PreferencesSettings` |
| `composer-scribe-selection-button` | the assistant button under the selected text (a white disc, a blue sparkle) | `InlineAiAssistButton` |
| `email-list-item-open-in-new-tab` | hover action opening the email in a tab of its own (not on drafts and templates) | `open in new` hover action |
| `email-list-item-move` | hover action asking for a folder, then moving the email | `move_to_mailbox` hover action |
| `attachment-item` (chip) + `attachment-item-open` / `attachment-item-download` | an attachment chip of tmail-flutter (260 x 36 px), its main button (preview, or download when the type has no preview) and its download button at its end; `attachment-list` holds the header and the chips | `AttachmentItemWidget` |
| `attachment-item-save` (`data-status`: `idle`, `saving`, `saved`) + `save-all-attachments-to-drive-button` | "Save to my Drive" of an attachment chip, before its download button ("See in Drive" once saved), and "Save all to Drive" in the header of the attachments; shown when the mail server gives download tokens and Twake Drive is installed | `AttachmentItemWidget` |
| `save-to-drive-organize-button` | "Organize" in the toast that says the files were saved to Drive | toast action |
| `drive-move-dialog` + `drive-move-frame`, `drive-move-skeleton`, `drive-move-retry-button` | the MOVE intent of Twake Drive that "Organize" opens: dialog "Twake Drive", the box of its iframe, the skeleton until it is ready, "Retry" after a failure | `DriveIntentWebViewModal` |
| `attachment-show-more` / `attachment-show-less` | "Show +N more" after the chips that fit on one row (three on a phone) and "Hide N" once expanded | `showMoreAttachmentButton`, `hideAttachmentButton` |
| `attachment-preview` (+ `-close`, `-download`) | the full-screen dialog previewing an attachment, named after the file; `attachment-preview-image` / `-text` / `-html` / `-eml` / `-error` / `-too-large` its content, `pdf-preview` the PDF canvases | `PDFViewer`, `HtmlAttachmentPreviewer`, `TwakeImagePreviewer` |
| `attachment-preview` (+ `-close`, `-download`) | the full-screen dialog previewing an attachment, named after the file; `attachment-preview-image` / `-text` / `-html` / `-eml` / `-error` its content, `pdf-preview` the PDF canvases | `PDFViewer`, `HtmlAttachmentPreviewer`, `TwakeImagePreviewer` |
| `spam-report-banner` / `spam-report-banner-view` / `spam-report-banner-dismiss` | the unread spam reminder above the lists, its "View" and close buttons | `ReportMessageBanner` |
| `spam-report-setting-toggle` / `drive-attachment-setting-toggle` | Settings → Preferences: spam report, Drive button of the composer | `SpamReportPreferenceOption`, `DriveAttachmentPreferenceOption` |
| `accessibility-setting-toggle` | Settings → Preferences: thick outline on the keyboard focus (not in tmail-flutter) | — |
| `email-view-action-print` | toolbar button "Print all" of an open email (not on phones, not for a message of a conversation) | `icPrinter` button (`printAll`) |
| `email-action-print` / `email-action-download-eml` / `email-action-edit-as-new` / `email-action-unsubscribe` / `email-action-create-rule` | items of the "More" menu of an open email (`create-rule`, "Create a rule with this email", opens the rule creator filled with the sender, when the server has rules); `edit-as-new` is also in the menu of a list row (not in Drafts nor Templates) | `printAll_action`, `downloadMessageAsEML_action`, `editAsNewEmail_action`, `unsubscribe_action`, `createRule_action` |
| `email-unsubscribe-link` | "Unsubscribe" link after the sender of an email (or message of a conversation) with a usable `List-Unsubscribe` link, not yet unsubscribed; not on phones | `unsubscribe` text button |
| `email-unsubscribed-banner` | note "You unsubscribe from <sender>" on an email with the `$unsubscribe` keyword | `MailUnsubscribedBanner` |
| `print-frame` | the invisible `iframe` "Print all" prints through; it goes away once printed | — |
| `quota-banner-upgrade-link` / `quota-upgrade-link` / `storage-upgrade-button` / `composer-upgrade-link` | the link to the paywall (new tab), only on the Twake platform with the SaaS capability: in the quota banner, the sidebar footer, Settings > Storage, the composer send error | `quotaBannerWarningSubtitleWithPremium` link, `LinagoraSidebarUpsellButton`, `UpgradeStorageWidget`, over-quota dialog |
| `sidebar-footer` / `sidebar-version` | the foot of the sidebar (storage + version) and its "version x.y.z" line | `MailboxSidebarFooter`, `ApplicationVersionWidget` |
| `mailbox-action-open-in-new-tab` / `mailbox-action-create-filter` / `mailbox-action-move-content` | items of the folder menu: a link opening the folder in a new tab, the rule creator moving to the folder, the move of every email to another folder (picker `mailbox-picker`, then the toast with Undo) | `MailboxActions.openInNewTab`, `createFilter`, `moveFolderContent` |
| `folders-section-toggle` / `personal-folders-section-toggle` / `team-mailboxes-section-toggle` | the title of a sidebar section (Folders), or of a category in it (Personal folders, Team mailboxes), a button (`aria-expanded`, `aria-controls`) that collapses it; the Labels do not fold, as in tmail-flutter | `MailboxCategoriesExpandMode` |
| `mailbox-total-count` | the number of emails of the Drafts, in place of the unread count | `allowedToDisplayCountOfTotalEmails` |
| `rich-text-text-style-button` / `rich-text-font-button` / `rich-text-highlight-button` / `rich-text-lists-button` | batch E1: formatting toolbar buttons "Aa" (paragraph, headings, quote, code), font, highlight colour, lists and indentation; menus except the highlight popover | `RichTextStyleType.headerStyle`, `fontName`, `textBackgroundColor`, `orderList` |
| `rich-text-color-menu` / `rich-text-highlight-menu` | the colour popovers (`dialog`, a radio group of swatches, "Reset to default"/"No highlight" button, a free colour input) | `ColorDialogPicker` |
| `rich-text-bullet-list-button` / `rich-text-ordered-list-button` / `rich-text-indent-button` / `rich-text-outdent-button` / `rich-text-blockquote-button` | correction of the earlier rows: they are items of the "Lists and indentation" menu (`rich-text-blockquote-button` an item of the "Text style" menu), no longer toolbar buttons; open the menu first (`ComposerPage.chooseFromMenu`) | `OrderListType`, `ParagraphType.indent`/`outdent`, `HeaderStyleType.blockquote` |
| `composer-emoji-button` / `composer-emoji-picker` (+ `-search`, `-tab-<group>`) | footer emoji button (not on phones) and its popover (`dialog` named "Emoji"); `composer-emoji-item` is its More menu item, desktop and tablet | — (tmail-flutter has no emoji picker) |
| `composer-delete-draft-item` | on phones the delete button moves into the "More" menu (`composer-delete-draft-button` stays on tablets and desktops) | `delete_draft_button` |
| `composer-attachments-toggle` | the "Show less" / "Show more (+N)" button folding the attached files (`aria-expanded`) | `showMoreAttachmentButton`, `MobileAttachmentComposerWidget` |
| `composer-attachment-retry-button` | "Retry <file>" of a failed upload | none (new) |
| `composer-upload-popup` (+ `-item`, `-remove-button`, `-retry-button`, `-close-button`) | the "Uploading N files" popup listing the uploads when there are more than nine, on a desktop or tablet | none (Figma) |
| `composer-show-more-fields-button` | on a phone, the chevron of the To line showing From, Cc, Bcc and Reply to together | `_buildExpandButton` of `RecipientComposerWidget` |
| `email-view-previous-button` / `email-view-next-button` | batch D1: the email above / below in the folder, in the toolbar of an open email or conversation (disabled when there is none, same moves as `k` / `j`) | — |
| `email-view-back-button` | batch D1: now says the folder ("Inbox", accessible name "Back to Inbox"), "Back" outside a folder | `EmailViewBackButton` |
| `email-view-action-reply` / `email-view-action-move` / `email-view-action-archive` / `email-view-action-move-to-trash` / `email-view-action-delete-permanently` | batch D1, replaces the older row of `email-view-action-<action>`: the five icon buttons of the header of an open email are reply, move, star (`email-view-star-button`), delete and "More"; a message of a conversation shows, as tmail-flutter, reply, move, star, delete and "More" on desktops, reply and "More" below the desktop size (star in "More"). A message not expanded has `email-view-action-reply` alone, in `conversation-message-row-actions`. Everything else (mark as unread, spam, print, download as EML…) is in the menu (`email-view-more-button`, `email-action-<action>`): `email-view-action-print` is gone, `EmailPage.print()` opens the menu | — |
| `email-view-recipients-toggle` | batch D1: the chevron after the last recipient line of an open email, showing the addresses (`aria-expanded`) | — |
| `conversation-more-button` / `conversation-menu` | batch D1: the "More" button of the toolbar of a conversation and its menu; the items `conversation-toggle-seen`, `conversation-toggle-star`, `conversation-archive`, `conversation-move-to-trash`, `conversation-mark-as-spam` are now its menu items (`ConversationPage.runToolbarAction`), no longer buttons | `thread_detail_app_bar` |
| `reply-email-button` / `reply-all-emails-button` / `reply-to-list-email-button` / `forward-email-button` | batch D1: one bar at the bottom of an open email or conversation (Reply all, Reply, Reply to list, Forward; a conversation answers its latest message that is not a draft), no longer under each expanded message | same keys |
| `conversation-message-sender` | batch D1: in an expanded message, the address alone (`<address>`) as the button of its address menu, with Unsubscribe, under the name of the header | `EmailView` of the thread detail |
| `mailbox-folders-tree` | the folders of the user, under the "Folders" title (`role="tree"`, named by `mailbox-tree-title`); `mailbox-tree` is now the system folders (Inbox to Archive, Starred, Action required), named "Mailboxes", and the title only folds `mailbox-folders-tree` | `MailboxCategories.personalFolders` |
| `mailbox-clean-button` | the "Clean" text button of the Spam row (with emails), described by "Delete all spam emails" | `clean` |
| `search-filter-labels` / `search-filter-from` / `search-filter-to` / `search-filter-not-include-events` | the "All labels" menu chip (only when labels are available), the "From" and "To" chips (they open `search-contact-picker`; once senders or recipients are chosen, the chip names them: `From: a@x.org, b@x.org`), and the "Don't include events" toggle (`aria-pressed`) of the filters above the results | `labels_search_filter_button`, `from_search_filter_button`, `to_search_filter_button`, `events_search_filter_button` |
| `composer-top-bar` | batch E5: on a phone, the 56 px bar of the composer (no title bar, no footer): `composer-close-button`, then `composer-formatting-button` ("Aa", `aria-pressed`, the formatting toolbar is hidden until it is pressed), `composer-attach-file-button`, `rich-text-image-button`, `composer-drive-button` (Drive configured), `composer-send-button` (round), `composer-more-button` ("⋯") | `MobileResponsiveAppBarComposerWidget` |
| `composer-link-item` | batch E5: "Insert link" in the More menu of a phone (the bar has no room for the link button, which stays in the footer elsewhere); the delete is `composer-delete-draft-item` there | `MobileResponsiveAppBarComposerWidget` (popup items) |
| `composer-insert-template-item` | issue #54: "Insert template" in the More menu (every width), between "Save as draft" and "Save as template"; `ComposerPage.openTemplatePicker()` | — (tmail-flutter has no template picker) |
| `template-picker` | issue #54: the picker of "Insert template", `role="dialog"` named "Insert a template" (a centred dialog, a sheet from the bottom on a phone), with `template-picker-close-button`, the filter field `template-picker-search-input` (`role="combobox"`, "Search templates"), the list `template-picker-list` (`role="listbox"`) of `template-picker-item` options (the subject, then the team address and the preview while filtering), `template-picker-results` (live region, "N templates found", filled once the filter changes) and `template-picker-none` when there is no template. Asking whether to insert or replace uses `confirm-dialog` | — |
| `email-address` / `email-address-card` + `email-address-compose-item`, `email-address-create-rule-item`, `contact-card-actions` (the card is twake-mui's `ContactCard`: its close and copy buttons are found by their names "Close" and "Copy email", the name and the address by their text) | batch D5: each address of a header (the sender, To, Cc, Bcc, of an email and of an expanded message) opens its contact card, a named dialog next to it: avatar, name, address with a copy button, then "Compose email" and "Create a rule with this email" (with filtering rules). `email-address-menu` and `email-address-copy-item` are gone (copy is the "Copy email" button). The page object has `EmailPage.addressCard` and `EmailPage.addressButton(line, name)` | `EmailAddressDialogBuilder`, `EmailAddressBottomSheetBuilder`, `copy_email_address`, `compose_email`, `quickCreatingRule` |
| `label-chips` / `label-chip` / `label-chip-more` | batch D5: in a list row, the first label then "+N" (its tooltip and the accessible name of the list name the hidden labels); on a phone and a tablet they end the preview line | `LabelTagListWidget` |
| `treeitem` rows of the folder trees | issue #102: a row of a folder tree (`mailbox-item`, `role="treeitem"`) holds the keyboard focus, not its link (`tabindex="-1"`, for the pointer; a click on it hands the focus to the row). A tree is one tab stop (`tabindex="0"` on one row, `-1` on the others, and on the links and buttons of the other rows); Tab then goes to the expand arrow and the menu button of that row. `MailboxPage.focusFolder(ref)`, `expectFolderFocused(ref)`, `focusedFolderName()` and `treeTabStops(tree)` drive and check it; `folder(ref).getByRole('link')` is still the way to click a folder with the pointer. The name of the row is the one of its link (`aria-labelledby`) | — |
| `rich-text-image-alt-input` / `composer-save-announcement` | batch E8: the "Alternative text" field of the image toolbar (`ComposerPage.imageAltInput`; Enter writes it, Escape cancels, empty means `alt=""`; an image inserted starts empty) and the live region (`role="status"`, visually hidden) that says an autosave ("Draft saved", "Draft not saved"). `composer-save-status` is now plain text, no live region: a save asked for is said by its toast only. `ComposerPage.selectLastImage()` selects the image before the caret. The chips of a recipient field announce their addition in the `role="status"` of the field ("alice@example.com added", "N recipients added"), and a field with many chips scrolls inside 3 rows | — |
| `label-color-picker` / `label-color-picker-popover` / `label-color-hex-input` | issue #59, #794: in the label modal, the icon button beside the name (`aria-haspopup="dialog"`, `aria-expanded`, named "Label color: <colour>") opens a popover whose `radiogroup` holds "No color", the palette and "Custom color (hexadecimal)" last (the arrows move the choice and keep it open; a click, Enter or Space picks and closes; Escape closes; the focus goes back to the button); a colour out of the palette opens the hexadecimal field (`aria-invalid` and a `role="alert"` message when it is not `#RRGGBB`; `#RGB` and no `#` are read). "No color" is only offered at creation and to a label without colour (the backend refuses `color: null`). `LabelModals.openColors()`, `colorOption(name)`, `noColorOption`, `customColorOption`, `customColorHexInput` and `chooseCustomColor(hex)` drive them | `ColorPickerModal` (`create_new_label_modal.dart`) |
| `email-list-loading` / `mailbox-tree-loading` / `email-view-loading` | batch D8: the skeletons of the email list (and of the search results), of the system folders and of an open email or conversation while they load: `aria-busy="true"`, their shapes `aria-hidden`. Rows of the list skeleton are the `tbody tr` of `email-list-loading`; the open email keeps its real toolbar (`conversation-toolbar`, `email-view-back-button`). `LoadingPage` has them, the `box` of an element, `expectSameBox` and the layout shift; `support/jmapGate.ts` (`holdJmapMethods`) holds the JMAP requests of given methods to look at them | — |
| `loading-announcement` | batch D8: the one polite live region of the page (`role="status"`, visually hidden) that says "Loading" while at least one skeleton shows, empty otherwise | — |
| `offline-banner` / `network-announcement` | batch D8: the red banner "No internet connection" with its "Dismiss" button (hides it for the session), shown while the browser is offline (`navigator.onLine`), and the polite live region (`role="status"`, visually hidden) saying "No internet connection", then "Back online" once | `NetworkConnectionController`, `no_internet_connection` |
| `skip-to-content` | issue #228: the skip link, first Tab stop of the signed-in pages, visible only while focused ("Skip to main content"); following it focuses `main-content` (`tabIndex="-1"`), which also takes the focus after a navigation that left it on `<body>` (signing in) | — |
| `compose-intent` / `intent-error-<reason>` | the `/intents` page (cozy-stack intent `CREATE io.cozy.mails`, `docs/cozy-intents.md`): the composer alone filling the frame, its title then `composer-close-button` (on a phone, the `composer-top-bar` of the form); and why an intent cannot be served, `intent-error-unavailable`, `-forbidden`, `-failed`, `-session-expired`, `-unsupported`, `-invalid-data`, `-untrusted-frame` (a page the cozy-stack does not allow frames the client app) | — |
| `email-list-item-answered` | answered or forwarded state icon of a wide row (named "Replied message", "Forwarded message"…) | `buildIconAnsweredOrForwarded` |
| `folder-action-progress-banner` / `folder-action-progress-bar` / `folder-action-progress-status` | issue #319: while every email of a folder is marked read or the Trash / Spam is emptied, the thin progress bar above the list (`role="progressbar"`, `aria-valuenow` in % once the total is known, none while `Mailbox/clear` runs) and the polite live region saying the action started; the long folder actions are disabled meanwhile | `MarkMailboxAsReadLoadingBanner` |
| `folder-visibility-folders-toggle` / `folder-visibility-folders` / `folder-visibility-always-visible` | Settings > Folder visibility: the "Folders" heading folding the personal folders and the team mailboxes; the list of the user's own folders under their folding "Personal folders" heading; the locked "Always visible" of a system folder | `MailboxVisibilityFoldersBarWidget` |
| `folder-visibility-expand-button` | Settings > Folder visibility: expands or collapses the subfolders of a folder | `MailboxExpandButton` |
| `composer-save-draft-button` | "Save as draft" icon button beside "Delete" in the bottom bar of the composer (not on phones, where it is `composer-save-draft-item`) | `UiKeys.saveDraftButton` |
| `login-password-toggle` | "Show password" / "Hide password" button of the password field of the basic login, as tmail-flutter's eye | — |
| `settings-sign-out-button` | "Sign out" at the end of the settings menu of a desktop, after a divider, as tmail-flutter | `AccountMenuItem.signOut` |
| `create-first-rule-button` | "Create your first rule" of the empty Email rules, the only button creating a rule then; `add-rule-button` ("Add a rule") is beside the title once rules exist. `SettingsPage.addRuleButton` finds either | `createMyFirstRule` |
| `composer-sending-dialog` | "Sending message" modal dialog while a message is built ("Creating message...") then sent ("Sending message..."), as tmail-flutter; the Send button keeps its label | `SendingMessageDialogView` |
| `shortcuts-categories` | the tabs of the keyboard shortcuts (Settings and the `?` dialog), as tmail-flutter: "Navigation & Closing", "Reading & Replying", "Message Management & Selection" | `ShortcutCategory` |
| `email-link-tooltip` | the address of the link of the body under the pointer or holding the focus, in a black tooltip under it (decorative, `aria-hidden`), as tmail-flutter | `IframeTooltipOverlay` |
| `drawer-header` | the top of the folder drawer below the desktop size: the logotype, and without the platform of Twake Workplace (status `public`) the `help-button`, `settings-button` and `logout-button`, as tmail-flutter's drawer (the bar of the mail then has the filter alone) | — |
| `email-list-item-checkbox` (compact rows) | below the desktop size, the 48 px avatar of the row is its selection checkbox (`role="checkbox"`, a blue disc with a check once selected), as tmail-flutter; the compact rows have no star nor read toggle, the selection toolbar has them | — |
| `recipient-card` + `recipient-card-edit-button`, `recipient-card-create-rule-button` | the card a recipient tag of the composer opens on a click or Enter (a `dialog` named by the recipient, next to the tag, closed by its "Close" button): copy the address, "Edit email" (the tag back into the input; F2 or a double click on the tag does it directly), "Create a rule" (with filtering rules) | `EditRecipientsView` (`DesktopEditRecipientsView`) |
| `account-menu-button` | without the platform of Twake Workplace, on a desktop: the initial of the user at the end of tmail-flutter's bar, opening its address (copy button) and the entries `settings-button` ("Manage account") and `logout-button` ("Sign out"); `support/accountMenu.ts` opens it when it is there | `ProfileSettingIcon` |
| `composer-inline-image-progress` | the 2 px bar at the top of the body of the composer while images go inline (button or drop), as tmail-flutter (`InsertImageLoadingBarWidget`) | — |
| `settings-contact-support` | "Contact support" in the menu of the settings, above "Sign out", when the server names a support (`com:linagora:params:jmap:contact:support`): a `mailto:` link to its address, else its page in a new tab, as tmail-flutter | `AccountMenuItem.contactSupport` |
| `email-rule-more-button` / `email-rule-menu` | on a phone, "More" of a rule row and the sheet it opens from the bottom edge, holding `email-rule-edit-button` and `email-rule-delete-button` (the buttons of the row from a tablet up), as tmail-flutter | `moreEmailRuleButton` |
| `rule-preview-toggle` / `rule-conditions-preview` / `rule-actions-preview` | "Preview" of the rule dialog (from a tablet up, `aria-pressed`) and the banners it shows: the conditions in words (blue), the actions (green), as tmail-flutter | `RuleFilterTitleWithPreviewButton`, `RulePreviewBanner` |
| `forward-select-checkbox` / `forward-select-all-button` / `forward-cancel-selection-button` / `forward-remove-selected-button` | Settings > Forwarding, as tmail-flutter: the avatar of a recipient selects it (`role="checkbox"`, a blue disc once checked), the header above the cards offers "Select all", then the cross with how many are selected ("Deselect all (N)" once all are) and "Remove" in red; the delete button of a card (`forward-remove-button`) goes while some are selected | `EmailForwardItemWidget`, `ListEmailForwardsWidget` |
| `email-action-label-as-menu` / `email-action-label-item` / `email-action-create-label` | with a pointer, as tmail-flutter: "Label as" (`email-action-label-as`, `aria-haspopup="menu"`) opens beside it, on hover or ArrowRight, the labels as `menuitemcheckbox` (ticked when every email has it, a click puts it on or takes it off) and "Create a new label" (the label created goes on the emails); a touch screen keeps the dialog | `LabelListContextMenu`, `PopupSubmenuController` |
| `composer-saving-template-dialog` | the dialog shown while "Save as template" saves, as tmail-flutter (`SavingTemplateDialogView`): title, status and an indeterminate progress | — |
| `labels-section-toggle` | the header of the labels of the sidebar folds them, as the folders (`folders-section-toggle`) | — |
| `email-list-item-event-icon` | the calendar of a row whose email carries a calendar event (`X-MEETING-UID` header), before the subject, as tmail-flutter; decorative, the row link says "Event invitation" | — |
| `theme-setting` / `theme-setting-light` / `theme-setting-dark` / `theme-setting-auto` | Settings > Preferences: the theme (`role="radiogroup"`), the `appearance.theme` setting of the account; only when the server lets it change (not in `readOnlyProperties`) | — |
| `advanced-search-from-field` / `advanced-search-to-field` + `advanced-search-address-chip` | From and To of the advanced search: fields of tags, as tmail-flutter, with contacts suggested (`advanced-search-{from,to}-suggestions`); a tag dragged to the other field moves there | — |
| `search-contact-picker` / `search-contact-picker-input` / `search-contact-picker-item` / `search-contact-picker-clear-filter-button` / `search-contact-picker-done-button` | the dialog of the "From" and "To" chips above the results (twake-mui's `FixedDialog`, its close button named "Close"), as tmail-flutter's contact view: "Find emails from" / "Find emails to", the search field, the contacts (and the address typed) as checkboxes (`role="checkbox"`, the chosen ones listed while nothing is typed), "Clear filter" (removes the filter) and "Done" (runs the search with the ones ticked) | `ContactView`, `search_input_form`, `ContactListActionWidget` |
| `identity-signature-drop-zone` | the signature editor of the identity dialog: files dropped on it go in as images (published as PublicAssets), as tmail-flutter (`LocalFileDropZoneWidget` over `IdentitySignatureInputFieldWidget`); a file that is not an image is refused | `identity_create_editor_web` |
| `identity-signature-formatting-button`, `identity-signature-image-button`, `identity-signature-link-button` | under the signature editor, as in the composer: "Aa" shows or hides the formatting toolbar under the text (`aria-pressed`, folded by default), then insert image and insert link | — |
| `conversation-message-sender` / `email-view-recipients-toggle` | an expanded message: as tmail-flutter, its first line holds the name and address of the sender as one `email-address` button (the name alone on a phone), "Unsubscribe" and the date, out of the toggle (`conversation-message-toggle` still covers the row); the chevron shows only after several recipients | `InformationSenderAndReceiverBuilder`, `EmailSenderBuilder`, `EmailReceiverWidget` |
| `pdf-password-form` / `pdf-password-input` | in `pdf-preview`, the form asking the password of an encrypted PDF (title, password field, "Open"); shown again with "Incorrect password" while it is wrong | — |
| `advanced-search-range-dialog` + `advanced-search-range-{start,end}-input`, `advanced-search-range-{cancel,confirm}-button` | the date range picker of the advanced search (as `recovery-range-*`: `dd/mm/yyyy` fields, quick ranges, two months), opened by "Custom range" in its date or by `advanced-search-date-button`; the problems show under the fields | `showMultipleViewDateRangePicker` |
| `composer-print-item` | issue #548: "Print" in the More menu of the composer (every width), after "Save as template": prints the message as written (identity, recipients, body, attached files) through `print-frame` | `printDraft` (tf#3427) |
| `composer-attachment-open-button` | an uploaded file of the composer, opened from its chip as an attachment of a received email: previewed (`attachment-preview`) when it can be, downloaded otherwise (tmail-flutter #4050) | `AttachmentItemComposerWidget` |
| `email-view-sender-avatar` | issue #584: the avatar of the sender of an open email, for a mouse or a finger only (out of the tab order, hidden from screen readers): opens the card of the sender (`email-address-card`) and gives the focus back to its name (`email-address`) when it closes | tf#4040 |
| `mailbox-picker-new-folder-button` | issue #585: the "New folder" button after the search of `mailbox-picker`, when moving emails and choosing the folder of a rule: opens `mailbox-name-dialog`; the folder created is the one picked, cancelling goes back to the picker | `DestinationPickerView` (tf#899, tf#4778) |
| `attachment-preview-print` / `pdf-preview-link` | issue #583: "Print" in the bar of a previewed PDF (each page drawn by pdf.js and printed through `print-frame`; over 200 pages, a toast says to download it), and a web or mailto: link of a drawn PDF page (an `<a>` over its rectangle, named by its URL, new tab or composer) | `PDFViewer` (tf#2708, tf#2764, tf#3225, tf#4897) |
| `rule-condition-header-input` | issue #58: the header name of a condition on "Header" (`header:<name>`, e.g. `List-Id`), beside the field select of the rule creator | — |
| `email-rule-move-up-button` / `email-rule-move-down-button` | issue #58: "Move up" / "Move down" of a rule row (disabled at the top or the bottom; on a phone, items of `email-rule-menu` shown only when the rule can move): one `Filter/set` of the reordered list, the new place announced by the toast | — |
| `conversation-delete-permanently` / `conversation-not-spam` | issue #633: items of `conversation-menu` that follow the folder the conversation is shown from, as the menus of a message: "Delete the conversation permanently" (with its confirmation) replaces `conversation-move-to-trash` in Trash, Spam and Drafts; "Remove the conversation from spam" replaces `conversation-mark-as-spam` in Spam (neither offered in Drafts) | `thread_detail_app_bar` |
| `email-body-error` / `email-body-retry-button` | issue #654: in place of the body of an email (and of a message of a conversation) the server could not give (a `serverFail` on its `Email/get`, a text part without value), "The content of this message could not be loaded." and "Retry", which asks for the email again; never an empty message | `GetEmailContentFailure` retry (tf#3487) |
| `email-body-truncated` / `email-body-download-eml-button` | issue #654: above a body the server cut (`isTruncated`), "This message is too long to be shown in full." and "Download message as EML" (absent without blob) | — (web app only) |
| `forward-recipient-field` / `forward-recipient-chip` / `forward-suggestions` / `forward-input-error` / `forward-selection-status` | issue #57: Settings > Forwarding, `forward-input` is now the combobox of a field of tags (`ds/RecipientField`, outlined) suggesting contacts (`TMailContact/autocomplete`, its listbox `forward-suggestions`); its tags (`forward-recipient-chip`, `data-invalid` when invalid) all go with one "Add recipient"; `forward-input-error` says why they were refused; `forward-selection-status` is the live region saying how many forwards are selected | `AutocompleteContactTextFieldWithTags`, `ListEmailForwardsWidget` |
| `mailbox-switcher-button` / `mailbox-switcher-item` / `mailbox-switcher-back-button` | tmail-flutter#4977: the "Viewing <name>" pill (search row of a desktop, bar of tmail-flutter's look, top of the folder drawer below the desktop size), shown when the user has a mailbox delegated to them or a team mailbox; its menu lists their mailbox, the mailboxes delegated to them and their team mailboxes (`mailbox-switcher-item`, `menuitemradio`, `data-mailbox` the address); the cross `mailbox-switcher-back-button` goes back to their own mailbox | — (tmail-flutter#4977) |
| `settings-menu-delegation` / `settings-section-delegation` / `delegation-delegates-tab` / `delegation-delegated-tab` / `delegation-{delegates,delegated}-panel` / `delegation-{delegates,delegated}-empty` / `delegation-{delegates,delegated}-list` / `delegation-delegate-item` / `delegation-delegated-item` / `delegation-remove-button` / `delegation-add-button` | tmail-flutter#4977: Settings > Delegation, its two segmented tabs "My delegates" and "Delegated to me", their empty cards, their lists (`data-email` on each item) with the trash of each one, and "+ Add" | — (tmail-flutter#4977) |
| `delegation-add-dialog` / `delegation-input` / `delegation-recipient-field` / `delegation-recipient-chip` / `delegation-suggestions` / `delegation-input-error` / `delegation-add-{cancel,confirm}-button` | tmail-flutter#4977: "Delegate access", in one step: the people of the user's domain suggested as typed (`TMailContact/autocomplete`, the others left out), "Add" (`Delegate/set`) disabled until they can all be given access (`delegation-input-error` says why not) | — (tmail-flutter#4977) |
| `delegation-remove-dialog` / `delegation-remove-person` / `delegation-remove-{cancel,confirm}-button` | tmail-flutter#4977: "Remove delegate access?" (`Delegate/set` destroy) and "Remove your access?" (`DelegatedAccount/set` destroy), the card of the person, Cancel and the red "Remove access" | — (tmail-flutter#4977) |
| `delegation-team-list` / `delegation-team-item` / `delegation-leave-team-button` | Settings > Delegation > "Delegated to me": the team mailboxes of the user, under the delegated mailboxes, each with "Leave the team mailbox <name>" (the `delegation-remove-dialog` then, `TeamMailbox/revokeAccess`) | — (tmail-flutter#4977) |
| `forward-empty` | Settings > Forwarding, "Forwarding is off" in place of the list while no address is forwarded to | — |
| `mailbox-search-back-button` | the back arrow before the field of the folder search: closes it, back to the folders, the focus on the magnifier | — (Teammail 13446:27267) |
| `settings-button` / `drawer-header` / `settings-back-button` / `settings-copy-address-button` / `settings-sign-out-button` | Phones (issues #826, #830): `settings-button` is the last entry of the folder drawer (the header of the drawer and the bar of the mail have no gear); `/settings` draws its own header, its back arrow `settings-back-button` and the copy button of the address; Sign out closes the list | — |
| `mailbox-more-button` / `mailbox-clean-button` / `label-item-menu-button` | Absent on phones (issue #829): a long press, the menu key or Shift+F10 on the row opens the menu of a folder or a label (`openFolderMenu`, `LabelModals.runMenu` use the keyboard there) | — |
| `mailbox-context-banner` / `mailbox-context-back-button` | #698: the info banner above the mail screens of a mailbox delegated to the user or a team mailbox picked in the switcher ("You are in the mailbox of <name> (<address>)…"), with "Back to your mailbox", which does what `mailbox-switcher-back-button` doe
| `composer-signature-toggle` | the chevron button on the `---` line of the signature, folding it in the editor ("Hide signature" / "Show signature", `aria-expanded`) | none (Figma) |
| `other-users-section` / `other-users-section-toggle` | "Other users" category of the Folders section and its tree, after the team mailboxes: the folders other users share (namespace `Delegated[<owner>]`), their top folder with the address of its owner on a second line; its title collapses it | — (issue #714) |
| `email-list-updating` | the thin progress bar above the search results while the results of the next query load: the previous rows stay, the table is `aria-busy="true"` (the first search shows `email-list-loading`) | — |
| `composer-restricted-distribution-item` / `composer-restricted-distribution-item-check` / `composer-restricted-distribution-chip` / `email-restricted-distribution-banner` | anfsi#69, restricted distribution (`docs/restricted-distribution.md`), only when the account has the `dr` label: the `menuitemcheckbox` "Restricted distribution" of the composer's More menu (checked and disabled, "Required by the original message", when answering a restricted email), the lock chip beside the subject while it is on, and the banner above a restricted email being read | — |
| `composer-sent-by` / `composer-send-anonymously-item` | ANFSI #59: the read-only `Sent by` line under From while the identity is a team mailbox (an `<output>` labelled "Sent by", naming the user; absent when sent anonymously), the "Send anonymously" `menuitemcheckbox` of the "More" menu, offered for a team mailbox identity only, and `composer-hide-sent-by-button`, the cross at the end of the `Sent by` line, a shortcut for it | — |
| `email-view-sender` / `conversation-message-sender-header` / `anonymous-team-setting-toggle` | ANFSI #59: "Sent by: Name <address>" under the sender of an open email or an expanded message when `Sender` names someone other than the author; the "Always send anonymously as a team mailbox" switch of Settings > Preferences (users who see a team mailbox) | — |
| `list-pane-separator` | issue #1277: the separator between the email list and the open email (large tablets, desktops with the split view): dragged, or moved with the arrow keys (APG window splitter), it sets the width of the list, kept in the browser | — |
| `shortcuts-hover-switch` | "Shortcuts on the hovered row" under `shortcuts-enabled-switch` (the `?` dialog and Settings > Keyboard shortcuts), off by default, saved on the account (`shortcuts.hover.enabled`, a copy in the browser: `twake-mail.shortcuts.hover`), disabled while the shortcuts are off: the shortcuts of the list then act on the row under the mouse pointer before the focused one | — |
| `email-list-item-hover-star` / `email-list-item-archive` / `email-list-item-spam` / `email-list-item-label` | quick actions of a row, shown on row hover or focus when picked in Settings > Preferences (`list.quick-actions`, up to 4 before `email-list-item-more`; `email-list-item-open-in-new-tab`, `-toggle-seen`, `-move`, `-remove` by default): star or unstar, archive (not in Archive nor a team mailbox), "Mark as spam" or "Remove from spam" in Spam, "Label as"; one the row's menu would not offer is left out | — |
| `list-quick-action-<1-4>` / `list-quick-action-option-<id>` | Settings > Preferences > Quick actions on hover: the list of choices of each button (`none`, `open-in-new-tab`, `toggle-seen`, `toggle-star`, `archive`, `move`, `remove`, `spam`, `label-as`); an action already picked for another button is disabled | — |
| `email-action-create-task` / `create-task-dialog` + `create-task-frame` / `task-created-open-button` | "Create a task" in the ··· menu of an open email (one email, not restricted, when the Workplace has Twake Project): the dialog that frames the `CREATE com.twake.tasks` intent of Twake Project and the box of its iframe; "Open task" in the toast once the task is created | — |
| `email-create-task-selection-button` | "Create a task" under the end of the text selected in the body of an open email (not on phones, not on a restricted email, when the Workplace has Twake Project): opens `create-task-dialog` with the passage as the task; right after the body frame in the tab order | — |
