// Runtime configuration of Twake Mail.
// Copy this file to `public/.env.js` (development) or mount it as
// `/usr/share/nginx/html/.env.js` (Docker image), then adapt the values.
// The values are typed in `common/src/window.d.ts` and validated at startup
// by `common/src/config/config.ts`.

// The keys marked [tmail-flutter] have the name and the value format of the
// `env.file` of tmail-flutter: the same deployment configuration works for
// both apps (the image also reads an `env.file`, see docs/deployment.md).
// Values of an `env.file` are strings ('true', not true): both work here.

// [tmail-flutter] Base URL of the JMAP server, e.g. tmail-backend. The JMAP
// session is read from `<SERVER_URL>/.well-known/jmap` (RFC 8620).
var SERVER_URL = 'https://jmap.example.com'

// How the user signs in: 'oidc' or 'basic'. Not in tmail-flutter. Unset, the
// app looks for an OIDC provider with WebFinger on SERVER_URL and falls back
// to the form, as tmail-flutter does.
// - oidc: Authorization Code + PKCE against SSO_BASE_URL (else found by
//   WebFinger; no form then).
// - basic: email + password form, sent as HTTP Basic to the JMAP server.
var AUTH_MODE = 'oidc'

// OpenID Connect settings.
// Issuer URL, where `/.well-known/openid-configuration` is served. Not in
// tmail-flutter, which finds it with WebFinger on SERVER_URL as this app does
// when it is not set.
var SSO_BASE_URL = 'https://sso.example.com'
// [tmail-flutter] Public client of the app.
var WEB_OIDC_CLIENT_ID = 'twake-mail'
// [tmail-flutter] Scopes separated by commas (spaces work too). Ask for
// `offline_access` to get a refresh token: without it the session ends when
// the access token expires and the user goes back to the SSO.
var OIDC_SCOPES = 'openid,profile,email,offline_access'
// [tmail-flutter] URL of the app. The redirect URIs to register on the SSO
// client are `<DOMAIN_REDIRECT_URL>/login-callback.html` and the post-logout
// `<DOMAIN_REDIRECT_URL>/logout-callback.html`. Without it: `<origin>/callback`
// and `<origin>/`.
var DOMAIN_REDIRECT_URL = 'https://mail.example.com'
// Optional. Replace the redirect URIs built from DOMAIN_REDIRECT_URL.
// var SSO_REDIRECT_URI = 'https://mail.example.com/callback'
// var SSO_POST_LOGOUT_REDIRECT = 'https://mail.example.com/'

// Error reporting. [tmail-flutter] SENTRY_ENABLED=true with a DSN starts
// Sentry; SENTRY_ENVIRONMENT names the environment of the events. There is no
// reporting preference: a configured Sentry reports.
var SENTRY_ENABLED = 'false'
var SENTRY_DSN = ''
var SENTRY_ENVIRONMENT = ''
// Feedback widget (a floating button with a message and a screenshot), offered
// only to the users who opted in to error reporting. Off by default; needs a
// Sentry 24.4.2 or later.
var SENTRY_FEEDBACK_ENABLED = 'false'

// Enables the TanStack Query devtools and disables nginx caching.
var DEBUG = false

// Default UI language when the user has not chosen one: en, fr, ru or vi.
var LANG = 'en'

// URLs of the other Twake applications, as RFC 6570-style URI templates.
// Supported expressions: {localpart}, {workplaceFqdn},
// {workplaceFqdn.localpart}, {workplaceFqdn.domain}.
// CALENDAR_SPA_URL: "See in your Calendar" of an invitation opens
// <CALENDAR_SPA_URL>/events/<uid> (the route of Twake Calendar).
var CALENDAR_SPA_URL = 'https://calendar.example.com'
var CHAT_SPA_URL =
  'https://{workplaceFqdn.localpart}-chat.{workplaceFqdn.domain}/#/bridge/web/#/chat/@{target}:{workplaceFqdn.domain}'

// Optional. TwakeSpace, whose Mail tab frames the facade of a team mailbox
// (/embed/team-mailboxes/<id>): the facade sends its navigation and
// "sign in again" to it through cozy-external-bridge. Allow it in
// CSP_FRAME_ANCESTORS too.
// var TWAKE_SPACE_URL = 'https://space.example.com'

// Optional. The Twake Workplace of the user when the SSO does not expose it
// (`workplaceFqdn` claim), for the URI templates and the platform top bar.
// Supports {localpart}.
//
// The top bar is the one of Twake Workplace (@linagora/twake-bar): the home
// of the platform, the help, the apps installed on it and the account. In
// OIDC mode the ID token of the user is traded for a token of the Workplace
// (`POST https://<workplace>/auth/token_exchange`), which its cozy-stack must
// allow for this OIDC client (`oidc.app_token_exchange`, a `mail` app
// installed from the registry); allow the Workplace in CSP_CONNECT_SRC.
// Without a Workplace (basic mode) or when it refuses, the bar has a log out
// button instead of its account menu.
var WORKPLACE_FQDN_FALLBACK = '{localpart}.twake.example.com'

