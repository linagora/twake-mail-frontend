# Restricted distribution ("Diffusion restreinte", DR)

A sender marks an email as restricted distribution: its recipients can read it and answer it,
but cannot forward it, print it, or bring anyone else into the conversation, and the server never
delivers it outside the platform. Origin: anfsi#69 (work item of the ANFSI project).

The feature has three parts that share one contract (below): this app, the server
(tmail-backend, configuration only) and the other clients (tmail-flutter, the Thunderbird
extension).

## The contract

| What | Value |
|---|---|
| Label that turns the feature on | a label of the account whose `keyword` is `dr` |
| Keyword of a restricted email | `dr` (JMAP lowercases keywords; IMAP clients may see `DR`, compared case-insensitively) |
| Header of a restricted email | `X-Twake-Restricted-Distribution: true` |

- **The feature exists for an account only when its labels hold one whose keyword is `dr`**
  (`Label/get`, keywords compared case-insensitively). Without that label, no client shows any
  of the behaviours below. The administrator provisions the label, read-only, when the account
  is created (see "Server side").
- The **header** travels with the message: it is what the server reads, at delivery, to put the
  `dr` keyword on the copy of each local recipient, and before relaying, to refuse sending the
  email outside.
- The **keyword** is what clients read: an email is restricted when its `keywords` hold `dr`.
  The sender's own copy (draft, then Sent) holds it too, as the client sets it when it creates
  the email.

## Sending

- The composer offers "Restricted distribution" in its More menu, as a checkbox item next to
  "Request read receipt" and "Mark as important", only when the account has the `dr` label.
- When it is on, a chip with a lock, "Restricted distribution", stays next to the subject, so
  the author sees it whatever menu is closed.
- The email is created with the `dr` keyword and the `X-Twake-Restricted-Distribution: true` header;
  its draft keeps both, and so does its copy in Sent once it is sent.

## Reading a restricted email

- The `dr` label shows on the email as any label (list rows, the header of the reading view):
  its name and colour are the ones the administrator provisioned.
- A banner above the message says it is restricted: it cannot be forwarded nor printed, and an
  answer goes in restricted distribution to the people of the conversation only.
- Forwarding is not offered: Forward and Forward as attachment are gone from the toolbar, the
  menus and the context menu, and the `F` shortcut does nothing. So are Print and "Edit as new
  email" (which would send the content to new recipients).
- The `dr` label cannot be removed from the email, nor added by hand to another one: it is not
  offered in "Label as" and its chip has no remove button.
- Downloading the `.eml` stays: the restriction is about distribution through the mail system.

## Answering a restricted email

- Reply and Reply all stay. The composer opens with "Restricted distribution" on, and it cannot
  be turned off: the item of the More menu is checked and disabled ("Required by the original
  message"), and the chip next to the subject says so as well.
- The recipients are the ones Reply or Reply all puts there. The author may remove some of them,
  but cannot add any: no field to type an address in To, Cc, Bcc or Reply-To, no contact picker.
- The answer is created with the `dr` keyword and the header, as any restricted email.
- A draft of such an answer, reopened later, keeps these constraints: the app reads the keywords
  of the answered email again (`X-Twake-Answering`), and keeps the lock when that email is
  restricted, gone or unreadable, or when the draft answers an email it cannot tell
  (`In-Reply-To` only). An answer the author made restricted by hand stays free.
- Print, "Save as template" and "Reply to" are not offered in such an answer: a template would
  let the quoted content reach anyone, and Reply-To would bring in an address that was not in
  the conversation (the automatic Bcc and Reply-To of the identity are not added either).
  "Insert template" stays, text and files only: the recipients, subject and options of the
  template are left out, as in any answer, and so is the automatic Bcc of the identity, also in a
  draft that does not say what it answers (`In-Reply-To` only).

While the labels of the account load, an email with `dr` is treated as restricted, so that
Forward never shows for a moment. Hiding the labels (Preferences) does not turn the feature off.
The PDF preview of an attachment of a restricted email has no Print either.

## Server side (tmail-backend)

The keyword is put after the user's filters (`JMAPFiltering`): a storage directive replaces the
keywords of an earlier one, so a filter adding a label to a restricted email loses that label,
but never drops `dr`.

Documented in tmail-backend (`docs/modules/ROOT/pages/tmail-backend/features/restricted-distribution.adoc`):

1. **Provision the label** with the `LabelProvisionner` listener (`listeners.xml`), keyword `dr`,
   `readOnly` true, for every account at its creation; for accounts that already exist,
   `POST /users/{user}/labels` of WebAdmin with `"keyword": "dr"`.
2. **Put the keyword at delivery**: `WithStorageDirective` with `<keywords>dr</keywords>`, matched
   by `HasHeader=X-Twake-Restricted-Distribution`, in the `local-delivery` processor.
3. **Never relay it outside**: in the `relay` processor, before `RemoteDelivery`, an email with the
   header is bounced to its sender instead of being sent.

## Why not a standard

No standard mechanism stops forwarding or printing an email. Standards only label it:

- `Sensitivity` (RFC 2156, RFC 4021 §2.1.55): `Personal`, `Private`, `Company-Confidential`,
  advisory, with no "restricted distribution" value.
- `SIO-Label` (RFC 7444, Informational, not a standard): a security label in a header field; MUAs
  are not expected to make authorization decisions on it, and almost no client supports it.
- S/MIME ESS security labels: need S/MIME signing everywhere, and enforce nothing either.

Enforced restrictions exist only in proprietary products (rights management such as Microsoft
"Do Not Forward", Gmail confidential mode), built on encryption or a web viewer. A header of ours,
a keyword shown as a label and a check on the server are the simplest contract all our clients
can follow.

## What this does not protect against

The restriction is enforced by the clients (what they offer) and by the server (no delivery
outside). A recipient can still copy the text, take a screenshot, or forward the email with a
client that ignores the label to another account of the platform. The server blocks only
delivery outside its domains.

## Other clients

- tmail-flutter: [linagora/tmail-flutter#5263](https://github.com/linagora/tmail-flutter/issues/5263).
- Thunderbird extension: [linagora/thunderbird-tmail-label#30](https://github.com/linagora/thunderbird-tmail-label/issues/30),
  as Thunderbird reads the labels and keywords over IMAP.
- Server documentation: [linagora/tmail-backend#3222](https://github.com/linagora/tmail-backend/pull/3222);
  the Helm chart of tmail-backend turns it on with `config.restrictedDistribution.enabled`
  (`blockOutgoing: false` lets restricted emails go out).
