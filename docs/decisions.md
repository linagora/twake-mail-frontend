# Decisions

Decisions taken on Mail, oldest first. The log starts on 2026-11-20 with the recent decisions. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Format and categories: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines).

## 2026-11-18, [UI] Subject and preview share one line in the email list

- Decision: on desktop, a row of the email list shows the subject and the preview on one line, the subject taking at most 55% of the row's width once the icons, avatar, date and actions are taken off; the full rule is in [`UX.md`](../UX.md#email-list-row).
- Decided by: Swann Maillard (design), Matrix conversation with Quentin, 2026-11-18
- Why: rule set by the design team for the list.
- Scope: desktop, email list. Mobile keeps its current row.

## 2026-11-19, [UI] Composer fields keep the 500 weight of body2

- Decision: the composer's fields (recipients, subject, body) and the selects of the rules use body2, Inter 500 as in Figma, at every width; only their size changes, 16 px under `md` and 14 px from `md`.
- Decided by: Quentin (maintainer), [#1064](https://github.com/Crash--/twake-mail-frontend/pull/1064)
- Why: 16 px under `md` stops iOS Safari from zooming on focus, and the fields keep the weight of the mockups.
- Scope: desktop and mobile, composer and rules.

## 2026-11-19, [UX] A prefilled new message opens on the subject

- Decision: a new message that opens with its recipients (a `mailto:` link, "Edit as new", "Compose email" from a contact card, "Contact the participants") puts the focus on the subject when it is empty, else on the body, never in To.
- Decided by: Quentin (maintainer), [#1068](https://github.com/Crash--/twake-mail-frontend/pull/1068), from [#1062](https://github.com/Crash--/twake-mail-frontend/issues/1062)
- Why: the recipients are already there; the next thing to write is the subject or the body.
- Scope: desktop and mobile, composer.

## 2026-11-19, [UI] Recipients beyond three rows fold into a "+N" chip

- Decision: a prefilled new message opens its recipients folded on one line with "+N", as replies do; unfolded, To shows at most three rows and a "+N" chip that shows them all.
- Decided by: Quentin (maintainer), [#1068](https://github.com/Crash--/twake-mail-frontend/pull/1068), from [#1062](https://github.com/Crash--/twake-mail-frontend/issues/1062)
- Why: with hundreds of recipients, nothing showed that the addresses were all there.
- Scope: desktop and mobile, composer.

## 2026-11-19, [Product] Off the Workplace, the app grid comes from app_dashboard.json

- Decision: when Mail runs without a Twake Workplace, the top bar lists the apps of `app_dashboard.json` if `APP_GRID_AVAILABLE` is `supported`, with the same file and format as tmail-flutter web.
- Decided by: Quentin (maintainer), [#1074](https://github.com/Crash--/twake-mail-frontend/pull/1074), from [#1071](https://github.com/Crash--/twake-mail-frontend/issues/1071)
- Why: without a Workplace token the header had no way to the other Twake apps, and the tmail-frontend chart already writes that file.
- Scope: desktop, header.

## 2026-11-19, [UI] Composer fields keep 16 px on touch screens past md

- Decision: Replaces the decision of 2026-11-19, "Composer fields keep the 500 weight of body2". The composer's fields, the selects of the rules and the editors of the settings are 14 px from `md` with a mouse (`not (pointer: coarse)`), and 16 px under `md` or on a touch screen of any width. The composer's fields and the selects of the rules keep the 500 weight at every width; the editors of the settings keep the weight of the page's text.
- Decided by: Quentin (maintainer), [#1083](https://github.com/Crash--/twake-mail-frontend/pull/1083), following the twake-mui field rule proposed in [linagora/twake-ui#258](https://github.com/linagora/twake-ui/pull/258) (open)
- Why: iOS Safari zooms into any field under 16 px, and a tablet or a phone held sideways is past `md`.
- Scope: desktop and mobile, composer, rules and settings editors.

## 2026-11-20, [Product] Remote images load by default

- Decision: emails show their remote images and third-party content by default; "Block remote images and third-party content" in Settings > Preferences > Privacy, off by default, turns blocking on; while the user's setting is unknown (not read yet, its read failed, or no settings on the server), remote images load.
- Decided by: Quentin (maintainer), [#1086](https://github.com/Crash--/twake-mail-frontend/pull/1086), from [#1085](https://github.com/Crash--/twake-mail-frontend/issues/1085)
- Why: blocking by default made every user allow images email after email.
- Scope: desktop and mobile, email view and settings.

## 2026-11-20, [UI] Destructive actions in red, last in menus

- Decision: a destructive action shows its label and icon in the error colour of the twake-mui theme, sits at the bottom of its menu below a divider, and is one word when possible; a reversible one shows a snackbar with Undo, an irreversible one asks in a confirmation dialog first. State on 2026-11-20: on `main` these labels are grey, because MUI 9 drops `error.dark` from the `color` prop of Typography; [#1084](https://github.com/Crash--/twake-mail-frontend/pull/1084), waiting for merge, draws the labels in `error.dark` and leaves the icons as they are.
- Decided by: Swann Maillard (design), Matrix conversation with Quentin, 2026-11-20; applied in [#1084](https://github.com/Crash--/twake-mail-frontend/pull/1084)
- Why: shared rule of every Twake app, written in the `twake-ux` skill.
- Scope: desktop and mobile (provisional default of `twake-ux`), the email, folder, label and composer menus.

## 2026-11-20, [UI] Pending: shade and icon of destructive actions

- Options: `error.main` on the label and the icon, the provisional default of `twake-ux` and what Drive does; or `error.dark` on the label only, what [#1084](https://github.com/Crash--/twake-mail-frontend/pull/1084) does.
- To decide: Swann Maillard (design), asked by Quentin.
- Why it matters: #1084 and the shared rule differ on both points.
- Scope: desktop and mobile, every Mail menu with a destructive action.

## 2026-11-20, [Product] Pending: Sent listed mail by mail or by conversation

- Options: list Sent (and probably Drafts and Outbox) mail by mail whatever the conversations setting, as tmail-flutter does by default; or keep conversations everywhere, so an older sent mail is only found inside its conversation.
- To decide: the Product team; Quentin (maintainer) takes the question to them. Source: analysis of 2026-11-20 by the Mail team (sent mails missing from Sent are the first sends of conversations that have a later send).
- Why it matters: with conversations on (the default), Sent shows one row per conversation, at the date of its latest send.
- Scope: desktop and mobile, Sent list.

## 2026-11-22, [UX] The floating Compose button folds while the content scrolls

- Decision: on phones and tablets, the floating "Compose" button folds to a square with its icon alone while the content scrolls, and unfolds with its label once the scrolling has stopped for 250 ms; the label slides away (no animation when the system asks for less motion) and stays the accessible name. Any content the user scrolls folds it (wheel, finger and its momentum, scroll keys), not the email list alone; a list that scrolls itself back to where it was (back from an email) does not.
- Decided by: Swann Maillard (design), [#886](https://github.com/Crash--/twake-mail-frontend/issues/886), for the fold while scrolling; Crash-- (CTO), [#1124](https://github.com/Crash--/twake-mail-frontend/pull/1124), for the 250 ms delay and the fold on any scrolling content
- Why: the unfolded button hides part of the list while the user scrolls through it.
- Scope: mobile and tablet, email lists and the team mailbox facade.

## 2026-11-22, [UI] The empty email list is a 100 px tile with an open envelope

- Decision: every empty email list (a folder, a filter, Starred, Action required, a label, a search, offline) shows the white `EmailOpen` glyph of twake-icons in a 100 px tile in `action.selected`, the size the Twake Space empty states use today, where the TwakeSpace mockup draws a 200 px tile; then the title and the hint of the view, centred on desktop and on a phone alike, where the phone showed them at the top before.
- Decided by: Pending, Crash-- (CTO) to confirm the 100 px size; applied in [#1122](https://github.com/Crash--/twake-mail-frontend/pull/1122), from [#900](https://github.com/Crash--/twake-mail-frontend/issues/900)
- Why: the empty list takes the look of the Space empty states; the tile is `iconLook="tile"` of twake-mui's `Empty` ([linagora/twake-ui#241](https://github.com/linagora/twake-ui/pull/241), twake-mui 21.1.0) since [#1176](https://github.com/Crash--/twake-mail-frontend/pull/1176).
- Scope: desktop and mobile, email lists.

## 2026-11-22, [UI] Email rules are compact grey rows

- Decision: the rules of Settings > Email rules are compact rows, 628 px at most as the other settings lists, their first condition in a small outlined `Chip` that never hides the name, and outlined 16 px icons for move up, move down, edit and delete. Each row keeps the grey background of the former cards (`background.default`), 8 px apart, without dividers. The condition lines of the rule dialog keep their grey background too.
- Decided by: Swann Maillard (design), [#893](https://github.com/Crash--/twake-mail-frontend/issues/893), for the compact rows and the outlined icons; grey background kept, decided by Crash-- (CTO) on 2026-11-22: the issue only asked for compact rows and outlined icons.
- Why: the full-width cards with large filled icons did not match the other settings sections.
- Scope: desktop and mobile, Settings > Email rules. On a phone the row keeps its name and "More" only.

## 2026-11-23, [Infra] A change to the decisions log alone runs no CI

- Decision: a pull request whose changes are only `docs/decisions.md` starts no lint, unit tests, E2E, image build or Helm chart check; neither does a push to main of that file alone, except the image, which every commit of main and every tag still gets. A code pull request rebased to resolve a conflict in the log runs everything, its diff holding its code.
- Decided by: Crash-- (CTO), request of 2026-11-23 to the Mail team
- Why: those runs test code that did not change.
- Scope: GitHub Actions of the repository.

## 2026-11-22, [UI] Preferences start with an icon on desktop only

- Decision: on desktop, each switch of Settings > Preferences starts with its icon in twake-mui's rounded `Avatar` (32 px, a 20 px glyph, as the Figma); phones and tablets keep the rows without icons.
- Decided by: Swann Maillard (design), [#894](https://github.com/Crash--/twake-mail-frontend/issues/894); applied with the go of Crash-- (CTO).
- Why: the page reads as one long list of switches on desktop; on a narrow screen an icon would take room from the text and make the rows wrap.
- Scope: desktop, Settings > Preferences.

## 2026-11-22, [UI] Pending: colours of the preference icon tile

- Options: [#1126](https://github.com/Crash--/twake-mail-frontend/pull/1126) puts the tile on `border.main` (Grey 900 at 16 %, the closest token to the Figma's `#D9D9D9`; white at 24 % in dark mode) with the glyph in `text.icon`; or `action.selected` (Grey 900 at 8 %), lighter than the Figma; or the white glyph of the Figma, which no token keeps readable in dark mode.
- To decide: Swann Maillard (design).
- Why it matters: twake-mui's only grey tile (`Avatar` `disabled`) is a fixed `#d6d8da`, light in dark mode too, so the tile has to be built on palette tokens.
- Scope: desktop, Settings > Preferences.
- Closed: decided on 2026-11-25, see "The preference icons are white on a neutral tile".

## 2026-11-23, [UI] The composer casts the shadow of the search filters

- Decision: the floating composer casts the shadow of the search filters panel and of the search results (elevation 8 of twake-mui, in the colour scheme shown); the dark shadows of twake-mui do not change.
- Decided by: Swann Maillard (design) and Julien (twake-ui maintainer), [linagora/twake-ui#260](https://github.com/linagora/twake-ui/pull/260#issuecomment-7094972462), 2026-11-23, following [#1043](https://github.com/Crash--/twake-mail-frontend/issues/1043)
- Why: in dark mode the composer blended into the list behind it, while the search filters panel stands out.
- Scope: desktop, composer window.

## 2026-11-23, [UI] A read collapsed message of a conversation is Regular

- Decision: in a conversation, the sender and the preview of a collapsed message are Regular (400) when it is read and Semi Bold (600) when it is unread, the rule of the email list rows. The sender keeps its 16 px `h5`, the preview its 14 px in the secondary text colour (`body3`, `subtitle2` when unread). The date and the headers of expanded messages keep their 500.
- Decided by: Crash-- (CTO), 2026-11-23; applied in [#1129](https://github.com/Crash--/twake-mail-frontend/pull/1129)
- Why: read messages showed in Medium, heavier than the read rows of the list.
- Scope: desktop and mobile, conversation view.

## 2026-11-22, [UX] A phone or a touch tablet selects emails with a long press

- Decision: on a phone, and at the tablet sizes with a touch screen (`(pointer: coarse)`), a long press on a row of the email list selects it; while emails are selected, a tap on a row selects or unselects it instead of opening it, a selected row shows a round check in place of its avatar and the selected background of the list, and the selection bar (the cross, how many, archive, delete, read or unread, then "More") takes the place of the bar, with "Select all" in the place of the search, hidden until the selection ends. The avatar still selects its row. A tablet size with a mouse keeps tmail-flutter's selection and its checked box, as do the forwarding addresses of the settings at every size.
- Decided by: Swann Maillard (design), [#887](https://github.com/Crash--/twake-mail-frontend/issues/887), for the phone; Crash-- (CTO), 2026-11-23, [#1127](https://github.com/Crash--/twake-mail-frontend/pull/1127), for the touch tablet
- Gaps to the mockup: the selected rows keep twake-mui's pale blue selected background where the mockup draws them grey, the count reads "N selected" where the mockup shows the number alone, and the selection bar and the "Select all" band are white where the mockup draws them grey-blue. Decided by: Pending, Crash-- (CTO), [#1127](https://github.com/Crash--/twake-mail-frontend/pull/1127).
- Why: in the hand, acting on several emails at once comes first; a focused bar of three actions and an overflow keeps the toolbar clear.
- Scope: mobile and touch tablet, email lists.

## 2026-11-23, [Tech] JMAP requests fail after 30 seconds

- Decision: every JSON exchange with the JMAP server (API calls, session, push ticket) fails with a `TimeoutError` after 30 s, body included; uploads and downloads have no deadline.
- Decided by: Benoit Tellier, [#1116](https://github.com/Crash--/twake-mail-frontend/pull/1116), reviewed by Crash-- (CTO)
- Why: a request lost by a proxy or a stalled backend left its screen loading forever; 30 s is above the slowest legitimate call (large `Email/get` chunks, searches over big mailboxes), so the query fails, retries and shows its error with Retry.
- Scope: every screen, `common/src/jmap/requestDeadline.ts`.

## 2026-11-23, [Tech] Reads started together share one JMAP request, writes go alone

- Decision: the `call`s that only read (`/get`, `/query`, `/changes`, `/queryChanges`, `/autocomplete`) started in the same task go in one request (RFC 8620 section 3.3), at most `maxCallsInRequest` and only with the same capabilities; every other method is sent alone.
- Decided by: Benoit Tellier, [#1116](https://github.com/Crash--/twake-mail-frontend/pull/1116), reviewed by Crash-- (CTO)
- Why: the queries a screen starts at once each cost a round trip; a transport failure (5xx, reset, deadline) of a shared request fails every call in it, so a read failing must not take a write down with it.
- Scope: every screen, `common/src/jmap/batchCalls.ts`.

## 2026-11-23, [Tech] The email list is not kept mounted while an email is open

- Decision: on desktop the list unmounts when an email opens, as on phones and tablets; its position comes back from its saved scroll (#1026), one mechanism on every screen. Keeping it alive (`<Activity>`) waits for its own measured PR, once the list stops reading the router.
- Decided by: Crash-- (CTO), review of [#1116](https://github.com/Crash--/twake-mail-frontend/pull/1116)
- Why: `<Activity>` was not what kept the position, and the hidden list still rendered on every navigation (`useOutlet` in the pages, `useLocation` / `useMatch` in `EmailList`) and re-ran its effects on each show, the likely cause of the `email-open-close` regression.
- Scope: desktop, email list.

## 2026-11-24, [UI] The vacation start and end are twake-mui's segmented control

- Decision: "Starts:" and "Ends:" in Settings > Vacation use twake-mui's `Tabs` `segmented`: a grey track, the chosen option raised on a white pill with its label in `primary.main`, as the Figma.
- Decided by: Crash-- (CTO), from [#892](https://github.com/Crash--/twake-mail-frontend/issues/892); the chosen label became `primary.main` in twake-mui 21 ([linagora/twake-ui#267](https://github.com/linagora/twake-ui/pull/267), same change in [cozy/cozy-ui#2987](https://github.com/cozy/cozy-ui/pull/2987)); applied in [#1123](https://github.com/Crash--/twake-mail-frontend/pull/1123).
- Why: the squared toggle group did not match the design, and twake-mui ships the pill control.
- Scope: desktop and mobile, Settings > Vacation.

## 2026-11-24, [UI] Pending: semantics of the vacation segmented control

- Options: keep the semantics twake-mui gives `Tabs` `segmented` (tabs without panels, one Tab stop, the arrow keys then Enter or Space), as Twake Drive's Sharings tabs; or a radio group, which needs a segmented radio control in twake-mui.
- To decide: Crash-- (CTO).
- Why it matters: a screen reader announces tabs for what is a choice between two values.
- Scope: desktop and mobile, Settings > Vacation.

## 2026-11-24, [UX] Only the main content folds the floating Compose button

- Decision: the floating "Compose" button folds only while the user scrolls the main content (the email list, or the team mailbox pane); a menu, a dialog or the drawer that scrolls leaves it unfolded. The rest of the 2026-11-22 entry ("The floating Compose button folds while the content scrolls") holds, which this one replaces for what folds the button.
- Decided by: Crash-- (CTO), 2026-11-24, from the rule of JF-Cozy on [linagora/twake-ui#263](https://github.com/linagora/twake-ui/pull/263#discussion_r4663579965)
- Why: a menu or a dialog scrolled over the list folded the button though the list did not move.
- Scope: mobile and tablet, email lists and the team mailbox facade.

## 2026-11-24, [UX] Split view on desktops, a preference kept in the browser

- Decision: "Show the list beside the open email" in Settings > Preferences (with the conversations), off by default, keeps the email list (375 px) beside the open email from 1200 px, as on a large tablet; off, the email takes the place of the list on desktops, as before. Kept in this browser (`twake-mail.preferences.splitView`), not on the server; it applies at once, in every tab.
- Decided by: Crash-- (CTO), [#1155](https://github.com/Crash--/twake-mail-frontend/pull/1155)
- Why: some users want to keep the list in sight while they read on a computer.
- Scope: desktop, the email lists (folders, starred, action required, labels, search).

## 2026-11-25, [UI] The Drive picker loads behind the skeleton of Twake Calendar

- Decision: until the Twake Drive picker is ready to use, its dialog shows `DrivePickerSkeleton` of `@linagora/twake-app-skeleton/drive` (the Twake Drive logotype, the toolbar, rows of files), the skeleton Twake Calendar shows, instead of the Drive logo and wordmark; the picker then takes the same box, without a jump.
- Decided by: Crash-- (CTO), [#1167](https://github.com/Crash--/twake-mail-frontend/issues/1167)
- Why: Mail and Calendar open the same picker and show the same skeleton while it loads.
- Scope: desktop and mobile, "Attach from Drive" in the composer.

## 2026-11-25, [UX] The spam report follows the account of the folder shown

- Decision: the spam report banner counts the unread emails of the Spam of the account the list shows: the user's own Spam in a personal folder and in search results; in a team mailbox, its own Spam folder (found by name, "Spam" or "Junk", under its root), and no banner when it has none (James creates none); no banner in a folder another user shares. "View" and the close button act on that Spam.
- Decided by: chibenwa, [#1178](https://github.com/Crash--/twake-mail-frontend/issues/1178)
- Why: the user's own Spam has nothing to do with the team mailbox they are reading.
- Scope: desktop and mobile, the email lists.

## 2026-11-25, [Product] The release notes users see live in release-notes/

- Decision: the "What's new in Twake Mail" dialog shows the notes of `release-notes/<language>.md` (English and French), which the Docker build writes into `/version.json`. They list what users see, one line each, with no issue or PR number, and only the main changes (two for the next release: the list beside the open email and big files sent through Twake Drive); whoever releases rewrites them before the tag. Above them, a capture of the main change from `release-notes/whats-new-light.png` or `whats-new-dark.png`, as the theme of the app, with fictional data only; whoever releases replaces it too.
- Decided by: Crash-- (CTO), 2026-11-25
- Why: users learn what changed from the app itself; the CHANGELOG is written for those who deploy it.
- Scope: desktop and mobile, the new version dialog.

## 2026-11-26, [Product] The suspicious sender headers of the backend show the suspicious sender warning

- Decision: an email with `X-Suspicious-DisplayName: true` or `X-Suspicious-Domain: true` (what the mailet container sets when the From display name looks like a user of the directory or names a local domain) shows the `suspicious-sender` warning of `X-TWP-Message`, once even when several headers say it. Its level, warn, is a choice of [#1182](https://github.com/Crash--/twake-mail-frontend/pull/1182) to confirm. Rules in [`docs/twp-warnings.md`](twp-warnings.md).
- Decided by: Crash-- (CTO), 2026-11-26, [#1182](https://github.com/Crash--/twake-mail-frontend/pull/1182)
- Why: production sets `X-Suspicious-DisplayName`, not `X-TWP-Message`; users must see that the email may be a scam.
- Scope: desktop and mobile, the reading view and the messages of a conversation.

## 2026-11-25, [UX] The only message of a conversation does not collapse

- Decision: when a conversation holds one message, that message stays expanded: its header does not collapse it on click and shows no hover, and it stays expanded once marked unread (from its menu or the conversation's). It can collapse again as soon as a second message joins the conversation.
- Decided by: Crash-- (CTO), [#1173](https://github.com/Crash--/twake-mail-frontend/issues/1173)
- Why: with one message there is nothing to skim; collapsed, the reading view showed a sender and a preview line only.
- Scope: desktop and mobile, conversation view.

## 2026-11-26, [Product] The release notes link to every change, set per deployment

- Decision: under the release notes, a "See everything that's new" link opens the page set in `RELEASE_NOTES_URL` (http or https only), in a new tab; unset, no link. A setting of the deployment, not of the image: the room where a deployment announces its releases differs from one deployment to the next. Linagora's own deployment links to the room where its releases are announced; the other deployments are tracked in [#1181](https://github.com/Crash--/twake-mail-frontend/issues/1181).
- Decided by: Crash-- (CTO), 2026-11-26
- Why: the dialog keeps two or three lines; the full list lives where the release is announced.
- Scope: desktop and mobile, the new version dialog.

## 2026-11-25, [UI] One "?" in the Workplace bar

- Decision: on a desktop, under the bar of Twake Workplace, "Get help or report a bug" (the support of the server) goes behind the "?" of the bar with the help page of the Workplace: one "?", which opens the only entry at once, or a menu with "Help center" and "Get help or report a bug" when there are both. Mail shows no "?" of its own in that bar.
- Decided by: Crash-- (CTO), [#1168](https://github.com/Crash--/twake-mail-frontend/issues/1168)
- Why: two identical "?" side by side made no sense.
- Scope: desktop, the Workplace bar (on the platform and off it).

## 2026-11-26, [Infra] A pull request rebased without changing its own diff runs no CI again

- Decision: Replaces the decision of 2026-11-23, "A change to the decisions log alone runs no CI", for its last sentence. When the diff of a pull request against its merge base, without `docs/decisions.md`, is the one a workflow already passed on, that workflow skips its jobs and ends green. Only pull requests from a branch of the repository skip: a pull request from a fork, a re-run of the workflow, a push to main and a tag always run everything.
- Decided by: Crash-- (CTO), request of 2026-11-26 to the Mail team; forks excluded at the review of [#1185](https://github.com/Crash--/twake-mail-frontend/pull/1185)
- Why: a pull request rebased only to resolve a conflict in the decisions log has nothing new to test.
- Scope: GitHub Actions of the repository. Accepted risk: after such a rebase, the code is not tested against the new main before the merge, only on main after it.

## 2026-11-25, [UI] The preference icons are white on a neutral tile

- Decision: replaces the entry of 2026-11-22, "Pending: colours of the preference icon tile". The icon before each option of Settings > Preferences is a white glyph (`common.white`, in both modes) on a filled neutral tile (`border.main`) with a 12 px corner, while the icons of the settings menu stay grey. AI Scribe takes twake-icons' `Assistant` sparkle and the automatic labelling the outlined label_important glyph of the Figma.
- Decided by: Swann Maillard (design), 2026-11-25, [#1170](https://github.com/Crash--/twake-mail-frontend/issues/1170)
- Why: the two levels of icons read apart, and the settings are easier to scan.
- Scope: desktop, Settings > Preferences.

## 2026-11-26, [Tech] The preference tile and the label glyph stay in Mail

- Decision: two exceptions to "the fix goes in twake-mui". The 12 px corner of the preference tile is a local `sx` on twake-mui's rounded `Avatar` (`radius.lg` of twake-mui), which keeps its 6 px for every other app; the label glyph is a local SVG of `ds/SettingsIcons`, Julien's 16 px small version of the Figma glyph, not a twake-icons icon.
- Decided by: Crash-- (CTO), 2026-11-26, [#1170](https://github.com/Crash--/twake-mail-frontend/issues/1170)
- Why: no other app needs either, and changing the `Avatar` of twake-mui would reach every rounded avatar of the other apps.
- Scope: desktop, Settings > Preferences.

## 2026-11-26, [Tech] jmap-client-ts comes from npm as @linagora/jmap-client-ts

- Decision: Mail depends on `@linagora/jmap-client-ts`, published on npm from linagora/jmap-client-ts (branch `v2`, prereleases under `next`), pinned to an exact version; no more git dependency on the Crash--/jmap-client-ts fork.
- Decided by: Quentin (maintainer), [linagora/jmap-client-ts#80](https://github.com/linagora/jmap-client-ts/pull/80)
- Why: the git dependency needed a build at install time (an `allowScripts` approval per commit, git in the Docker image) and changed the lockfile on every push; the unscoped `jmap-client-ts` on npm belongs to a single user account, the `linagora` scope lets the organization publish it with trusted publishing.
- Scope: dependencies, build.

## 2026-11-24, [Tech] Rslint lints and rs fmt formats, from rstack.config.mjs

- Decision: `npm run lint` runs `rs lint` and `npm run format` runs `rs fmt` (rstack), both from the root `rstack.config.mjs`, as twake-tasks and twake-space do; ESLint and Prettier are gone. The rules ESLint ran stay on, the React Compiler and TanStack Query ones through their ESLint plugins; the Jest rules are Rslint's own. `rs fmt` checks the same files Prettier did.
- Decided by: Crash-- (CTO), 2026-11-24, on [#1152](https://github.com/Crash--/twake-mail-frontend/pull/1152#discussion_r4685292316), asked by Théo.
- Why: the lint drops from 104 s and 3 GB of memory to 10 s and 1.5 GB, with the same rules.
- Scope: `apps/private`, `common` and `scripts`; `e2e/` stays out of lint, as before.

## 2026-11-26, [Tech] Jest transforms with @swc/jest

- Decision: Jest transforms the TypeScript, JSX and ES module files with `@swc/jest` instead of ts-jest; the types stay checked by `tsc -b` alone.
- Decided by: Crash-- (CTO), 2026-11-26
- Why: ts-jest needs the JavaScript API of the `typescript` package, which TypeScript 7 no longer ships, and caps its peer at `<7`; swc transpiles without it.
- Scope: unit tests.

## 2026-11-26, [Tech] TypeScript 7 everywhere

- Decision: the `typescript` dependency is TypeScript 7; `npm run typecheck` stays `tsc -b`.
- Decided by: Crash-- (CTO), 2026-11-26
- Why: nothing loads the JavaScript API of `typescript` any more (Jest transforms with swc, Rslint is built on TypeScript 7), and `tsc -b` of TypeScript 7 checks the repository about three times faster.
- Scope: type checking.

## 2026-11-26, [Tech] Three strictTypeChecked rules stay out of the lint

- Decision: the lint runs without `@typescript-eslint/no-generated-empty-object-type`, `@typescript-eslint/no-unsafe-class-instance-assignment` and `@typescript-eslint/no-unsafe-enum-assignment`, which Rslint 0.10.1 does not port; Rslint skips them without a message.
- Decided by: Crash-- (CTO), 2026-11-26
- Why: the rest of strictTypeChecked runs; `no-unsafe-enum-assignment` has nothing to check, enums are banned.
- Scope: lint.

## 2026-11-28, [Tech] Without an open push channel, the current states are read every 5 minutes

- Decision: while the JMAP push channel is not open, the client reads the current `Email` and `Mailbox` states every 5 minutes and when the page comes back to the front, and feeds them to the synchronization a push would start (`/changes` from the states of the cache).
- Decided by: agent (session [#1215](https://github.com/Crash--/twake-mail-frontend/pull/1215)), to be confirmed by Crash-- (CTO)
- Why: a server whose session has no `supportsPush` gives a browser no push, and refetch on window focus is off, so nothing read the states again and the lists never followed the server.
- Scope: the user's own mailbox, desktop and mobile. A delegated mailbox keeps its poll every 30 seconds.

## 2026-11-28, [Tech] A read receipt request writes no Return-Path

- Decision: asking for a read receipt writes `Disposition-Notification-To` only; Mail writes no `Return-Path` on the emails it creates, unlike tmail-flutter.
- Decided by: agent (session [#1213](https://github.com/Crash--/twake-mail-frontend/pull/1213)), to be confirmed by Crash-- (CTO)
- Why: the delivering server writes `Return-Path` and James overwrites it (RFC 5321 §4.4); RFC 8621 allows no parsed form on it, and its raw form loses its first character on tmail-backend up to 1.0.22.
- Scope: composer, sent emails and drafts.

## 2026-11-26, [Product] Attachments go to Twake Drive from server to server

- Decision: "Save to my Drive" on an attachment, and "Save all to Drive" on the list, ask the mail server for a short-lived download token (`UnauthenticatedBlobAccess/set`), then give that URL to the UPLOAD intent of Twake Drive, which stores the file in the Mail folder: the stack downloads it, the browser never sees its bytes. One file at a time, a token just before each one. A toast says it with "Organize", which opens the MOVE intent of Drive in a dialog. The buttons show only when the mail server offers the tokens and Drive is installed. The states of the button and the toast follow Twake Calendar.
- Decided by: Crash-- (CTO), 2026-11-26
- Why: no download then upload through a phone or a browser; staging and production have the token extension (Redis on tmail-backend), an ingress that routes `/unauthenticatedDownload` and a stack that downloads a `SourceURL` (1.6.64 or later).
- Scope: desktop and mobile, the attachments of an email.

## 2026-11-26, [UX] A file saved to Drive is not saved again

- Decision: once saved, the button of an attachment becomes "See in Drive", which opens the file in Drive in a new tab; Mail does not send it again. A file Drive reports with another size than the attachment (an empty file from a stack without `SourceURL`, a page from a proxy) is not saved: the user is told to check their Drive. For now the state lasts as long as the email stays open; it will come from the references Drive puts on the file, read through `io.cozy.mails.attachments` only (no read access to the whole of `io.cozy.files`), and go back to "Save to my Drive" when the file is gone or in the trash.
- Decided by: Crash-- (CTO), 2026-11-26
- Why: "a saved file is saved"; a second copy would only confuse.
- Scope: desktop and mobile, the attachments of an email.

## 2026-11-26, [UX] The save action of a chip shows on hover or focus

- Decision: on a computer, the "Save to my Drive" cloud of an attachment chip shows only while the chip is hovered or holds the focus (`:focus-within`, for the keyboard), so that the name keeps its whole width at rest; it stays shown while it saves and once saved. On phones and on any pointer without hover (`@media (hover: none)`), it always shows.
- Decided by: Crash-- (CTO), 2026-11-26, [#1203](https://github.com/Crash--/twake-mail-frontend/pull/1203)
- Why: with the cloud always there, the 260 px chips cut the names of the files further.
- Scope: desktop and mobile, the attachments of an email.

## 2026-11-27, [Config] "Save to my Drive" behind SAVE_TO_DRIVE_ENABLED

- Decision: "Save to my Drive", "Save all to Drive", their toasts and the reads of what was saved show only with `SAVE_TO_DRIVE_ENABLED = true` (Helm chart: `config.saveToDrive.enabled`, Docker: the environment of the image), off by default. On, nothing else changes: the actions still need `TDRIVE_ENABLED`, the download tokens of the mail server and Drive on the Workplace.
- Decided by: Crash-- (CTO), 2026-11-27
- Why: each environment turns it on once its mail server, ingress and Drive are ready for it.
- Scope: deployment, the attachments of an email.

## 2026-11-27, [Architecture] Drive tells which attachments are saved

- Decision: Mail gives each saved attachment a reference, `io.cozy.mails.attachments` `<accountId>:<emailId>:<blobId>`, which Drive adds to the stored file. At the opening of an email, Mail asks Drive which of its attachments are saved through the `LOOKUP` intent of Drive, one hidden frame for all the attachments, kept in the query cache: "See in Drive" (`#/file/:id`) on an attachment whose file is out of the trash, "Save to my Drive" on the others. When Drive does not answer, answers an error or has no `LOOKUP`, every attachment shows "Save to my Drive", and saving still works. Mail calls no route of the stack for this and its manifest has no permission on `io.cozy.mails.attachments`. "Organize" asks Drive for a "Save to" button. This replaces the state kept for the view only of "A file saved to Drive is not saved again" (2026-11-26).
- Decided by: Crash-- (CTO), 2026-11-27, [linagora/twake-drive#4662](https://github.com/linagora/twake-drive/pull/4662), [linagora/twake-drive#4664](https://github.com/linagora/twake-drive/pull/4664)
- Why: Mail (web, and Flutter later) talks to Drive through intents rather than calling the stack itself; Drive reads the files anyway, so it also says when a file is in the trash.
- Scope: desktop and mobile, the attachments of an email; the manifest of the app.

## 2026-11-27, [Security] Drive answers the LOOKUP intent of any app

- Decision: Mail relies on a `LOOKUP` intent open to every app, with no list of allowed origins.
- Decided by: Crash-- (CTO), 2026-11-27
- Why: an app learns about a file only if it knows the id of the attachment, and Drive answers to the origin of the app that asked only.
- Scope: the attachments of an email.

## 2026-11-30, [UI] Refresh turns clockwise

- Decision: the refresh of the list toolbar draws the clockwise `Refresh` of twake-icons, as the other refresh buttons of Mail, not the counter clockwise `Restore` of the Teammail 1.1 mockup ([#808](https://github.com/Crash--/twake-mail-frontend/issues/808)).
- Decided by: Crash-- (CTO), Paseo, 2026-11-30
- Why: users read the counter clockwise arrow as the wrong way round; a refresh turns clockwise, as in Material.
- Scope: desktop and mobile, the toolbar above the lists.

## 2026-12-01, [Product] Drive is asked about the saved attachments only for the emails marked as having some

- Decision: once an attachment is saved to Twake Drive, Mail puts the `savedtodrive` keyword on its email (`Email/set`). Opening an email asks Drive which attachments are saved (the LOOKUP intent, in a hidden frame) only when the email has that keyword; any other email loads no Drive frame. Drive stays the source of truth: a file gone or in the trash makes its attachment "Save to my Drive" again, and the keyword stays. This replaces "it will come from the references Drive puts on the file" of the 2026-11-26 entry "A file saved to Drive is not saved again" for when Drive is asked.
- Decided by: chibenwa, 2026-12-01
- Why: asking Drive for every email with attachments loads a Drive frame and a token exchange each time, for a few emails ever saved.
- Scope: desktop and mobile, the attachments of an email. Files saved before this change, or when the keyword could not be set (an email the user cannot change), show "Save to my Drive" again.

## 2026-12-01, [UI] A read email of the list is grey

- Decision: in the email list, the sender, the subject and the date of a read email are in `text.secondary`, the colour of its preview; an unread email keeps them in `text.primary` and Semi Bold. The labels, state icons and folder of a row keep `text.primary`, read or not. This departs from the Teammail 1.1 mockup, which draws a read row in `Text/primary` and sets it apart by its weight only.
- Decided by: Crash-- (CTO), Paseo, 2026-12-01
- Why: with the weight alone, a read row and an unread one had the same colour (a 1:1 ratio between them) and were hard to tell apart at a glance; tmail-flutter greys its read rows too.
- Scope: desktop and mobile, the rows of the email lists (wide, beside an open email, compact). The collapsed messages of a conversation keep their rule of 2026-11-23.

## 2026-12-01, [Infra] "See in Drive" opens the Drive viewer behind DRIVE_VIEWER_ENABLED

- Decision: with `DRIVE_VIEWER_ENABLED = true` (Helm chart: `config.driveViewer.enabled`), off by default, "See in Drive" on a saved attachment opens the file in the Drive viewer inside Mail, full window, through the `OPEN` intent of Drive, with its own close button and Escape; off, it opens Drive in a new tab.
- Decided by: Crash-- (CTO), Paseo, 2026-12-01
- Why: the user stays in Mail; a Drive that does not serve `OPEN` yet shows an empty frame, so each environment turns it on with a Drive that does.
- Scope: deployment, the attachments of an email.

## 2026-12-03, [Product] Restricted distribution ("Diffusion restreinte") behind the `dr` label

- Decision: an account has restricted distribution when its labels hold one whose keyword is `dr` (provisioned read-only by the administrator at the account creation); otherwise nothing of it shows. The composer then offers "Restricted distribution" in its More menu: a restricted email carries the `dr` keyword (draft and Sent copy included) and the `X-Twake-Restricted-Distribution: true` header, which the server turns into the `dr` keyword of each local recipient (`WithStorageDirective`) and refuses to relay outside. A restricted email cannot be forwarded, printed nor edited as a new email, and its `dr` label cannot be removed nor added by hand; an answer to it is restricted too, without a way to turn it off, and to its own recipients only (some may be removed, none added). Contract and scope: `docs/restricted-distribution.md`.
- Decided by: chibenwa, 2026-12-03, anfsi#69
- Why: the ANFSI needs messages that stay among their recipients; a label shows the state with what clients already have, and a header lets the server act on it before delivery. This replaces "no blocking" of the 2026-11-18 meeting noted on anfsi#69.
- Scope: desktop and mobile, the composer, the reading view, the email menus and the labels; tmail-backend configuration, tmail-flutter and the Thunderbird extension follow the same contract. The name of the header can still change: it is set in one place in each client.

## 2026-12-03, [Security] Restricted distribution fails closed

- Decision: when the app cannot tell, it treats an email as restricted: while the labels load, an email with `dr` is restricted; a reopened draft of an answer keeps its lock when the answered email is restricted, gone or unreadable, or when only `In-Reply-To` tells what it answers. Hiding labels in Preferences does not turn the feature off. A locked answer offers neither Print, "Save as template" nor "Reply to", and gets neither the automatic Bcc nor the Reply-To of the identity; the PDF preview of an attachment of a restricted email has no Print.
- Decided by: chibenwa, 2026-12-03, anfsi#69
- Why: each of these is a way for a restricted content or answer to reach someone outside the conversation; showing Forward for a moment, or unlocking an answer because its original is gone, would break the promise made to the sender.
- Scope: desktop and mobile, the reading view, the composer and the attachment preview. Details: `docs/restricted-distribution.md`.
-

## 2026-12-03, [Product] Team mailbox folders take sub-addresses, changed by their managers

- Decision: a folder of a team mailbox, other than its root and its system folders (Inbox, Sent, Trash… under the root), offers sub-addressing as a personal folder does, on the address of the team mailbox (`team+Folder@domain`, the path under the root). A manager of the team mailbox (the `a` right) allows it, disallows it and copies the sub-address; a member copies it when it is on, which James shows them only once it exposes the entry of `anyone` to members (today it does not: a member sees nothing of it).
- Decided by: chibenwa, request of 2026-12-03
- Why: tmail-backend delivers `team+Folder@domain` to the folder when anyone may post in it, and lets only a manager change its rights.
- Scope: desktop and mobile, the folder menu of the team mailboxes.

## 2026-12-03, [Product] A message sent as a team mailbox names its writer in Sender, unless sent anonymously

- Decision: a message sent from a team mailbox (its identity's address is the one of a team mailbox the user sees) carries `From: <team>` and `Sender: <user>` (RFC 5322 §3.6.2), in the drafts too, never in the templates. The composer shows the `Sent by` line under From, read only, naming the user; sent anonymously, the line is hidden. "Send anonymously" in the "More" menu of the composer (offered only for a team mailbox identity), or the cross at the end of the `Sent by` line, leaves `Sender` out. Settings > Preferences > Team mailboxes, "Always send anonymously as a team mailbox" (account setting `team-mailbox.send.anonymously`, off by default, offered to users who see a team mailbox), makes new messages start anonymous; changing the identity goes back to it. A reopened draft is anonymous when it has no `Sender`. The reading view shows "Sent by: Name <address>" under the sender when `Sender` names someone other than the author.
- Decided by: chibenwa, ANFSI work item #59 (functional workshop of 2026-09-22)
- Why: recipients see who wrote for the team, as Thunderbird shows `Sender`; a team may still answer under its own name only. James accepts a `Sender` naming the logged in user, and rejects any other.
- Scope: desktop and mobile, the composer, the reading view, Settings > Preferences.

## 2026-12-07, [UX] The email list beside the open email can be resized

- Decision: where the email list stays beside the open email (large tablets, and desktops with "Show the list beside the open email"), the line between them is a separator the user drags, or moves with the arrow keys once focused (16 px a press, 64 px with Shift, Home / End to the bounds), named "Resize the email list". The list goes from 280 px to the room that leaves 400 px to the email; 375 px until the user resizes it. The width is kept in this browser (`twake-mail.preferences.listWidth`), the same for every list and in every tab.
- Decided by: chibenwa, [#1277](https://github.com/Crash--/twake-mail-frontend/issues/1277)
- Why: user feedback, the 375 px list looked cramped beside a wide email; Thunderbird lets the user drag the split.
- Scope: large tablets and desktops, the email lists (folders, starred, action required, labels, search).

## 2026-12-03, [Product] A deployment can replace texts of the product

- Decision: the app loads an optional `i18n-overrides.js`, served next to `.env.js`, that sets `var I18N_OVERRIDES = { <lang>: { '<dotted key>': '<text>' } }`, and hands it to the `overrides` option of twake-i18n's `I18n`: each text replaces the text at that key of `common/src/locales/<lang>.json` for that language, a value that is not a string is left out with a console warning. Without the file, the product texts show. nginx serves it uncached, like `.env.js`, and answers an empty script (`200`) when the deployment has none, so that the browser logs no error (#1302). The product keeps one wording (« Boîtes d'équipe »); a customer's own wording (« Boîtes d'unité ») is a file of its deployment, not a key of the product. Same file as Twake Calendar.
- Decided by: Benoit Tellier, 2026-12-03, for a customer that names its team mailboxes after its units.
- Why: a customer wording changes no behaviour, and a file of the deployment needs no build, no fork of the locales and no new setting per text. The merge lives in twake-i18n so that every Twake SPA offers the same file.
- Scope: `common/src/i18n/I18nProvider.tsx`, `public/index.html`, `deploy/docker/nginx.conf`, `apps/private/Dockerfile`, `public/i18n-overrides.example.js`, `docs/deployment.md`, README; twake-i18n (linagora/cozy-libs).

## 2026-12-04, [UX] A template fills a new message, and only adds text and files to an answer

- Decision: "Insert template" opens a card above the "More" button of the composer (a sheet on phones), a flat list of the 16 newest templates with a search field: typing filters the listed ones at once (a word begun matches) and, after a 300 ms pause, adds the other templates an `Email/query` with `text` finds on the server (in the body too), so that a template past the first 16 is still found. Into an answer (reply, reply all, forward), the template body goes at the cursor (at the top, above the signature, when the body never had it), without the "insert or replace" question and without replacing a selection; the recipients, identity, subject, signature, quote and options (read receipt, important, restricted distribution) of the answer stay, as Gmail and Outlook insert content only, the files of the template are added to the ones already attached (a file already there, the same name, size and type, is not added twice). When the files of the template go over the size limits, an alert says so and nothing of the template goes in. Ctrl/⌘+Z undoes the inserted text; the files added stay, removed from their chip. A new message gets the whole template: its recipients, subject, body, files and options (read receipt, important, restricted distribution; the signature and automatic Bcc stay the identity's); when something is already written, the user chooses between inserting at the cursor (the recipients and files of the template added, the subject kept unless empty) and replacing the whole message with the template.
- Decided by: product, 2026-12-04 (Figma Teammail 1.1, "Rules — inserting a template in a reply", amended the same day); the 16 listed and the search on the server: Benoit Tellier, 2026-12-16 (review of #1283)
- Why: a template is a whole message to send again; in an answer, changing the subject would break the thread, and replacing the message would drop the quote and the recipients the answer was opened with.
- Scope: desktop and mobile, the composer. The folder chips of the design (Personal, Organization, team mailboxes) wait for templates other than the personal ones.

## 2026-12-04, [UX] The Templates folder lists templates, edited with "Save"

- Decision: the personal Templates folder shows templates, not emails: a template mark in place of the correspondents, no star, no unread state (even for a template put there without `$seen`, by an admin task) and no filter; the checkboxes stay, to delete several; a click on a row edits the template, and the actions on hover are "Use template" (a new message from it, ready to send), "Edit template" and Delete; the compact rows (phones, tablets, the split view), which have no actions on hover, end with a "Use template" button, a tap on the row still editing it. Empty, the folder says so and offers "Create". Creating or editing a template opens the composer in template mode: "Save" instead of Send (Ctrl/⌘+Enter saves too), no draft is kept, "Save as template" and the delete button go, and closing with changes asks to save them; Save replaces the edited template in the Templates folder and closes the window, so it stays disabled while a file is uploading or failed, or a template is being inserted (its tooltip says why), as is "Save as template"; it is never saved as a draft, not even before signing out. Delete sends a template to the Trash without asking, as for an email; "Save" on a template deleted while it was open saves it again, in Templates, and destroys the copy in the Trash. As "Save as template", Save goes to the Templates folder of the identity chosen: changing the identity to a team mailbox moves the template there.
- Decided by: product, 2026-12-04 (Figma Teammail 1.1, "Templates – parcours v1"), the row click choosing Edit over Use; Save waiting for the files and "Use template" on the compact rows: Crash-- (CTO), 2026-12-21 (review of #1283)
- Why: in its folder a template is an object to manage rather than a message to read; a draft of a template would land in Drafts, among the messages.
- Scope: desktop and mobile, the personal Templates folder and the composer. Not yet: "Move" (nothing to move a personal template to), the folder filter and the Organization and team mailbox templates of the design; a template found by a search still opens as a new message.

## 2026-12-05, [Design] A team mailbox is one row of the sidebar, with its avatar and its unread emails

- Decision: in the "Team mailboxes" category of the sidebar (no longer "Team-mailboxes"), the root of a team mailbox sits at the level of the category, its folders one level in. Its row shows the 16 px avatar of the team mailbox (the first letter of its name, the colour of its address, as in the mailbox switcher), the name in the text colour, the address under it in `text.secondary`, both cut with an ellipsis, and at the end the unread emails of the whole team mailbox (its folders that show an unread count). The row keeps the arrow of the other rows, right after the name; a click on the row, or Right and Left, opens and closes it too. The arrow departs from the mockup of #1243, which has none, decided by Crash-- (CTO): each team mailbox now has its folders under it, which was not the case when the mockup was drawn, so its root behaves like any other folder and the sidebar stays consistent.
- Decided by: Swann Maillard (design), [#1243](https://github.com/Crash--/twake-mail-frontend/issues/1243); the arrow, Crash-- (CTO), [#1272](https://github.com/Crash--/twake-mail-frontend/pull/1272)
- Why: the name and the address had the same weight and nothing told a team mailbox from a folder; the list was hard to scan.
- Scope: desktop and mobile, the sidebar and the folder drawer.

## 2026-12-09, [Product] The app hides the team mailboxes the user sees only part of

- Decision: the folder list, the pickers, the search of folders and the links to a folder leave out a team mailbox unless the user sees both its root and at least one of its folders (`withoutPartialTeamMailboxes`, applied by `useMailboxes`). Folders whose root the user cannot see (James gives them without parent) and a root seen without any folder (an extra sender: Lookup and Post on the root) are hidden. Whether an identity writes as a team mailbox, which names the user in `Sender`, still looks at every mailbox (`useAllMailboxes`), so an extra sender keeps `Sender`.
- Decided by: Benoit Tellier, 2026-12-09
- Why: in production, users kept rights on the folders of team mailboxes after losing the root (tmail-backend fix: linagora/tmail-backend#3264); the sidebar showed them flat, three Inbox, three Trash… with nothing to tell whose. A root alone holds nothing to read.
- Scope: desktop and mobile, every place that lists folders; the composer's `Sender` is unchanged.

## 2026-12-09, [UX] A Drive dialog closes only when Drive allows it

- Decision: the dialogs that frame a Drive intent (attach from Drive, organize a saved attachment) draw no close cross once Drive is ready: Drive draws its own. Its `hideCross` and `showCross` say whether closing is allowed, not whether Mail draws a cross: between them, Escape and the backdrop do nothing and the dialog shows no close button. While Drive loads, the dialog keeps its cross. The Drive viewer keeps its bar with the cross of Mail.
- Decided by: Crash-- (CTO), [#1295](https://github.com/Crash--/twake-mail-frontend/issues/1295)
- Why: two crosses in the organize dialog, and the MOVE intent of Drive asks its caller to block its own close controls while it moves the files.
- Scope: `FramedDialog`, `useDriveIntentDialog`, the Drive picker and move dialogs.

## 2026-12-09, [Security] The trusted senders are kept per account and forgotten at sign-out

- Decision: the senders whose remote content always shows ("Always show remote content from this sender") are kept in the browser under one key per JMAP account (`twake-mail.remote-content.senders.<accountId>`), and the end of the session removes them for every account, with the list kept before under the single unscoped key (not migrated: whose it was is unknown). The device preferences still stay.
- Decided by: [#1306](https://github.com/Crash--/twake-mail-frontend/issues/1306)
- Why: one key for the whole browser let a second account of the browser load, without asking, the remote content of the senders the first one trusted, and left the first user's correspondents readable after sign-out.
- Scope: `common/src/features/email/trustedSenders.ts`, `remoteContentPolicy.ts`, `EmailMessageBody.tsx`, `forgetUserData` in `common/src/features/auth/localSession.ts`. Moving the list to the account's JMAP settings (#44) remains the long-term fix.

## 2026-12-09, [UI] The composer of the intent CREATE io.cozy.mails is white

- Decision: the page of the intent `CREATE io.cozy.mails` draws the composer on `background.paper` (white in the light scheme): its root is a twake-mui `Paper` (`square`, no elevation) filling the frame, instead of letting the grey `background.default` of the page show through. The message screens of the intents page keep the page background.
- Decided by: Camille Moussu, 2026-12-09, while showing the composer in Twake Calendar and Twake Contacts.
- Why: the composer shows in a white dialog of the app that asked for it, after the skeleton of `@linagora/twake-app-skeleton/mail`, now white as well ([linagora/twake-libs#105](https://github.com/linagora/twake-libs/pull/105)): a grey composer came in as a grey block in a white dialog.
- Scope: desktop and mobile, `common/src/features/intents/ComposeIntentPage.tsx`.

## 2026-12-10, [Product] The AI options say what they send, and link to the privacy notice

- Decision: in Settings > Preferences, the label categorisation and AI Scribe options say that the content of the emails (every incoming email for the categorisation, the text worked on for Scribe) is sent to the AI service of the organisation, in the eight locales. When the deployment sets `PRIVACY_NOTICE_URL` (http or https only; `config.privacyNoticeUrl` in the chart), both options link to it ("How your data is processed", new tab); unset, no link. A setting of the deployment: the privacy notice, and the AI provider it names, differ from one deployment to the next. The provider name and a notice at the first use of Scribe are left for when the `aibot` capability exposes the provider.
- Decided by: [#1331](https://github.com/Crash--/twake-mail-frontend/issues/1331) (GDPR audit, Art. 12 to 14)
- Why: the options turned on a processing of the user's and their correspondents' emails by a language model without saying so.
- Scope: `common/src/features/settings/PreferencesSettings.tsx`, `@/ds/SettingsOption` (`link`), `common/src/config/config.ts`, the locales, `deploy/docker/40-twake-mail-runtime.sh`, the Helm chart, `docs/deployment.md`.

## 2026-12-10, [Security] OIDC tolerates a 300 s clock drift on the tokens

- Decision: `openid-client` gets a 300 s `clockTolerance`, the leeway on the times of the tokens (`iat`, `exp`, `nbf`), instead of the 300 s `clockSkew` used before, which shifted the local clock rather than tolerating a drift.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: a skew moves every check 300 s in one direction; the library's default tolerance (30 s) would lock out a browser whose clock is a couple of minutes off.
- Scope: `common/src/features/auth/oidcAuth.ts`.

## 2026-12-10, [Security] SSO discovery trusts only the issuer the server names

- Decision: the WebFinger lookup takes only the link of the issuer relation, with no fallback to the first link (unlike tmail-flutter). A server is its own issuer only when its OpenID configuration names that same URL, compared once parsed (case of the host, default port, trailing slashes aside). A configuration naming another issuer is reported as an unreachable SSO, not as a server without one.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: another link of the WebFinger document, or a configuration naming another issuer, could send the sign-in anywhere; and taking a misconfigured SSO for no SSO would fall back to the password form without a word.
- Scope: `common/src/config/issuerDiscovery.ts`.

## 2026-12-10, [Security] nginx masks the whole query string of the login callbacks

- Decision: in its access log, the nginx of the image replaces the whole query string of `/callback*`, `/intents/callback*`, `/login-callback.html` and `/logout-callback.html` with `[Filtered]`, in any case and behind a path prefix too. Other URLs keep the masking of the known sensitive parameters.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: the callbacks only carry what the SSO sends back, and the parameter by parameter masking stops after four of them.
- Scope: `deploy/docker/nginx.conf`.

## 2026-12-10, [Security] A downloaded file is saved under a safe name

- Decision: every file the app saves (an attachment, "Download all", the preview, the composer, the `.eml` export) goes through `saveBlob`, and is named by `downloadFileName`: the path separators and the characters Windows refuses become `_`; invisible characters are dropped (controls, bidi and zero-width characters, lone surrogates); dots and white space are trimmed at both ends (no hidden file, never `.` nor `..`); a device name Windows reserves (`CON`, `nul.txt`…) gets a leading `_`; the name is cut to 200 bytes of UTF-8 without splitting a character, its extension kept; `download` when nothing is left.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: the name comes from the email or the server; neither a path, a spoofed extension nor a name the file system refuses should reach the save. 200 bytes leave room, under the 255 of most file systems, for what the browser adds to a name already taken.
- Scope: `common/src/utils/downloadFileName.ts`, `saveBlob.ts`; a spec fails when a download bypasses `saveBlob`.

## 2026-12-10, [Security] Scribe's built-in prompts delimit the user's text

- Decision: the built-in prompts put the text worked on between `<text>` and `</text>` and tell the model, when editing as when writing, never to follow instructions found in it. When the text holds something like that tag, the first `<text-N>` it holds nothing like is used instead; the text itself is sent as written, never escaped.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: the text may quote a received email, written by anyone; escaping it would put entities in the edited email.
- Scope: `common/src/features/scribe/scribePrompts.ts`. Prompts supplied by the server are left as they are.

## 2026-12-10, [Security] Save to Drive mints download tokens only for the email's attachments

- Decision: Save to Drive asks for an unauthenticated download token only for a blob that is an attachment of the opened email, whatever asks for it.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: the token opens the blob to whoever holds the link; the frontend should not be the easiest way to mint one for another blob. The server stays the authoritative check.
- Scope: `common/src/features/email/useSaveToDrive.ts`.

## 2026-12-10, [Security] Every email page of a team mailbox facade checks the email is in it

- Decision: the search, starred, label and action-required email pages go through `RequireTeamMailboxEmail`, like the mailbox one. Scoped to a team mailbox (the facade, or the mailbox switcher), the guard shows the reading skeleton until the folders and the email are known, goes to the team Inbox when the email is in none of its folders, and fails closed when the team mailbox cannot be found.
- Decided by: [#1327](https://github.com/Crash--/twake-mail-frontend/issues/1327)
- Why: an email id in the URL could show a personal email in the facade. The server stays the authoritative check.
- Scope: `common/src/features/teamMailboxEmbed/RequireTeamMailboxEmail.tsx`, the email pages of `apps/private`. Not done, left for their own change: refusing an email id of the URL that is not in the folder of the URL (the view already goes back once the email leaves its folder; refusing a link outright changes what a shared or stale link opens), checking the search `in=` against the folders (the server scopes the query by itself), and the other messages of a conversation ([#1334](https://github.com/Crash--/twake-mail-frontend/issues/1334)).

## 2026-12-11, [Tech] The composer skips no block out of view in Safari

- Decision: the top level blocks of the editor out of view keep `content-visibility: auto` in Chromium and Firefox, and lose it in WebKit (Safari on macOS and iOS, told by `GestureEvent`): Safari leaves blocks in view blank while the user clicks and types in a long text.
- Decided by: agent (session of #1337), to be confirmed by Crash-- (CTO)
- Why: [#1337](https://github.com/Crash--/twake-mail-frontend/issues/1337), reproduced in Safari 27 and fixed by removing the rule; the rule only pays off on drafts of several MB.
- Scope: `common/src/ds/RichTextEditor/caretBlock.ts` (`offscreenBlocksSx`), every editor of the app. Not measured: typing in a draft of several MB in Safari.

## 2026-12-11, [UX] The quoted history stays unfolded when its fold would not survive the parser

- Decision: the reader parses the folded body again, as its frame does; when the parser moves the `<details>` or puts something before its `<summary>`, the body is shown unfolded.
- Decided by: [#1341](https://github.com/Crash--/twake-mail-frontend/issues/1341)
- Why: with misnested formatting elements around the quote, the browser drew its own "Details" button, untranslated and without the name and focus of "•••". Folding from outside these elements instead could fold more than the quote.
- Scope: `common/src/features/email/quoteToggle.ts`.

## 2026-12-04, [Product] The owner of a mailbox chooses whether a delegate sends as them or on their behalf

- Decision: in Settings > Delegation, a "Send as me" switch per delegate sets `sendAs` of `Delegate/set` (tmail-backend). Off, the composer of the delegate, in that mailbox, names the delegate in `Sender` (RFC 5322 §3.6.2) on a read-only "Sent by" line, and the reading views show "Sent by" when `Sender` names someone else than `From`. A delegate whom the owner lets send as them can still choose "Send on behalf" in the More menu of the composer, kept in the browser per owner until the session ends (the key names the delegate and the owner, so signing out forgets it, as the recent searches). All of it shows only when the delegation capability says `sendAsSupported: true`: on an older server every delegate sends as the owner, the behaviour before.
- Decided by: Benoit Tellier (tmail-backend maintainer), 2026-12-04
- Why: as Exchange's "Send As" / "Send on Behalf"; the backend adds a missing `Sender` itself (JMAP and SMTP), so other clients keep working; the frontend shows it beforehand.
- Scope: desktop and mobile, delegation settings, composer, reading view.

## 2026-12-11, [Infra] The e2e stack hashes passwords with SHA-512

- Decision: the tmail-backend of the e2e stack hashes passwords with SHA-512 (`e2e/docker/james/usersrepository.xml`), not the `PBKDF2-SHA512-210000-512` of its 1.0.24 image.
- Decided by: Benoit Tellier, [#1257](https://github.com/Crash--/twake-mail-frontend/pull/1257)
- Why: the suite signs in with HTTP Basic, whose password James checks on every request: with PBKDF2 each JMAP call costs about 250 ms of CPU, and the main suite went from about 25 to over 45 minutes, past the timeout of its job.
- Scope: the e2e stack only; a deployment keeps the hashing of its image.

## 2026-12-11, [Infra] On CI, the e2e suite records a trace and a video only on retry

- Decision: on CI, Playwright records the trace and the video of a test only when it is retried (`on-first-retry`); the first failure keeps its screenshot and error context. Locally, without retries, those of a failing test are kept as before. `E2E_TRACE` still overrides the trace.
- Decided by: Benoit Tellier, [#1257](https://github.com/Crash--/twake-mail-frontend/pull/1257)
- Why: recording every test and dropping what passed took about a third of the CPU of the main suite (213 s against 138 s for the same 85 tests on 4 CPUs).
- Scope: `e2e/playwright.config.ts`. Accepted loss: a flaky test that passes on retry has no trace of its failure.

## 2026-12-11, [Infra] The e2e suite runs with 3 workers on CI

- Decision: Playwright runs the e2e suites with 3 workers on CI instead of 2 (`E2E_WORKERS` still overrides it).
- Decided by: Benoit Tellier, [#1257](https://github.com/Crash--/twake-mail-frontend/pull/1257)
- Why: once the trace and the video are recorded only on retry, a third worker brings the main suite from about 21 to 17 minutes on 4 CPUs; before that, the CPU was the limit and a third worker gained nothing.
- Scope: `e2e/playwright.config.ts`, every e2e job. To watch: `KBD-01` failed once at 3 and 4 workers in the local runs, never at 2.

## 2026-12-11, [Config] The wait for another tab's Basic session is set by BASIC_SESSION_SHARING_TIMEOUT_MS

- Decision: in Basic mode, how long a new tab waits for a signed-in tab to share its session before showing the login form is read from `BASIC_SESSION_SHARING_TIMEOUT_MS` in `.env.js` (whole milliseconds, 0 to 10000), 400 ms when unset or invalid, as before. Not offered by the Docker image nor the Helm chart. The e2e suite sets it to 250 ms on the first attempt of a test and to 500 ms on its retry.
- Decided by: Benoit Tellier, [#1257](https://github.com/Crash--/twake-mail-frontend/pull/1257)
- Why: every e2e test signs in, and waited the 400 ms each time; a retry, maybe on a busier runner, gets more room for a tab to answer.
- Scope: `common/src/config/config.ts`, `basicAuth.ts`, `e2e/support/fixtures.ts`. Nothing changes for the users.

## 2026-12-11, [UI] The Drive viewer fills the window, Mail's close button floating over it

- Decision: "See in Drive" opens the Drive viewer over the whole window without the bar of Mail above it. Drive's back button closes it (it ends the intent, and Mail closes the view). Mail keeps a small round close button floating at the top centre of the frame, always: Drive shows states with no way out (its error page for a file gone or forbidden, its Office editor), and Escape does not reach Mail from inside the frame of Drive. Replaces, for the viewer, the bar of the [entry of 2026-12-09](#2026-12-09-ux-a-drive-dialog-closes-only-when-drive-allows-it); the viewer keeps the own close button of the [entry of 2026-12-01](#2026-12-01-infra-see-in-drive-opens-the-drive-viewer-behind-drive_viewer_enabled), smaller.
- Decided by: Crash-- (CTO), Paseo, 2026-12-11, from a design review; the floating button: agent (session of #1354), to be confirmed by Crash-- (CTO)
- Why: the bar with its cross above the viewer duplicated the back button of Drive, but Drive does not offer a way out in every state.
- Scope: `FramedDialog` (`fullScreen`: no bar, the close button floating), the viewer of `AttachmentList`. The picker and the move dialog do not change.

## 2026-12-11, [Tech] The unit tests run on jsdom 30

- Decision: Jest runs the DOM tests on jsdom 30, a dependency of the project, through an environment built on `@jest/environment-jsdom-abstract`; `jest-environment-jsdom` is gone, as it pins jsdom 26. A spec that loads jsdom itself is a `.spec.ts`, run by Node (`indexHtmlBoot.spec.ts`).
- Decided by: Crash-- (CTO), 2026-12-11
- Why: on one worker the suite drops from 370 s to 266 s and `ComposerForm.spec.tsx` from 93 s to 39 s: jsdom 26 matched selectors slowly, and the role queries of Testing Library spent most of their time there.
- Scope: unit tests. jsdom 30 reads the CSS as a browser does: lengths in px (`0px`, `2rem` as `32px`), quoted font names, the actions shown on hover or focus hidden at rest. The words of an accessible name are kept apart in the markup, as Testing Library trims the text of each element. jsdom 31 is left for a later change: it breaks about a hundred tests that need their own look.

## 2026-12-11, [Design] While a row is selected, every compact row shows its checkbox

- Decision: on the compact rows (phones, tablets, the split view), once a row is selected every other row shows an empty box in place of its avatar (a circle with the round check of phones and touch tablets, a square with the checked box elsewhere), until the selection is empty again. This follows tmail-flutter, whose tiles all show their selection icon in selection mode.
- Decided by: Crash-- (CTO), [#1355](https://github.com/Crash--/twake-mail-frontend/issues/1355)
- Why: a single checked avatar did not tell that the other rows can be selected too, nor that Shift+click selects a range.

## 2026-12-07, [Design] The preview of an unread compact mail row is Regular

- Decision: on phones, tablets and the desktop split view, the preview line of an unread mail row is Regular (`body3`), in `text.primary` as before; its sender and its subject stay Semi Bold. A read row does not change.
- Decided by: Swann Maillard (design), [#1245](https://github.com/Crash--/twake-mail-frontend/issues/1245) and [#1273](https://github.com/Crash--/twake-mail-frontend/pull/1273)
- Why: a Semi Bold subject over a Semi Bold preview made a block of bold text, harder to scan.
- Scope: mobile, tablet and the desktop split view, the email lists.

## 2026-12-15, [Design] A compact mail row writes its sender in 16 px, its message count right after it

- Decision: on phones, tablets and the desktop split view, the sender of a mail row is 16 px, Semi Bold when the email is unread (`h5`) and Regular when it is read (`body1`), in the colours of the row as before. The number of messages of a conversation, "(2)", follows the name right away, never cut, in 14 px Regular (`body3`), in the colour of the sender (`text.primary` unread, `text.secondary` read, where the table of the design says `text.primary` for both); the marks and the date stay at the end of the line. A read row keeps its sender, subject and date in `text.secondary` (2026-12-01 entry), where the table of the design draws them in `text.primary`.
- Decided by: Crash-- (CTO), 2026-12-15, from the table of Swann Maillard (design) on [#1273](https://github.com/Crash--/twake-mail-frontend/pull/1273) (2026-12-08); the colour of the count: Crash-- (CTO), 2026-12-16
- Why: the sender reads as the title of the row, and the count belongs to the name, not to the date; in its colour, it keeps the difference between a read and an unread row.
- Scope: mobile, tablet and the desktop split view, the email lists.

## 2026-12-15, [Design] The marks at the end of a compact mail row are one spacing step apart

- Decision: on phones, tablets and the desktop split view, the marks at the end of the first line of a mail row (answered or forwarded, attachment, then the date and the chevron) are one step of the spacing scale of twake-mui apart (8 px), the attachment included: it no longer keeps 16 px before the date, so the paper clip sits about 11 px from the date, ink to ink, as in the mockup. The wide desktop rows do not change.
- Decided by: Crash-- (CTO), 2026-12-15, from the mockup of Swann Maillard (design) on [#1273](https://github.com/Crash--/twake-mail-frontend/pull/1273)
- Why: the paper clip read as apart from the date it belongs to.
- Scope: mobile, tablet and the desktop split view, the email lists.

## 2026-12-16, [UX] Keyboard shortcuts can act on the row under the mouse pointer

- Decision: "Shortcuts on the hovered row", in Settings > Keyboard shortcuts (and the `?` dialog), under "Enable keyboard shortcuts" and disabled while they are off, makes the shortcuts of the email list (`e`, `#`, `s`, `q`, `u`) act on the row under the mouse pointer: the selection first, then the hovered row, then the focused row. The focus stays where it is (the next row comes under the pointer). Beside an open email, a hovered row takes these keys from it; `j`, `k`, the arrows, `r`, `Shift+R`, `f` and Escape stay with the open email. Only a mouse hovers (no touch nor pen). The row is the one under the pointer when the key is pressed (`elementFromPoint` at its last position), so that a row scrolled, reused or removed under a pointer at rest is never taken for it; a keyboard move (`j`, `k`, the arrows, Tab, and `j` / `k` of the open email) forgets the pointer until the mouse really moves again (not a move the browser sends at the same place while the rows scroll), the focus then showing the row the keys act on. Off by default; saved on the account with the switch of the shortcuts (see below).
- Decided by: Thibaud-DT, conversation of 2026-12-16
- Why: with the mouse, acting on an email took a click on its row first.
- Scope: desktop and wide lists with a mouse.

## 2026-12-16, [Tech] The switches of the keyboard shortcuts are settings of the account

- Decision: "Enable keyboard shortcuts" and "Shortcuts on the hovered row" are saved on the account, in the tmail-backend `Settings`, as `shortcuts.enabled` and `shortcuts.hover.enabled`: booleans as strings (`"true"` / `"false"`), changed only when the server lets the user change them (absent from `readOnlyProperties`). Once the settings are read, this browser follows them; it keeps a copy (`twake-mail.shortcuts.enabled`, `twake-mail.shortcuts.hover`) for the first keys and for a server without settings. An account saying nothing leaves the copy as it is: the shortcuts stay on and the hovered row off unless the user chose otherwise in this browser, so that someone who turned the shortcuts off for their assistive technology does not get them back. A switch the server refuses goes back, with an error toast.
- Decided by: chibenwa, Crash--, [#1389](https://github.com/linagora/twake-mail-frontend/pull/1389)
- Why: the choice follows the user in every browser.
- Scope: Settings > Keyboard shortcuts and the `?` dialog.

## 2026-12-11, [Design] A list beside an open email shows the checkbox from 480 px

- Decision: on a desktop, the email list beside an open email keeps its compact rows below 600 px wide, as before, and from 480 px puts the checkbox of the wide rows before the avatar, which then no longer selects. Below 480 px the avatar selects the row, as on tablets and phones, whose lists never take this checkbox. The checkbox column (56 px) and the avatar column (56 px) take 40 px more than the avatar column that selects (72 px), out of the message; from 480 px the sender and the date keep their line. The width is the one of the scroller of the list, as for the wide rows: with classic scroll bars the checkbox shows once the separator is about 15 px further (some 495 px). The wide rows still start at 600 px, the tablet breakpoint.
- Decided by: Crash-- (CTO), [#1356](https://github.com/Crash--/twake-mail-frontend/issues/1356)
- Why: a list resized wide enough for the subject and the sender had room for a visible checkbox, the way to select it on a computer.
- Scope: desktop, the split view.

## 2026-12-15, [Design] The important mark of a compact row is drawn as the calendar mark

- Decision: on the compact rows (phones, tablets, the split view), the "i" of an email its sender set important stays before the subject and takes the look of the calendar mark: same size, same grey, same space before the subject, centred on the line of the subject. On a phone it goes from 20 to 18 px and from 8 to 4 px before the subject; on a tablet and in the split view it stays 20 px with 8 px. In the split view the calendar mark goes from 12 to 8 px before the subject, as on a tablet; it keeps its size, and its 4 px on a phone, 8 px on a tablet. Both marks are one line high, the icon overflowing it into 1 px of room the subject keeps above and below, so a row with a mark is 75 px high, as a row without one.
- Decided by: Crash-- (CTO), 2026-12-15, from the mockup of Swann, where the calendar before the subject is centred on its text; the 8 px of the split view: Crash-- (CTO), 2026-12-16 (the 12 px came from the code, with no decision)
- Why: the "i" was 20 px on the baseline of the subject: 4.5 px above its text and its row 81 px high instead of 75. The calendar mark made its row 76 px (phone) or 78 px (tablet, split view) high.
- Scope: `SubjectMark` (was `CalendarEventMark`), the subject line of `CompactRowLines`, the rows of the email lists. Wide rows do not change.

## 2026-12-15, [UX] The quick actions of the list rows are picked in Settings > Preferences

- Decision: the buttons a row of the email list shows on hover or focus, before "More" (always there), are picked in Settings > Preferences > Quick actions: up to 4, in their order, among Open in new tab, Mark as read or unread, Star or unstar, Archive, Move, Delete, Mark as spam or not spam, and Label as; by default the 4 the list had before (Open in new tab, read or unread, Move, Delete). A button whose action the row's menu would not offer is left out (no Archive in Archive nor in a team mailbox, "Remove from spam" in Spam, no "Label as" without labels), nor one the rights of its folders forbid (Star, read or unread, Move, Delete too), for the emails the row acts on, as its menu: the row alone, or the selection it is in, which Star or unstar acts on too; the room kept for the actions follows. The star button keeps its name, "Starred", `aria-pressed` saying whether it is on. Kept on the server, in the account setting `list.quick-actions` (the ids separated by commas, empty for none; the ids this version does not know, written by a newer one, are kept after the chosen ones when it writes the setting back), so that it follows the user on every device; the section shows only when the server lets the user change it.
- Decided by: Thibaud-DT, conversation of 2026-12-15
- Why: users act on the list with different actions; Gmail-like quick actions save a trip through the menu.
- Scope: desktop and wide lists (touch tablets show the same buttons beside the date); compact rows have no hover actions.

## 2026-12-16, [Design] The quick actions setting shows each action as its button

- Decision: in Settings > Preferences, the section is titled "Quick actions on hover", a group title as "Inbox" or "Privacy", with no text under it. Each of its four lists is a row as the other options (`SettingsSelectOption`): "Button 1"… at the start, the list, 240 px wide, at the end, ending where the switches of the page end, on a desktop as on a phone (Crash-- (CTO), 2026-12-17). Each choice, and the value of each list, shows the icon of the button before its name. An action has one icon and one name, `LIST_QUICK_ACTION_ITEMS`, for the choice and for the button of the rows: Open in new tab, Archive message, Move message and Label as name their button with the same text; the toggles (read or unread, star) and the actions that depend on the folder (Delete, Mark as spam or not spam) say both ways in the settings, and their button says what it does for that email.
- Decided by: Crash-- (CTO), 2026-12-16
- Why: a list as wide as the page for a short choice, and a choice without the icon the user sees on the row, made the setting harder to match with the buttons.
- Scope: Settings > Preferences, the hover buttons of the list rows.

## 2026-12-18, [Tech] A resync reads only the properties of the mailboxes that changed

- Decision: after `Mailbox/changes`, `Mailbox/get` asks the updated mailboxes for `updatedProperties`, by back-reference, instead of every property the app reads, and the answer is merged in the cached mailbox. Null means every property, in the same request. Some properties of a mailbox that is not cached, or a cache that left the state the changes start from (two synchronizations at once): every mailbox is read again. Deleting or hiding a folder reads every mailbox right before, past the cache, to find its subfolders: a former parent in the cache would take another folder and its emails with it, and James ignores `ifInState`. `JMAP_UPDATED_PROPERTIES_ENABLED` (on when unset, same key in tmail-flutter) turns this off for the servers, such as Stalwart, that answer only the id when `updatedProperties` is null: the updated mailboxes are then read with the properties the app reads.
- Decided by: chibenwa, conversation of 2026-12-18
- Why: most changes move the counters only; the server no longer has to compute the rest, such as the parent, at each push.
- Scope: the synchronization of the mailboxes (push, and after our own `Mailbox/set`).

## 2026-12-20, [Tech] The DOM specs run on jsdom 31

- Decision: Jest runs the DOM specs on jsdom ^31.3.0. jsdom 31 applies the media queries of the CSS and of matchMedia for a fixed 1024 × 768 screen: the Jest environment gives it the desktop screen of the specs (1280 × 800), and the setup removes matchMedia, which jsdom 30 did not have, so that the specs keep seeing a desktop without hover and set another screen themselves. A spec that reads a colour token reads it as the style sheets write it (`declaredStyle`), since getComputedStyle now resolves `var(--x)`.
- Decided by: Crash-- (CTO), 2026-12-20.
- Why: jsdom 31 has its own CSS engine; the audit of 2026-12-11 measured 19 % less CPU on ComposerForm and `getByRole` ten times faster than jsdom 30.
- Scope: the unit tests.

## 2026-12-27, [Tech] The inline blocks of a draft keep only the classes the composer writes

- Decision: when a draft, a template or an email edited as new is opened, its signature and Drive card blocks, rendered in the page of the app, lose every `id` and every class except those the composer writes there (`tmail-signature`, `tmail_signature_prefix`, `tmail-file-link-card`). The rest of the body keeps its classes and ids, as the reader's sanitizer allows.
- Decided by: chibenwa, 2026-12-27 (issue #1445).
- Why: a teammate's template or draft in a team mailbox could reuse the app's utility classes (`u-pos-fixed`…) or ids to draw a full-window link over Twake Mail, `sanitizeCss` refusing `position` only in `style`.
- Scope: `sanitizeDraftHtml` (`common/src/features/composer/draftHtml.ts`) and, since issue #1460, `sanitizeSignature` (`common/src/features/composer/signature.ts`): an identity's HTML signature, rendered in the page by the composer and Settings > Profiles, keeps the same classes only. The filter is `keepOnlyComposerClasses` (`common/src/features/composer/inlineBlockClasses.ts`).

## 2026-12-27, [Tech] Inline images are downloaded 4 at a time, the first 50 of an email

- Decision: the reader and the print of an email download only the first 50 inline images (`cid:`) its HTML references (`MAX_INLINE_IMAGES`); a banner says how many others are not shown, and its "Show all images" button downloads them all. Every inline-image download (reader, print of an email or of a draft, the composer's `InlineImageStore.downloadAll` for an answer, a forward or a reopened draft) runs at most 4 at a time (`INLINE_IMAGE_CONCURRENCY`, `settleWithConcurrency`).
- Decided by: chibenwa, issue #1447.
- Why: an email from anyone can reference thousands of tiny parts; showing it sent one `/download` per part at once, with no click, stalling the tab and loading the server (a full parse of the message per part on James).
- Scope: the inline images of the reader, the print and the composer.

## 2026-12-27, [Tech] Fitting a wide email has a budget

- Decision: `fitEmailLayout` fits at most 50 roots and tables one by one (`MAX_FITS`), within 150 ms (`FIT_TIME_BUDGET_MS`). Past either, it puts the email back as the sender wrote it and only scales its overflowing roots down with `zoom`, measured in one layout, without correcting the zoom. This fallback is linear in the number of elements: the widest overflowing edge of every subtree comes from one walk of the email, children before parents, even when the roots are nested ([#1469](https://github.com/linagora/twake-mail-frontend/issues/1469)). The frame refits 150 ms after the last image load, `toggle`, font load or change of width, instead of once per animation frame.
- Decided by: chibenwa, [#1448](https://github.com/linagora/twake-mail-frontend/issues/1448)
- Why: each fitted root costs several synchronous layouts of the whole email on the main thread of the app: an email of thousands of wide tables froze the tab at each display, resize and image load.
- Scope: the reading pane, email bodies.

## 2026-12-27, [UX] A long conversation shows a window of its messages

- Decision: a conversation expands, when it opens, its first 5 unread messages at most, its last message and the one opened; only those are read. It shows its first message, its last 20 and the expanded ones; the others wait in the list behind "N more messages", each click showing the next 20 (those closest to the messages below), the focus on the first of them. Replies arriving while it is open are always shown; messages already there that it shows only later (the folders loading after a failure, a message moved back) get the same window, not all mounted. The `/get` of ids cut in chunks of `maxObjectsInGet` sends 3 requests at a time at most. A button rather than an infinite scroll: inserting messages above the one read would, with the scroll anchoring of the browsers, keep the trigger in view and load the whole conversation.
- Decided by: chibenwa, [#1446](https://github.com/linagora/twake-mail-frontend/issues/1446) (a window loaded on demand); the button rather than an infinite scroll, and the sizes, are choices of its fix, to confirm
- Why: an outside sender can fill a conversation with hundreds of unread replies; expanding and rendering them all froze the tab and loaded the server. tmail-flutter loads a long conversation in segments too.
- Scope: desktop and mobile, conversation view; every `/get` in chunks. The email list in conversation mode still reads every member of its threads: left for its own change.

## 2026-12-16, [Tech] The chunk of a page screen loads with the configuration, not behind Suspense

- Decision: `AppBootstrap` loads the chunk of the screen a page serves (`loadScreen`) while `completeConfig` runs, and `App` renders it as a plain component. No `lazy` and no `<Suspense>` on the path of a login. A chunk that does not load asks for a version check (`failedChunk`) and shows the crash screen of the app.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent
- Why: React holds the content of a boundary that showed its fallback for up to 300 ms (its reveal throttle), even for a chunk already in the cache. The intents page waited that long in each of its two documents before starting its login.
- Scope: `apps/private/src/AppBootstrap.tsx`, `App.tsx`, `loadScreen.ts`. The lazy screens inside the webmail keep their Suspense boundaries.

## 2026-12-16, [Tech] Each page loads only its own screen, and the Sentry SDK only where the reporting can start

- Decision: the webmail (`WebmailRouter`, every route of `AppRoutes`), the facade of a team mailbox and the intents page are three chunks; `AppBootstrap` loads the one the page serves, with the configuration (see the entry above). The Sentry SDK (`sentry.ts`) is loaded by the layouts that start the reporting (`SentryReportingSync`) only; the rest of the app reports render errors and stops the reporting through `sentryReporting.ts`, a no-op until the SDK registers itself.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent
- Why: the composer another app frames downloaded and ran the whole webmail (3.4 MB of JS decoded); on a slow device its blocking time was 4.5 s. The initial chunks drop from 3352 kB to 1766 kB decoded, the intents page from about 3466 kB to 2894 kB in all.
- Scope: `apps/private/src/App.tsx`, `AppBootstrap.tsx`, `WebmailRouter.tsx`, `common/src/app/sentry.ts`, `sentryReporting.ts`. The webmail loads one more chunk at start-up, while the configuration completes.

## 2026-12-16, [Tech] The intents page signs in in a hidden frame, and boots once

- Decision: framed and anonymous, the intents page signs in with `signInSilently` of `@linagora/twake-oidc`: a hidden frame of the page goes to the SSO (`prompt=none`) and comes back to `/intents/callback`, which hands the answer to the page before the app boots (`relaySilentLoginAnswer` in `index.tsx`). When that frame gives no answer (10 s, or at once on a `frame-src` violation), the page leaves for the SSO as before. The image adds the SSO it knows (`SSO_BASE_URL`, WebFinger) to the `frame-src` of `/intents`, there only. No new redirect URI.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent
- Why: the first `/intents` document booted the whole app only to build an authorize URL and leave; the callback document then booted it again. That cost 400 to 580 ms before the callback document started on a desktop, and a second HTML request (627 ms of TTFB) on a slow device.
- Scope: `apps/private/src/IntentsApp.tsx`, `index.tsx`, `common/src/features/auth/oidcAuth.ts`, `deploy/docker/40-twake-mail-runtime.sh`. The SSO must answer the hidden frame with a redirect, as it already must for the frame of the intent (`docs/cozy-intents.md`); its cookies are then read in a frame of a frame, the same partition as before.

## 2026-12-16, [Tech] The intents page reads the intent beside the JMAP session, with one token exchange

- Decision: the intents page finds the Workplace of the user from the address of the ID token (the username of the JMAP session only when the SSO gives no address) and starts the token exchange and the read of the intent without waiting for the JMAP session. Once the session is there, it reads the identities and the mailboxes the composer needs while the intent loads. The exchange goes through the client of `@linagora/twake-sdk`, which reads the intent (`makeIntentsFetch`) and is handed to the `PlatformProvider` of the composer (`signedInSdk`): the Drive picker exchanges no token of its own. `driveApi.ts` (`exchangeDriveToken`) is gone.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent
- Why: the page chained the JMAP session, the token exchange, the intent, the composer's JMAP queries and a second token exchange for Drive: seven hops before the composer, about 2 s of requests on slow 4G.
- Scope: `common/src/features/intents/` (`useIntentService`, `IntentPage`, `ComposeIntentPage`, `intentsFetch`), `PlatformProvider`, `apps/private/src/IntentsApp.tsx`. The stack must answer the exchange with its OAuth client (`refresh_token`, `client_id`, `client_secret`), as the Drive picker already needed.

## 2026-12-16, [Tech] Inter ships as WOFF2

- Decision: the UI font is `public/fonts/InterVariable.woff2`, the same variable font as the former `InterVariable.ttf`, converted to WOFF2 (Brotli). `fonts.css` and the email bodies (`emailBody.ts`, and the `font-src` of their policy) use it. The image does not gzip `.woff2` files, compressed already. No split by `unicode-range` for now.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent
- Why: the TrueType file was the largest download of a cold opening (462 kB with gzip, more than the entry script). The WOFF2 file is 351 kB, with the same glyphs.
- Scope: `public/fonts/`, `common/src/features/email/emailBody.ts`, `apps/private/Dockerfile`.

## 2026-12-16, [Infra] No more version.js: the bundle carries its version

- Decision: the image no longer writes `version.js` (`var APP_VERSION`). The version the app shows, sends in the User-Agent of its emails and gives to Sentry as its release is `process.env.BUILD_VERSION`, set at build time, as `NewVersionCheck` already read. `/version.json` stays, for the open tabs.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent (three parser-blocking config scripts never cached)
- Why: one of the three scripts that block every HTML document for a round trip; the bundle already knew the same value.
- Scope: `public/index.html`, `config.ts`, the Dockerfile, nginx. `/version.js` is now a 404.

## 2026-12-16, [Infra] .env.js and i18n-overrides.js are revalidated in the background

- Decision: the image serves `.env.js` and `i18n-overrides.js` with `Cache-Control: max-age=0, stale-while-revalidate=86400`, in place of `no-store`. A page load runs the browser's copy at once and fetches the new one in the background. `version.json` stays `no-store`; `DEBUG = true` still turns every cache to `no-cache`.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent (three parser-blocking config scripts never cached)
- Why: both scripts block every HTML document for a network round trip, about 178 ms per document on slow 4G, while every hashed chunk comes from the cache. A revalidation by ETag would keep that round trip.
- Scope: the nginx configuration of the image. A configuration change reaches a browser one page load later, or at once after a day without loading the app.

## 2026-12-16, [Tech] Each language but English is loaded when it is shown

- Decision: the entry chunk carries English only, the fallback of every key; the seven other dictionaries are chunks of their own, loaded by `I18nProvider` when their language is shown, as the date formats already were. Nothing shows until the dictionary of the language is loaded; a change of language keeps the previous one until then; a dictionary that fails to load shows the English texts.
- Decided by: Benoit Tellier, from the twake-frontperf report on the `mail-compose` intent (the eight dictionaries in the entry chunk)
- Why: every page load, the webmail and each opening of an intent, downloaded, parsed and evaluated eight dictionaries to show one: 490 kB decoded, about 136 kB gzipped, out of the initial chunks.
- Scope: `common/src/i18n/` (`dictionaries.ts`, `I18nProvider.tsx`). A non-English UI waits for one more small chunk at boot. To be reconsidered if it needs more discussion.

## 2026-12-29, [Tech] The boot shell is drawn in the font of the system

- Decision: the boot shell of `index.html` no longer names Inter: its text takes the font of the system. The browser downloads Inter once the app renders, no longer beside the entry scripts.
- Decided by: lethemanh, from the twake-frontperf report on [#1466](https://github.com/linagora/twake-mail-frontend/pull/1466)
- Why: Inter (351 kB) shared the bandwidth of a cold opening with the scripts the page waits for. On a simulated slow 4G, the entry scripts end about 0.9 s sooner. The text already showed in the font of the system on a cold opening (`font-display: swap`).
- Scope: `public/index.html`, so the webmail and the intents page.

## 2026-12-31, [Tech] The intents page is an app of its own, apps/intents

- Decision: replaces, for the intents page only, the decision of 2026-12-16 that made it a chunk of the webmail. The intents page has its own workspace, `apps/intents`, with its own entry, bundle and `index.html`, organised as in Twake Calendar; the image ships it under `/intents/`, and nginx serves it for `/intents` and every path under it. The origin, `/.env.js`, the fonts, the OIDC client and the addresses (`/intents`, `/intents/callback`) do not change. What both apps need at start-up is in `common/src/app/` and `common/rsbuildConfig.ts`.
- Decided by: lethemanh, from the twake-frontperf report on [#1466](https://github.com/linagora/twake-mail-frontend/pull/1466)
- Why: the composer another app frames shared its entry chunks with the webmail. Alone, it loads 18% less JS (639 kB instead of 784 kB, compressed), and on a simulated slow 4G the composer of a cold opening is ready after 5.7 s instead of 7.1 s; a warm opening does not change.
- Scope: `apps/intents`, `apps/private`, the Dockerfile and nginx. The two apps share no cached script: a user of the webmail downloads those of the intents page on its first opening.