// [tmail-flutter] Optional. 'supported': without the Workplace, the top bar
// of a desktop lists the apps of /assets/configurations/app_dashboard.json,
// in the format of tmail-flutter ({ "apps": [{ "appName": "Drive",
// "appLink": "https://drive.example.com", "icon": "ic_tdrive_app.svg" }] }).
var APP_GRID_AVAILABLE = 'unsupported'

// [tmail-flutter] Optional. The languages offered in Settings > Language and
// region, in that order, e.g. 'mn,en' (case and region ignored, unknown codes
// skipped). A language that is not listed is never applied: English if
// listed, else the first one. Empty or unset: every language.
var ALLOWED_LANGUAGES = ''

// [tmail-flutter] Optional. Shown in Settings > Forwarding, e.g. the rules of
// your organisation on forwarding emails outside.
var FORWARD_WARNING_MESSAGE = ''

// [tmail-flutter] Optional. When the folders change, read only the properties
// that did (`updatedProperties` of the JMAP `Mailbox/changes`). On when unset.
// Set it to 'false' for the servers, such as Stalwart, that answer only the id
// of the folders when `updatedProperties` is null.
var JMAP_UPDATED_PROPERTIES_ENABLED = 'true'

// Inside an iframe of Twake Workplace, leave the platform top bar to the
// container, as Twake Calendar does.
// Has no effect outside an iframe. The Workplace must be allowed to frame the
// app: do not send `X-Frame-Options`, nor a `frame-ancestors` that leaves out
// its origin.
var WORKPLACE_EMBEDDING = false

// Twake Drive picker of the composer ("Attach from Drive"), as Twake Calendar:
// add files as a link (a card in the message) or as attachments. Offered on
// the Workplace of the user, as the platform top bar (OIDC, the workplaceFqdn
// claim or WORKPLACE_FQDN_FALLBACK), when Twake Drive is installed there.
var TDRIVE_ENABLED = false

// "Save to my Drive" on the attachments of an email, with TDRIVE_ENABLED:
// the mail server gives a download token, Twake Drive fetches the file into
// its Mail folder. Shown only when the mail server gives such tokens and
// Twake Drive is installed. Off when unset.
var SAVE_TO_DRIVE_ENABLED = false

// With SAVE_TO_DRIVE_ENABLED, "See in Drive" on a saved attachment opens
// the file in the Drive viewer, inside Mail (the OPEN intent of Twake
// Drive), instead of a new tab. Needs a Twake Drive that serves that intent.
// Off when unset.
var DRIVE_VIEWER_ENABLED = false

// "New version available": a tab reads /version.json (written by the image)
// every 10 minutes and on focus, and offers a reload once it names another
// build than the one running. Off when unset.
var NEW_VERSION_CHECK_ENABLED = false

// With AUTH_MODE = 'basic', how long a new tab waits for a signed-in tab of
// the same browser to share its session before showing the login form, in
// milliseconds (0 to 10000). 400 when unset.
// var BASIC_SESSION_SHARING_TIMEOUT_MS = 400

// The page where users read every change (http or https), linked under the
// release notes of that dialog. No link when unset.
// var RELEASE_NOTES_URL = 'https://chat.example.com/rooms/release-notes'

// The privacy notice of your deployment (http or https), linked next to the
// AI options of Settings > Preferences, which say what they send to the AI
// service of the organisation. No link when unset.
// var PRIVACY_NOTICE_URL = 'https://example.com/privacy'

// The Twake Harness of your deployment (https only: the bearer token of the
// user is sent to it). With it, and a sign-in by OIDC, an assistant button
// next to the search turns the search field into a chat with the assistant.
// The origin must be in the connect-src of the CSP (the image adds it) and
// the Harness must answer CORS for the origin of the app. No assistant when
// unset.
// var ASSISTANT_API_URL = 'https://assistant.example.com'

// Keys of tmail-flutter that this app ignores: APP_GRID_AVAILABLE (the apps
// are those of the platform top bar), FCM_AVAILABLE, IOS_FCM,
// FIREBASE_* (push notifications of the mobile apps), PLATFORM, WS_ECHO_PING,
// COZY_INTEGRATION, COZY_EXTERNAL_BRIDGE_VERSION, FORCE_EMAIL_QUERY.
//
// Former names, still read with a warning in the console: JMAP_SESSION_URL
// (use SERVER_URL), SSO_CLIENT_ID (WEB_OIDC_CLIENT_ID), SSO_SCOPE (OIDC_SCOPES).
