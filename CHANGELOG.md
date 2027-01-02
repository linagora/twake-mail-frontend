# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

New setting: `PRIVACY_NOTICE_URL` (`config.privacyNoticeUrl` in the chart).
Unset, nothing changes but the texts below.

### Added

- The team mailbox facade opens a new message from the team address at
  `/embed/team-mailboxes/<id>/compose`, for the "Create" action of Twake
  Space, then shows the Inbox.

### Changed

- The label categorisation and AI Scribe options of Settings > Preferences
  say that email content is sent to the AI service of the organisation, and
  link to the privacy notice of the deployment (`PRIVACY_NOTICE_URL`).

### Fixed

- Removing an attachment while a draft is being saved, or an upload ending
  meanwhile, no longer gives an attachment the content of another one.
- The quoted history of an email with misnested formatting is shown unfolded
  instead of behind an unnamed "Details" button.
- The CSS of an email with a `[` or a `(` left open is cut where the browser
  cuts it: the value is dropped, and a style sheet with such a selector is
  ignored.

### Security

- The CSS of an email can no longer hide declarations from the sanitizer
  behind a quoted string that spans a newline (#1339).

## [0.20.0] - 2026-12-07

No new setting since 0.19.0. Restricted distribution shows only for an
account that has a label with the `dr` keyword, which its administrator
provisions.

### Added

- Restricted distribution: the composer sends an email in restricted
  distribution, locked when answering one, and such an email cannot be
  forwarded, printed or edited as new.
- A message sent from a team mailbox carries `Sender: <user>` and shows a
  "Sent by" line in the composer; "Send anonymously" and the preference
  "Always send anonymously as a team mailbox" leave it out. The reading view
  shows "Sent by" when `Sender` names someone else than the author.
- The managers of a team mailbox can allow subaddressing on its folders.
- An existing tag can be published to the beta or stable channel of the
  registry by hand.

### Changed

- The top bar uses twake-bar 1.4.1.

### Fixed

- Subaddressing is never offered on a Templates folder.
- The "What's new" dialog shows the notes of this release.

### Security

- A display name hiding an address behind look-alike at signs or dots is
  caught as spoofing.
- The composer blocks remote images whose scheme hides a tab or a line break.
- A style sheet rule after `<!--` or `-->` is read as the browser reads it.
- Twake Drive download links are scrubbed from the Sentry breadcrumbs.

## [0.19.0] - 2026-12-01

New settings since 0.18.2: `SAVE_TO_DRIVE_ENABLED`
(`config.saveToDrive.enabled` in the chart) and `DRIVE_VIEWER_ENABLED`
(`config.driveViewer.enabled`), both off by default. Unset, nothing changes.
tmail-backend sends its JSON uncompressed: the shipped proxies gzip it, and
an ingress in front of Mail should too.

### Added

- With `SAVE_TO_DRIVE_ENABLED`, "Save to my Drive" on an attachment and
  "Save all to Drive" store the files in Twake Drive, server to server, and a
  saved attachment offers "See in Drive". They need `TDRIVE_ENABLED`, the
  download tokens of the mail server and Drive on the Workplace.
- With `DRIVE_VIEWER_ENABLED` as well, "See in Drive" opens the file in the
  Drive viewer inside Mail.

### Changed

- The switch that keeps the email list beside the open email in Settings >
  Preferences is named "Reading pane".
- The sender, subject and date of a read email are grey in the list.
- The refresh of the list toolbar turns clockwise.
- Without push from the server, the lists read its states every 5 minutes
  and when the page comes back to the front.
- The list, the search, the conversations and the folder actions send fewer
  JMAP requests, and every request has a deadline.

### Fixed

- In Twake Space, the recipient suggestions open whole under the field.
- A newsletter button of a fixed height keeps all its text.
- A read receipt request no longer writes a Return-Path.
- An inline image is never given a document type.
- The recipient suggestions list nothing once the typed address is added.
- The list loads its next page only after a scroll, with its progress in the
  table footer, and a loading screen shows while the app downloads.
- Italian names the attachment filter "Con allegati", and Mongolian names the
  Outbox apart from Sign out.

## [0.18.2] - 2026-11-27

No new setting since 0.18.1. The code of 0.18.1, with release notes of its
own.

### Changed

- The "What's new in Twake Mail" dialog tells about the Safari 18 fix of the
  email list, in place of the notes of 0.18.0.

## [0.18.1] - 2026-11-27

No new setting since 0.18.0. The release notes of the dialog stay those of
0.18.0.

### Changed

- The icon before each preference is a white glyph on a neutral tile, apart
  from the grey icons of the settings menu.
- The "From" and "To" filters of a search open twake-mui's dialog, as the
  folder picker does.

### Fixed

- On Safari 18, a click on a row of the email list opens that email.
- Under the Workplace bar, one "?" holds the help of the Workplace and the
  support of the server, in a menu when there are both (twake-bar 1.3.0).
- A toast in the reader shows above the reply bar instead of covering it.
- In Twake Space, the link popup of the editor opens above the composer,
  and a dragged recipient shows as its chip.
- Recent searches, recipient suggestions and avatar initials handle accents
  however they are encoded, and never cut a character in two.

### Build

- jmap-client-ts comes from npm (`@linagora/jmap-client-ts`), Jest files are
  compiled with swc, the code moves to TypeScript 7, and Rslint lints it.

## [0.18.0] - 2026-11-26

New setting since 0.17.0: `RELEASE_NOTES_URL`
(`config.newVersionCheck.releaseNotesUrl` in the chart). Unset, nothing
changes.

### Added

- The "What's new in Twake Mail" dialog lists the changes users see, in
  English or French, under a capture in the theme of the app, from
  `release-notes/` (the notes written into `/version.json` by the Docker
  build, the images served under `/release-notes/`, revalidated).
- Once signed in, the webmail shows that dialog with the release notes this
  browser has not shown yet, closed with "Got it" (twake-react-new-version
  1.3.0).
- `RELEASE_NOTES_URL` links the release notes of the dialog to a page that
  lists every change ("See everything that's new").
- An email whose `X-Suspicious-DisplayName` or `X-Suspicious-Domain` header
  is `true` shows the suspicious sender warning.
- The warning of an invitation whose sender is not its organizer is
  translated and names both addresses (`X-Twake-Calendar-Sender-Mismatch`).

### Changed

- While the Drive picker loads, its dialog shows the skeleton Twake Calendar
  shows.
- The empty email lists and the empty settings lists draw their icon with
  twake-mui's `Empty` tile, white with its shadow in dark mode too.
- The actions of a collapsed message use the small icon buttons of an
  expanded one.
- Decorative icons are hidden from screen readers (twake-icons 3.2.3), and
  twake-mui moves to 21.1.0 and twake-icons to 3.3.0.

### Fixed

- The only message of a conversation stays expanded.
- In a team mailbox, the spam report counts the Spam of that mailbox, and
  none in a folder another user shares.
- A quoted plain-text email keeps its leading and repeated spaces.
- Saving again a draft reopened from a list gives the focus to "New message".
- An impossible day in a search URL is ignored instead of rolled over.
- "Imitating" is spelled right in the suspicious sender warning.

## [0.17.0] - 2026-11-24

No new setting since 0.16.0.

### Added

- "Show the list beside the open email" in Settings > Preferences, off by
  default and kept in the browser, keeps the email list on the left of the
  open email on a desktop from 1200 px wide.

### Fixed

- Sending or deleting a draft reopened from a list gives the focus to "New
  message" instead of the page body.
- In Mongolian and Vietnamese, Preferences has its own name, apart from
  Settings.
- A long sender address no longer pushes the recipients of an expanded
  message over its date, and wraps inside the pane.

## [0.16.0] - 2026-11-24

No new setting since 0.15.0.

### Added

- On a phone, and at tablet sizes with a touch screen, a long press on a row
  of the email list selects it. While emails are selected, a tap selects or
  unselects a row, a selected row shows a round check in place of its
  avatar, and the selection bar takes the place of the top bar and the
  search, with "Select all" where the search was.
- On phones and tablets, the floating Compose button folds to its icon while
  the email list scrolls and unfolds when it stops (twake-mui's
  ExtendableFab).
- An empty email list shows an open envelope in a tile above its title and
  hint, centred at every width.
- On desktop, each switch of Preferences starts with its icon.

### Changed

- Emails show their remote images and third-party content by default.
  "Block remote images and third-party content" in Settings > Preferences
  turns blocking on, with the banner to show them per email or per sender.
  The setting keeps its key, so a choice made before stays.
- The rules are compact grey rows, their first condition in a small chip and
  their actions as outlined icons.
- "Starts:" and "Ends:" of the vacation responder are picked in a pill
  segmented control.
- The update dialog draws "Not now" as a text button and centres its text
  (twake-react-new-version 1.2.1), and the other twake libraries move to
  their latest patch.

### Fixed

- In dark mode, the composer casts the shadow of the search filters panel.
- The sender and preview of a read collapsed message are Regular.
- A search scope read from the URL only matches the team folders' own keys,
  so `in=__proto__` no longer searches every mailbox.
- After leaving a team mailbox, its identity leaves Settings > Profiles and
  the composer's From select at once.
- German and Vietnamese no longer announce a starred email as important.

## [0.15.0] - 2026-11-19

New setting since 0.14.0: `APP_GRID_AVAILABLE`. Set to `supported`, the image
reads `/assets/configurations/app_dashboard.json` (tmail-flutter's file and
format; the `linagora/tmail-frontend` chart writes it from `config.appGrid`)
and lists its apps when the Workplace of the user is out of reach. Unset,
nothing changes. The production build no longer targets iOS Safari 15 nor UC
Browser 15.

### Added

- Without the Workplace of the user, the top bar of a desktop lists the apps
  of `app_dashboard.json` when `APP_GRID_AVAILABLE` is `supported`, as
  tmail-flutter web (same file, same format; the `linagora/tmail-frontend`
  chart writes it from `config.appGrid`), before the account menu.
- Files over the size limits of the mail server go to the Mail folder of
  Twake Drive, each with its progress and its cancel, and the email gets a
  read-only public link to each one. The `driveAttachment` section of the
  server's ecosystem turns Drive in the composer on or off, as in
  tmail-flutter.
- The signature of an identity is written with the composer's editor and its
  formatting bar.
- Each action of the composer's More menu has an icon.

### Changed

- The answered or forwarded icon of a list row comes first in the subject.
- The desktop list rows, the search filter chips and the sidebar section
  actions follow the spacing of the design.
- The address of an identity is picked in a twake-mui menu.
- A message opened with hundreds of recipients folds them behind a "+N"
  chip.
- A toast goes beside the docked windows instead of over them.

### Fixed

- The sender of a read collapsed message is Medium, not bold.
- On iPhones and tablets, the fields of the composer, the settings and the
  drawer are 16 px, so iOS Safari no longer zooms into them.
- The settings gear stays after a single sign-on without the Workplace.
- The labels of an email scroll under the reading bar.
- In dark mode, the composer casts a dark shadow.
- Selecting the whole folder keeps to the list filter.
- A list leaves out the emails a stale search index still returns (a read
  email under "Unread"), and shows an error with Retry when its next page
  fails.
- A toast is no longer drawn inside a popover such as the contact card.

## [0.14.0] - 2026-11-18

New setting since 0.13.0: `NEW_VERSION_CHECK_ENABLED` (Helm chart:
`config.newVersionCheck.enabled`), off by default. Unset, nothing changes.

### Added

- With `NEW_VERSION_CHECK_ENABLED = true` (off by default), a tab opened
  before a new version was deployed offers to reload the page ("What's new in
  Twake Mail"). "Not now" declines that version: the dialog comes back with
  the next one. The image serves `/version.json`, never cached.

### Changed

- The contact card of an address is twake-mui's ContactCard, opened next to
  the address. It no longer offers "Invite to an event" nor "Chat".
- The unread spam reminder is the common notice banner.
- The edit and delete buttons of a profile are smaller outlined icons, shown
  on hover or focus.

### Fixed

- A delegation granted or taken back while the tab is open shows in the
  mailbox switcher without a reload.
- The "N selected" counts agree with the number in French, Spanish, Italian
  and Russian.
- Reply is as high as Forward in the reply bar.
- The remote images and truncated banners keep room above them.

## [0.13.0] - 2026-11-16

No setting changed since 0.12.0.

### Added

- In a mailbox delegated to the user, or a team mailbox picked in the
  switcher, a banner names whose mailbox it is and whose name emails go out
  in, with "Back to your mailbox". The list names the owner of a delegated
  mailbox instead of "Me", and the composer shows the From line at once.

### Changed

- The recipient suggestions of the composer are twake-mui list rows.

### Fixed

- The list keeps its scroll position when coming back from an email.
- The hover of an expanded message header covers its recipients.
- A recipient keeps its avatar colour in the folded summary of the composer.
- Toasts shown while a dialog or the drawer is open are announced and
  reachable with Tab.
- A reply whose quote holds a `<pre>` with images no longer changes once
  reopened.
- An image attachment named `.constructor` or `.__proto__` gets a plain file
  type.
- The demo stack sends a `wss://` push prefix behind https.

## [0.12.0] - 2026-11-13

No setting changed since 0.11.1.

### Added

- The create dialog of a label starts with a colour drawn at random among the
  ones no label has yet.

### Changed

- The card of a recipient tag in the composer is the contact card of the
  reading view: twake-mui's dialog on tablets and desktops, its bottom sheet on
  phones.
- The colour button of a label without colour shows a palette.
- The unticked checkbox of a list row is drawn in the hint grey.
- On a phone, the drawer keeps the spacing of the desktop around "Folders" and
  "Labels", and both titles sit 12 px above their first row.

### Fixed

- An email leaves the Starred view once it is unstarred.
- On a phone, a closing email slides down over the list.
- A double click on New message opens one composer.

### Security

- A quoted style rebuilt for a reply or a forward can no longer carry escaped
  markup into the composer.

## [0.11.1] - 2026-11-12

No setting changed since 0.11.0.

### Changed

- On phones and tablets, the drawer shows no menu button on its rows nor
  Clean on Spam: a long press on a folder or a label opens its menu, Clean
  included.
- On phones and tablets, the top bar of the list has neither the filter icon
  nor the help: the search field opens the filters, and the help is in
  Settings.

## [0.11.0] - 2026-11-12

No setting changed since 0.10.0. The image is built on Node 26.

### Added

- The AI assistant speaks Mongolian, German, Spanish and Italian.
- Folders another user shares show under "Other users", below the team
  mailboxes, with the address of their owner, instead of passing for a team
  mailbox.
- The card of an invitation tells when it is one occurrence of a series.

### Changed

- The Drive picker is opened by cozy-interapp (0.24.2), in the Space overlay
  too.
- A sender has the same avatar in the list, the reading view and the contact
  card: two initials, the colour drawn from the address.
- The contact card is twake-mui's dialog on wide screens and its bottom sheet
  on phones.
- The notices of Trash, Spam and hidden remote images are grey alerts with
  text actions.
- The preview of an unread email is written like its subject.
- The list toolbar reads "Select all" and "Filter", with the chevron of the
  design; the composer toolbar icons sit on the grid of the design icons.
- The close dialog of the composer has no Cancel button: the close button and
  Escape keep the message open.
- On a phone, an email opens at once, its labels sit under the subject, the
  delegation tabs and the settings chevrons are smaller, and Cancel is as high
  as Search in the advanced search.
- The empty Email rules page has one button, and the rules and forwarding
  empty states have the design's illustrations.
- The vacation and forwarding pages sit in the 628 px column of the other
  settings, and the vacation date and time fields open their pickers with
  twake-icons buttons.

### Fixed

- A search scoped to a whole team mailbox no longer fails.
- A long name or address wraps inside itself, its comma stays beside it, and
  the recipients chevron stays with the last address.
- An EML file name cut to its maximum length no longer ends in a dot.
- An email with a `__proto__` or `constructor` attribute opens instead of
  crashing the reader.
- Pasting a styled list or table keeps its items and cells in place, and a
  reopened reply keeps the colours of its quote.
- Choosing "Right away" again for a vacation starts it now.
- An invitation with a UID of "." or ".." has no event link.
- Accessibility: each message of the reading view has a heading, the name
  errors of the folder and label dialogs are announced, the focus moves to the
  warning when a canceled event drops the answers, and the name of an identity
  can be filled in by the browser.

### Security

- Email bodies are sanitized in standards mode, the way the reader parses
  them.
- An `@font-face` source holding a `url()` the checker cannot read is dropped.
- Drafts, templates and emails edited as new are sanitized when loaded, and
  the composer never trusts a kept-block marker coming from the content.

## [0.10.0] - 2026-11-10

New settings since 0.9.0: `ALLOWED_LANGUAGES` (Helm chart:
`config.allowedLanguages`) and the Helm chart's `logotype.configMap`, both
below.

### Added

- The logotype is a file the image serves at the path of tmail-flutter's
  (`/usr/share/nginx/html/assets/assets/images/ic_logo_with_text.svg`, plus
  `ic_logo_with_text_dark.svg` for the dark scheme): mounting another SVG
  over it changes the logo without a rebuild. Helm chart:
  `logotype.configMap`. See `docs/deployment.md`.
- `ALLOWED_LANGUAGES` (tmail-flutter's key, e.g. `mn,en`) limits the
  languages of Settings > Language and region, in its order; the language of
  the account, of the browser or the one chosen earlier is skipped when it is
  not listed (English if listed, else the first one). Unset, every language
  is offered.
- On a phone, the rows of the drawer keep their menu button and Clean.
- The Folders header of the sidebar shows the hidden folders in place, the
  folder search links to Settings > Folder visibility, and the folder groups
  of that page fold.
- The rules settings count the rules above their list.

### Changed

- The composer has its More menu on desktop and tablet again, the emoji
  button of its footer, the Reply to button on the To line and the Signature
  pill, which folds the signature (so does its separator line).
- A desktop row of the list shows up to three labels again.
- Recipient chips with an avatar are pills, the avatar 4 px from the edge and
  from the name, as in the design library.
- The sending dialog leaves 24 px under its progress bar, has a divider under
  its title, and a close cross beside its Close button when the server is
  slow.

### Fixed

- Typing in the feedback form no longer triggers the keyboard shortcuts of
  the mail, and the form stays inside the screen when its button sits at the
  top (`@linagora/twake-feedback` 1.1.2).
- A contact's address is suggested once, under the contact's name.
- On tablets and phones, the top bar cannot be reached under the selection
  bar.
- Search results name a team mailbox folder with its team mailbox, and a date
  bound the server cannot express is dropped from the search.
- The list stays in place after deleting a selection.
- "Label as" sends its choice in one request.
- An invitation tells it was canceled when the server refuses the answer.
- A team mailbox root is recognised by its namespace.
- In a reply, a quoted `<pre>` is split around the blocks it holds, and
  quoted spans without a colour, font or size are dropped.
- The link dialog refuses a bare host that does not parse as a URL.
- On a phone, the rows of the drawer stay 36 px high with their actions, and
  the help of the mail stays under the Workplace in the bar.
- Saving a vacation keeps a start that has passed.

### Security

- DOMPurify, which cleans every received email, is at least 3.4.17.

## [0.9.0] - 2026-11-06

No setting changed since 0.8.0.

### Added

- On a phone, the drawer opens the menus of a folder or a label on a long
  press, and its settings sit at its foot. The bar of the mail hides while
  an email or the settings are open.
- The folder search of the sidebar takes the focus and has a back button.

### Changed

- The composer follows the Figma: title bar with minimize, full screen and
  close only, emoji and Reply to in the More menu, filled recipient chips,
  and the signature in the text after "---".
- The list rows are 44 px high with 32 px actions, the first label of a row
  shows with the others behind "+N", and the selection toolbar, the star and
  the row marks follow the Figma.
- Every dialog has the frame of the design, and the label, folder, rule and
  recovery dialogs match the Figma. The label colour is picked from a popover
  beside its name.
- The settings menu, its pages (preferences, folders, identities,
  forwarding, vacation, shortcuts, rules) and the advanced search follow the
  Figma.
- The sidebar rows, indents and chevrons are at the design's sizes.
- Email bodies are set in the Regular text style.

### Fixed

- The initials of a name are taken in any script.
- The error reporting switch stays while the server settings load.
- A vacation that has ended shows its status chip off, and a start that has
  passed can be reopened on "Right away".
- The sidebar labels come back after the drawer closes during a search.

## [0.8.0] - 2026-11-03

No setting changed since 0.7.0.

### Changed

- The dialogs (confirmations, folder, label, identity and rule editors,
  recovery, date range and folder picker) are twake-mui's dialogs.
- The checkboxes are twake-mui's Checkbox, with twake-icons' glyphs for
  select all.
- The sidebar, the compose button, the email list, the settings, the
  vacation and shortcuts switches and the storage card follow the Teammail
  Figma more closely.
- The label colour is picked in twake-mui's ColorList, and the advanced
  search uses twake-mui's fields.
- twake-mui 19.2.1, twake-sdk 1.2.0 and twake-bar 1.1.2.

### Fixed

- The back chevron of the navigation is drawn at its full size.
- The swatches of the label colour are named for a screen reader.
- The toolbar of the list keeps its height when emails are selected.

## [0.7.0] - 2026-10-28

Settings changed since 0.6.0: `TDRIVE_INTENT_URL` (and `config.tdrive.intentUrl`
of the Helm chart) is no longer read, remove it. `TDRIVE_ENABLED` now needs the
Drive hosts of the Workplace in `CSP_FRAME_SRC` (`csp.frameSrc`) and the
Workplace hosts in `CSP_CONNECT_SRC` (`csp.connectSrc`). With an `env.file`
(the `linagora/tmail-frontend` chart), set `TDRIVE_ENABLED` in the environment
of the container (`extraEnv`). The AI assistant prompts come from the
`scribePromptUrl` of the ecosystem document when it has one: add that origin
to `CSP_CONNECT_SRC`. A server without SSO on another origin whose WebFinger
404 has no CORS headers needs `AUTH_MODE=basic`.

### Added

- Delegation: manage the delegations of the account, switch to a delegated
  or team mailbox, and list the team mailboxes in Delegated to me.
- Italian, German, Mongolian and Spanish, from tmail-flutter.
- A "Show remote images" preference, with a warning about tracking when the
  images always show.
- Rules take header conditions and can be reordered.
- Sub-addressing can be allowed on a folder from its menu.
- A folder can be created from the "Move to" and rule folder pickers, and
  dragged onto another folder to move it.
- The periods of the recovery pick a custom range on a calendar styled as
  tmail-flutter's.
- Forwarding suggests contacts and takes several addresses at once.
- The composer prints the message, opens or downloads an attached file from
  its chip, warns before sending more than 10 MB of attachments, and takes
  the addresses of an open email or of a text file dropped on a field.
- The S/MIME status of an email shows next to its sender, and its avatar
  opens the card of the sender.
- The PDF preview has clickable links, a text layer and Print.
- A signature editor link button, and SVG signature images accepted as PNG.
- tmail-flutter's keyboard shortcuts work as aliases.
- The account menu shows the display name.

### Changed

- The design follows twake-mui 19 and the Teammail Figma, with the
  twake-icons set updated.
- "Attach from Drive" (`TDRIVE_ENABLED`) is offered once the app is signed
  in to the Twake Workplace of the user, with Twake Drive installed there,
  framed by the Workplace too. The picker creates its intent with the token
  of the Workplace, without `force_session_id`.
- Today's emails in the list show their time on the clock of the language
  (9:33 PM in English, 21:33 in French), as the reading view and the event
  card do.
- The advanced search lists and custom range, and the actions menu of an
  email, follow tmail-flutter.
- A failed SSO lookup shows an error screen with a Retry button, and the
  Basic form shows only when the server says it has no SSO.
- The email list follows the push changes until done, and skips the changes
  our own requests pushed.

### Fixed

- The borders of each side are kept in the CSS of emails, and a wide email
  fits the reading pane.
- Email text, quotes and links render more faithfully: URLs written without
  a scheme, anchors, Outlook meeting links and the line heights of emails.
- The composer keeps the text typed after a pasted URL out of its link,
  sends once when Send is clicked twice, and edits a quote in place.
- Sync requests stay within `maxObjectsInGet` of the server.
- A conversation keeps its emails on one side of Trash, Spam and Drafts,
  and moves every email dropped on a folder.
- Signing out opens the Inbox rather than the address of the previous user,
  and forgets the recent searches.
- Many focus and screen reader fixes across the dialogs, lists and error
  pages.

### Security

- The regexes that run on email content are linear.

### Removed

- `TDRIVE_INTENT_URL` and `config.tdrive.intentUrl` of the Helm chart are
  no longer read. The Drive picker and the `/intents` page use the Workplace
  of the user (the `workplaceFqdn` claim, else `WORKPLACE_FQDN_FALLBACK`).

## [0.6.0] - 2026-10-11

No setting changes from 0.5.0.

### Added

- Dark mode, from the `appearance.theme` setting of the account, and the
  choice of the theme (Light, Dark or Auto) in Settings > Preferences.
- Recipients move between To, Cc and Bcc by drag and drop, and dropping
  emails on a field adds their senders.
- In the advanced search, From and To take tags that drag between them,
  the people are picked in a contact view and the folder in the
  destination picker.
- A desktop list row shows up to 3 labels.
- The preview asks the password of an encrypted PDF.
- The images pasted as data URLs in the editor are stored, with a spinner
  while they upload.
- In the facade of a team mailbox, New message sits at the end of the list
  toolbar.

### Fixed

- The sidebar, the reading view, the composer, the search bar, the list
  and the colours follow tmail-flutter more closely, and today's emails
  show their time on 24 hours.
- The signature images are scaled down and published as tmail-flutter
  does, with the message of the server when it refuses them.
- The facade of a team mailbox shows another mailbox without reloading,
  keeps 16 px inside the frame of TwakeSpace, scrolls the reading view
  inside it, and shows its error screens on its pane.
- The spam report banner shows once a day, and its button reads « Voir »
  in French.
- A click on the background closes the file preview.
- A long version breaks on the sign-in card, the pointer reaches the
  tooltip of a label in a row, and a message loading on a phone keeps the
  height it lands with.

## [0.5.0] - 2026-10-09

No setting changes from 0.4.0.

### Added

- The webmail takes the look of tmail-flutter: the top bar with the search,
  the list and its toolbar, the sidebar, the reading view, the composer, the
  settings, the sign-in page, the dialogs, the icons, the logotype and the
  scroll bars.
- Phones and tablets get their own screens: the bar, the selection of emails,
  the search results, the settings, the composer card, with the support
  and "Sign out" at the end of the settings.
- The composer suggests recipients and opens their card on a click, files
  are dropped on the body only, and a bar tells that images go inline.
- The shortcuts are listed by category, a link of an email shows where it
  leads, and the remote images of the senders of the domain are shown.
- Emails carrying a calendar event are marked in the list, and the card of
  the address of a person of an event opens.
- The labels of the sidebar fold from their header, and open beside
  "Label as".
- The progress of marking a folder read or emptying it is shown.
- In the facade of a team mailbox, an email opens by its id.

### Fixed

- The "Forward to" action is offered in the rules, and the forwarding
  strings are corrected.
- The login form links to the privacy policy.
- The loading rows of the list, of the search and of a conversation have
  the height of the rows they stand for.
- A selected row stays light blue under the pointer, and the keyboard
  shortcut tabs stay on one line.
- Files dropped out of the body of the composer are ignored, and an attachment
  drops its progress bar once uploaded.
- A recipient field is named without its colon, and the message of a
  confirmation is a paragraph.
- The platform top bar is kept as it is with Twake Workplace.

## [0.4.0] - 2026-10-08

### Added

- The composer is served as the `CREATE io.cozy.mails` intent on
  `/intents`, which any app of the Workplace may frame, and tells its caller
  whether the message was sent or its draft deleted.
- The manifest declares that intent and is published on the registry when a
  `vX.Y.Z` tag is pushed.
- The cozy-stack of the user is read even without the Drive picker.
- The empty email list is drawn as in tmail-flutter.

### Fixed

- Team mailboxes: no Archive nor Spam on their conversations, personal
  emails kept out of their facade, a reply to a teammate who sent as the
  shared identity, a mail sent to one of their members shown once, their
  row readable on wide touch screens.
- Composer: malformed addresses flagged and those the server refuses named,
  the focus given back when closing a restored composer, the caret kept in
  the text after a tap on the quote, an unhandled Escape reaching the
  composer window.
- Keyboard and screen readers: one main landmark, one named navigation
  landmark per sidebar section, loading announced in settings and at boot,
  the focus kept when a banner or a row goes away, on the list when the
  selection is cleared, on the settings button on Back to mail, in and out
  of the feedback form; no outline around regions a script focuses.
- The vacation reply starts from now and saves the dates the form shows; a
  custom date range ending before it starts is refused; the basic session
  is handed over to new tabs; the label chips are hidden when "Display
  labels" is off; a failed invitation answer shows a translated error;
  control and bidi characters are stripped from attachment names;
  `/downloadAll` is routed and a non-zip archive refused; the feedback
  button stays above the reply bar; list row columns fit touch targets.

## [0.3.0] - 2026-10-07

No setting changes from 0.2.0.

### Added

- In a frame of TwakeSpace, the facade reports the unread count of the Inbox
  of every team mailbox of the user (`@linagora/twake-embed` 2.1), which
  TwakeSpace shows on the tab of each space.

### Changed

- The feedback button is the shared draggable one of
  `@linagora/twake-feedback` ("Something wrong?"): it snaps to the left or
  right edge, keeps its position per browser, and Shift+F10 opens a menu to
  move it.
- The facade of a team mailbox shows the rows of its list from the first
  paint, while the app boots, instead of a spinner.

### Fixed

- Keyboard and screen readers: a skip link, the focus on the main content
  after signing in, on the password after a refused basic sign-in, kept in
  the page after deleting or hiding a row, on the list when the open email
  leaves it, and back on the filter button when the filter is cleared;
  Escape closes the open email; the star toggle keeps one name; the user's
  own reply is not announced as a new message; one loading region per page.
- Names and texts: the label colour swatches, the sidebar storage refresh,
  the close button of the composer header, "Last 12 months" for the 365-day
  date filter, byte sizes in the long form, the subtitle of the Profiles
  settings, the Inbox of a team mailbox translated, no space before the
  question mark of the unsubscribe dialog, an empty state for Starred, a
  generic file icon for plain-text attachments.
- Signing out signs out only the tabs of that account; a refused
  `Forward/set` shows an error instead of throwing; the default identity is
  the user's own address over a team mailbox; an email whose thread is not
  found opens alone; an email leaves the label view once its label is gone.
- The facade of a team mailbox offers no new message (button, `c` shortcut)
  while the team mailbox is not found, instead of writing from the personal
  address of the user.
### Added

- The composer as a cozy-stack intent, `CREATE io.cozy.mails`, served on
  `/intents`: another app of the Workplace (Twake Chat) opens a new message
  with `cozy-interapp` in its own dialog, and learns whether it was sent,
  kept as a draft or cancelled. The page signs in silently, through its own
  redirect URI, `/intents/callback`, to add to the OIDC client; any page may
  frame these two paths, the handshake with the origin the cozy-stack gives
  and, with linagora/cozy-stack#4978 (optional), its `frameAncestors` guard
  them. See `docs/cozy-intents.md`.

## [0.2.0] - 2026-10-07

Upgrading from 0.1.0: see [`upgrade-instructions/0.2.0.md`](upgrade-instructions/0.2.0.md).

### Added

- The top bar of Twake Workplace (`@linagora/twake-bar`, through
  `@linagora/twake-sdk`) at the top of the webmail: the home of the platform,
  the Twake Mail logotype, the help, the apps installed on the Workplace and
  its account menu (profile, storage, log out). In OIDC mode the ID token is
  exchanged on the Workplace of the user (`workplaceFqdn` claim, else
  `WORKPLACE_FQDN_FALLBACK`); without one (basic mode) or when it refuses,
  the bar has a log out button instead of the menus. The settings are in the
  search row on a desktop and behind a gear in the bar of the mail below.
  Inside an iframe of the Workplace the container shows the bar. See
  `docs/deployment.md`.
- User feedback with Sentry: a draggable "Something wrong?" button ("Un
  problème ?" in French; the shared `@linagora/twake-feedback`: it snaps to
  the left or right edge, its position is kept per browser, Shift+F10 opens a
  menu to move it; message, optional email, screenshot with a hide tool) in
  the standalone webmail, only
  when the deployment sets `SENTRY_FEEDBACK_ENABLED=true` (Helm
  `config.sentry.feedbackEnabled`, off by default; needs a Sentry 24.4.2 or
  later) and the user opted in to error reporting. Nothing is initialised
  before the opt-in, the app puts no address nor name on the feedback, and the
  button is never shown in the facade of a team mailbox nor inside Twake
  Workplace. Events now carry the tag `app=twake-mail`. See `docs/sentry.md`
  and ADR 011.
- The facade of a team mailbox for the Mail tab of TwakeSpace,
  `/embed/team-mailboxes/<id of its root folder>`: its list and reading view
  without the frame of the webmail, new messages from its address, a silent
  login in a frame, and its navigation and "sign in again" sent to TwakeSpace
  through `@linagora/twake-embed`, to the origin that greets the frame. See
  `docs/team-mailbox-embed.md`.
- Loading states on the boxes of the real content: the email list and the
  search results show skeleton rows (the 44 px desktop row, the narrow row of a
  tablet or phone), the folders and the open email or conversation show theirs,
  so that nothing moves when the data lands, and only when a load lasts more than
  150 ms (a fast one does not flash them). The skeletons are busy and hidden
  to screen readers, which hear "Loading" once, and do not pulse with
  `prefers-reduced-motion`.
- "No internet connection" banner while the browser is offline (Dismiss hides it
  for the session, as tmail-flutter's Skip), said politely once, with "Back
  online" at the return. Back online, what arrived meanwhile is caught up from
  the `/changes` of the emails and folders, without refetching every list.
- Offline, an empty list (a folder not loaded yet, a search) says "No internet
  connection, try again later." instead of its skeletons or its empty view, as
  tmail-flutter; the emails already listed stay.
- A message sent offline stays in the composer, which says "You are offline. It
  looks like you are not connected." instead of a generic failure.

- Keyboard navigation of the folder trees (system folders, folders of the user,
  Team-mailboxes, results of the folder search), as the WAI-ARIA tree view: one
  tab stop per tree, Up / Down / Home / End, Right and Left to expand, collapse
  or go to the first child / the parent, Enter to open the folder, letters to
  jump to a folder. The expand arrow and the menu button of the focused folder
  follow it with Tab; Shift+F10 and the menu key still open its menu. The focus
  goes to a neighbour when the focused folder disappears.

- The formatting toolbar of the composer follows the design and tmail-flutter: text
  style (paragraph, headings, quote, code), size, font, text colour and highlight
  with a colour popover, bold to strike, alignment, lists and indentation. The
  sent HTML keeps them as inline styles. An emoji picker (categories, search,
  recent; the data of emojibase-data loaded when it opens) sits in the footer on
  tablets and desktops. On phones the footer stays on one line and the toolbar
  scrolls sideways.
- The Docker image is a drop-in replacement for tmail-flutter's `linagora/tmail-web`
  under the Helm chart `linagora/tmail-frontend` (1.0.12 tested): port 80,
  `app_dashboard.json` read into the app grid (the Flutter icon names mapped to
  the icons of the app), `COZY_INTEGRATION` as the Workplace embedding, the SSO
  found by WebFinger on `SERVER_URL` when `SSO_BASE_URL` is not set (then the
  Basic form, as tmail-flutter), and the CSP `connect-src` derived from the
  configuration (`SERVER_URL` with its WebSocket, `SSO_BASE_URL`, the SSO found
  by WebFinger at startup). See `docs/deployment.md`

- Storage upgrade on the Twake platform, as tmail-flutter: a link to the
  paywall in the quota banner, the sidebar footer, Settings > Storage and the
  composer error, with the SaaS capability, inside Twake Workplace and a safe
  https URL (Workplace of the user, or `paywallUrlTemplate` of the
  ecosystem). The sidebar footer follows the design (gauge, "X available",
  version). The ecosystem document is now read by one shared module
  (`features/ecosystem`), used by error reporting too
- Backend warnings of an email (`X-TWP-Message` headers: suspicious sender,
  virus, phishing): a banner per warning between the header and the body, in
  the email view and in each message of a conversation, a red badge instead of
  the avatar for an error, and a dismissal kept with the keyword
  `twp-warning-dismissed-<index>`. See `docs/twp-warnings.md`

- Error reporting driven by a preference, as tmail-flutter on the web: Sentry
  starts only when configured (`SENTRY_*` or the ecosystem of the server) and
  the user opted in (Settings > Preferences, `sentry.user-opt-in` of the
  account, `userOptInByDefault` as default), stops when they opt out or sign
  out, and sends scrubbed events only. See `docs/sentry.md`

- Runtime configuration keys of the `env.file` of tmail-flutter: `SERVER_URL`
  (the session is `<SERVER_URL>/.well-known/jmap`), `DOMAIN_REDIRECT_URL`
  (redirects `login-callback.html` and `logout-callback.html`),
  `WEB_OIDC_CLIENT_ID`, `OIDC_SCOPES` (comma separated), `APP_GRID_AVAILABLE`,
  `SENTRY_ENABLED`, `SENTRY_ENVIRONMENT`. `JMAP_SESSION_URL`, `SSO_CLIENT_ID`
  and `SSO_SCOPE` are deprecated aliases, logged once in the console. The
  image also accepts an `env.file` mounted at
  `/usr/share/nginx/html/assets/env.file`; see `docs/deployment.md`

- Application skeleton: npm workspaces (`apps/private`, `common`), Rsbuild,
  React 18, TypeScript strict, `@linagora/twake-mui`, TanStack Query
- Runtime configuration (`.env.js`, `appList.js`, `version.js`), validated at
  startup, with an explicit screen when it is invalid
- OIDC sign-in (Authorization Code + PKCE), token refresh before expiry and on
  401, logout ending the session in every tab
- Basic sign-in form, checked against the JMAP session endpoint
- Layout: top bar (search field, app grid, user menu), sidebar (new message
  button, mailbox tree slot), mailbox and email routes
- English, French, Russian and Vietnamese translations
- Docker image (nginx) and CI workflow
- Production-ready Docker image: built from the sources (multi-stage), served
  by an unprivileged nginx (user 101) on port 8080, read-only root filesystem
  supported, `/healthz` endpoint and Docker healthcheck, security headers
  (Content-Security-Policy configured by environment variables,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`); see
  `docs/deployment.md`
- End-to-end suite runnable against the Docker image (`E2E_APP_IMAGE`),
  failing on any Content-Security-Policy violation
- CI workflow publishing the image (`main`, `sha-<sha>`, semver tags;
  `linux/amd64` and `linux/arm64`, SBOM and provenance) after a smoke test
  and a Trivy scan
- Docker Compose examples (`deploy/docker-compose/`): the app alone, and a
  demo with tmail-backend and basic authentication on one origin
- Helm chart (`deploy/helm/twake-mail-frontend`): hardened Deployment,
  `.env.js` and `appList.js` rendered from typed values into a ConfigMap,
  CSP origins derived from the configuration, optional Ingress (with the
  JMAP paths), PodDisruptionBudget, optional HorizontalPodAutoscaler, `helm
  test`; linted, validated and installed in kind by the CI, published as an
  OCI artifact
- JMAP client (jmap-client-ts v2): one client per sign-in, JMAP session
  loaded before the mail screens, its username shown in the user menu in
  basic mode
- Folder tree: nested folders sorted as in tmail-flutter, translated system
  folder names, unread counters, expand and collapse; the app opens on the
  inbox
- Email list: paginated and virtualized, unread and starred state, star
  toggle, empty folder view
- Reading an email: headers, sanitized HTML body (or text), inline images,
  attachments to download, back to the list; marked read when opened
- Real-time updates through JMAP push over WebSocket
- Development proxy to a JMAP server (`JMAP_PROXY_TARGET`)
- End-to-end tests of login, folders, reading and push (Playwright)
- Phones and tablets, with the breakpoints of tmail-flutter: below 1200 px
  the folders open in a drawer from a menu button and "New message" is a
  floating button; from 900 to 1199 px the list stays beside the email
  being read; below 900 px the email replaces the list, with a back
  button. Phones get a compact top bar (current folder, search behind a
  button) and four-line list rows (sender and date, subject, preview).
- Search: suggestions while typing (search for the text, recent searches,
  contacts when the server autocompletes them, first matching emails) in an
  accessible combobox, quick filters (attachment, last 7 days, from me,
  starred), advanced search (from, to, subject, words, excluded words,
  folder, dates, attachment, unread, starred, order), filters above the
  results, orders as in tmail-flutter (relevance by default, the last one
  picked remembered), matches highlighted from `SearchSnippet/get`,
  shareable results URL (`/search?…`), results kept up to date by push
- Conversations, behind the "Thread" setting of tmail-flutter (account
  menu, off by default): one row per conversation with its number of
  messages, in mailboxes and search results; an opened email shows its
  whole conversation, the oldest message first, unread and last messages
  expanded, the others collapsed, keyboard moves between messages, replies
  joining it as they arrive (announced), read and star actions on the
  whole conversation
  Touch targets are at least 44 px, and every screen reflows down to
  320 px without horizontal scrolling (RGAA 10.11)
- End-to-end runs of the main path on phone (390 × 844) and tablet
  (820 × 1180) screens, and reflow checks at 320 and 640 px
- Toasts announced to screen readers (polite, or at once for errors), that
  stay while hovered or focused, with "Undo" after an action and "Retry"
  after a failure
- Email actions shown at once and sent in batches, rolled back when the
  server refuses them, without being applied twice when push brings them
- Keyboard shortcuts (`c`, `/`, `j`, `k`, `e`, `#`, `s`, `u`, `z`, `?`),
  listed by `?` and in the account menu, where they can be turned off

- Email actions: archive, move to trash or delete forever (with a
  confirmation in the Trash, Spam and Drafts), move to a folder picked in a
  filterable list, spam and not spam, read and unread, star, from the open
  email (buttons and a "More" menu), the row (hover actions, right click,
  menu key or Shift+F10), the selection toolbar, and by dragging rows onto
  a folder
- Selection: checkboxes, Shift+click ranges, Ctrl+A, select all the loaded
  emails or the whole folder
- "Empty trash now" and "Delete all spam emails now" banners, with
  `Mailbox/clear` when the server has it; emptying the Trash also deletes
  its subfolders

- Folders: create (with the location), rename, move, delete with their
  subfolders and emails, mark every email read, hide and show again, from
  the "+" of the folder tree and a folder menu (⋮, right click, menu key
  or Shift+F10), with tmail-flutter's name checks
- Team mailboxes in their own section of the tree, their actions following
  the rights of the user; the James shares capability is sent with every
  request when the server has it
- A "Starred" folder after the Inbox, listing the starred emails of every
  folder

- Composer window, from "New message", its floating button or the `c` key:
  up to three windows docked at the bottom of a desktop screen, minimized
  or full screen, the whole screen on phones and tablets; closing a
  modified message offers to save it as a draft
- Recipient fields (To, Cc, Bcc, Reply to) with chips: pasted lists,
  invalid addresses shown as such, keyboard editing, contact suggestions
  (`TMailContact/autocomplete`); the identity to send from, with its
  signature
- Rich text body: formatting toolbar (Alt+F10), links (Ctrl+K), inline
  images resized with the keyboard, clean paste from office suites
- Sending (button or Ctrl+Enter) after tmail-flutter's checks (recipients,
  addresses, uploads, empty subject); the sent copy is filed in Sent, seen;
  a refused message stays in the composer with the reason
- Drafts saved 1.5 s after the last change, in one request, and on
  closing; reopened from the Drafts folder with their identity, recipients,
  images and files; one composer per draft; "Delete draft"
- Attachments: picked or dropped, uploaded with their progress, cancelled
  when removed, within the size limits of the server
- Open composers come back after a reload of the page, and are forgotten
  on sign out
- Reply, reply all and forward from the menu of a conversation row, to the
  email standing for it
- "Request read receipt" and "Mark as important" in the "More" menu of a
  message, on by default for read receipts when the user always asks
  (Linagora settings); emails asking a read receipt offer to send it
  (`MDN/send`); emails marked important by their sender are flagged in the
  list, the conversation and the reader, unless turned off
- Messages go with the Reply-To of their identity when none is typed, and
  its Bcc; a message saying a file is attached, without any, asks before
  it is sent
- The keyboard shortcuts list the keys of a message being written
- Settings (`/settings/<section>`), opened from the account menu: the
  sections beside them on a desktop, listed on phones and tablets; the
  conversation setting (Preferences) and the keyboard shortcuts moved there
- Identities (Settings > Profiles): created, edited and deleted with their
  Reply-To, Bcc and rich signature, the default one chosen when the server
  sorts identities; signature images published as PublicAssets
- Email rules (Settings > Email rules, `Filter/set`): conditions on From,
  To, Cc, Recipient or Subject, all or any met; move to a folder, mark as
  seen, star, reject (after a warning) or mark as spam
- Forwarding (Settings > Forwarding, `Forward/set`): addresses added after
  a warning when outside the domain (`FORWARD_WARNING_MESSAGE`), removed
  after a confirmation, "Keep a copy in Inbox"
- "Save as template" in the "More" menu of a message, in a Templates folder
  made on the way; a template of that folder opens as a new message that
  saving as template again updates
- `mailto:` links opened through `/mailto?uri=mailto:…`, before the mailbox
  is ready or after signing in, their body kept as plain text
- Language (Settings > Language): applied at once, kept in the browser and
  in the `language` setting of the account, which every device follows
- Preferences: "Always request read receipts" and "Display sender-set
  important flag", kept in the settings of the account
- Vacation response (Settings > Vacation, `VacationResponse/set`): on or
  off, from a date and time until another, with a subject and a rich
  message; a banner says it is on, over every screen, with "End now"
- Folder visibility (Settings > Folder visibility): every folder, hidden
  or shown again
- Labels (`Label/*`): in the sidebar (created, edited, deleted, with a
  colour), their emails (`/label/<id>`), "Label as" on emails from every
  menu and the selection, chips on the rows and under the subject (× takes
  one off), kept up to date by push (`Label/changes`), "Label visibility"
  in Preferences; the advanced search filters by label
- Storage (`Quota/get`): the space used at the bottom of the sidebar, a
  banner past the warning limit of the server, Settings > Storage
- "Recover deleted messages" in the menu of the Trash
  (`EmailRecoveryAction`): the form of tmail-flutter, the task followed
  until the emails are back in "Recovered"
- Calendar invitations (`CalendarEvent/parse`): the event card of
  tmail-flutter's new design above the body of an email holding a `.ics`
  file or a `text/calendar` part (state badge, when and how it repeats in the
  time zone of the user, where, the meeting link to copy, organizer and
  attendees with their answer), Yes / Maybe / No (`CalendarEvent/accept`,
  `maybe`, `reject`, the current answer from `CalendarEventAttendance/get`),
  Yes on a counter proposal (`CalendarEventCounter/accept`), "Mail to
  attendees", "See in your Calendar" (`CALENDAR_SPA_URL`); the description
  as text after the card
- App grid: the `link` and `icon` of `appList.js` may be URI templates
  (`{localpart}`, `{workplaceFqdn}`…), resolved with the `workplaceFqdn`
  claim of the SSO or `WORKPLACE_FQDN_FALLBACK`, for the Drive of each user
- `WORKPLACE_EMBEDDING`: inside an iframe of Twake Workplace, the top bar
  leaves the logotype and the app grid to the container, the account button
  becomes a gear (cozy-external-bridge, as Twake Calendar)
- "Attach from Drive" in the composer (`TDRIVE_ENABLED`, `TDRIVE_INTENT_URL`,
  OIDC mode): the Twake Drive picker in a dialog (token exchange, cozy-stack
  intent, messages checked against its origin), the files added as a link (the
  Drive card of tmail-flutter) or as attachments (downloaded, then uploaded
  with their progress); a Drive card spares the forgotten attachment reminder
- AI assistant of the composer, when the server advertises one
  (`com:linagora:params:jmap:aibot`, `scribeEndpoint`): tmail-flutter's
  actions on the selection or on what the user wrote (correct, shorter,
  longer, emojis, bullets, tone, translate) and "Help me write", the answer in
  a dialog to insert, to replace the selection with, or to cancel

### Removed

- The own top bar of the app: its logotype, its app grid and its account
  menu, replaced by the platform bar. `appList.js`, `APP_GRID_AVAILABLE` and
  `app_dashboard.json` are no longer read (Helm: `config.appList`,
  `config.appGridAvailable` removed); the apps are those of the Workplace.
- `TWAKE_SPACE_URL` is no longer read: the facade of a team mailbox answers
  the origin that greets its frame, and `frame-ancestors` says who may frame
  it (Helm `config.twakeSpaceUrl` only feeds it).

### Changed

- **The Docker image listens on port 80** instead of 8080 (`LISTEN_PORT=8080`
  keeps the former port; the Compose files and the Helm chart of this
  repository do). It still runs as user 101: port 80 needs the sysctl
  `net.ipv4.ip_unprivileged_port_start` (Docker and most runtimes lower it) or
  the capability of `nginx-bind`, see `docs/deployment.md`

- Helm chart: without `config.sentry.dsn` (and `config.sentry.enabled` not
  false), `SENTRY_*` are no longer written to `.env.js`, which leaves the
  error reporting configuration to the ecosystem of the server; they used to
  turn it off. `config.sentry.enabled: false` still turns it off
- Lists, folders and open emails are not refetched while push keeps them
  up to date, and again after 30 s once the push channel is down
- The folder tree keeps no room for expand arrows when no folder has
  subfolders

### Fixed

- `R` replies to all only with Shift, not with Caps Lock
- A key typed while a composer opens no longer reaches the shortcuts of the
  email behind it; answering an email twice brings back the answer open
- A reply reopened from Drafts marks the email it answers once sent
- The remote images of a reopened draft wait for the user, as in the reader
- A draft version created by a save whose answer was lost is destroyed by
  the next save
- An email sent to oneself counts once in its conversation row
- A conversation of an email without sender or recipient (a template, a
  draft) enters its list by push

### Security

- Session tokens and basic credentials are kept in memory, out of web storage
- OIDC codes, states, tokens and tickets are masked in nginx logs and in the
  reports sent to Sentry
- Email bodies are sanitized with DOMPurify and displayed in an iframe that
  cannot run scripts, under a Content Security Policy forbidding them
