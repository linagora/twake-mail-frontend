# Twake Mail frontend

React webmail of [Twake Workplace](https://twake.app), the rewrite of the web
version of [tmail-flutter](https://github.com/linagora/tmail-flutter). It is a
standalone single-page application talking [JMAP](https://jmap.io) to
[tmail-backend](https://github.com/linagora/tmail-backend) (Apache James).

Status: phase 0. Sign-in (OIDC or basic), folder tree, email list and reading
work against tmail-backend, kept up to date by JMAP push, on top of
[jmap-client-ts](https://github.com/linagora/jmap-client-ts) v2. Composing,
search, actions on emails and settings come next.

## Stack

Rsbuild, React 19, TypeScript 7 (strict), react-router 7,
[`@linagora/twake-mui`](https://github.com/linagora/twake-ui) and
`@linagora/twake-icons`, TanStack Query 5, `twake-i18n`, `@linagora/twake-oidc`,
jmap-client-ts 2, DOMPurify, Sentry, Jest 30 + Testing
Library, Playwright. Contributors and AI agents: read
[AGENTS.md](AGENTS.md) first.

## Getting started

Requirements: Node 24 (`nvm use`) and npm.

```bash
npm ci
cp public/.env.example.js public/.env.js         # then edit it
npm start                                        # http://localhost:5000
```

`HOST` and `PORT` change the address of the development server, e.g.
`HOST=127.0.0.1 PORT=18200 npm start`.

For a local backend without SSO, use the basic mode:

```js
// public/.env.js
var SERVER_URL = 'http://localhost'
var AUTH_MODE = 'basic'
```

The JMAP server must then allow the origin of the app in its CORS settings.

The intents page (`/intents`, `apps/intents`) has its own development server:
run `npm run start:intents` beside `npm start`, which proxies `/intents` to it,
and open it on the port of the webmail.

### Same origin through the development proxy

`JMAP_PROXY_TARGET` makes the development server proxy `/jmap` (WebSocket
included), `/upload`, `/download`, `/eventSource` and `/.well-known/jmap` to
a JMAP server. The URLs the JMAP session advertises are rewritten to the
origin of the development server, so the browser only talks to it: no CORS,
and the push WebSocket goes through the proxy too. For instance against the
backend of the end-to-end stack (`e2e/scripts/start.sh`, tmail-backend on
`127.0.0.1:18300`; accounts created through its WebAdmin, see
[`e2e/README.md`](e2e/README.md)):

```js
// public/.env.js
var SERVER_URL = window.location.origin
var AUTH_MODE = 'basic'
```

```bash
JMAP_PROXY_TARGET=http://127.0.0.1:18300 HOST=127.0.0.1 PORT=18200 npm start
```

## Configuration

The configuration is read at runtime, so one image serves every deployment:

- `.env.js`: settings, documented in
  [`public/.env.example.js`](public/.env.example.js) and
  [`upgrade-instructions/0.1.0.md`](upgrade-instructions/0.1.0.md), typed in
  `common/src/window.d.ts` and validated at startup by
  `common/src/config/config.ts`. An invalid configuration shows an explicit
  screen listing the problems.
- `i18n-overrides.js` (optional): the wording of the deployment, texts
  that replace the ones of the product, see
  [`public/i18n-overrides.example.js`](public/i18n-overrides.example.js) and
  [Custom wording](docs/deployment.md#custom-wording).
- `version.json`: the build served and the release notes, written by the
  Docker build too. A tab whose bundle names another build offers a reload
  and shows the notes, see [Release notes](#release-notes).

None of them is cached by nginx.

## Authentication

`AUTH_MODE` selects the mode:

- `oidc` (default): Authorization Code flow with PKCE (S256) through
  [`@linagora/twake-oidc`](https://github.com/linagora/twake-libs/tree/main/packages/twake-oidc),
  `openid-client` for the refresh. The SSO comes back to `/callback`, then the user lands on
  the page first asked for. Tokens stay in memory: a reload goes through the
  SSO again, silently while the SSO session lasts. The access token is
  renewed with the refresh token one minute before it expires, and when the
  JMAP server answers 401; the user is sent back to the SSO only if that
  renewal fails. Logging out ends the session in every tab
  (BroadcastChannel `twake-mail-session`), then at the SSO (`id_token_hint`).
- `basic`: an email and password form (`/login`), checked by fetching the
  JMAP session with an HTTP Basic header. Meant for parity with tmail-flutter,
  local development and end-to-end tests. Credentials stay in memory.

## Scripts

| Script | Description |
|---|---|
| `npm start` | Development server of the webmail |
| `npm run start:intents` | Development server of the intents page (port 5002), shown on `/intents` of the one of the webmail |
| `npm run build` | Production build of both apps, in `apps/private/dist` and `apps/intents/dist` (`build:private` and `build:intents` for one) |
| `npm run serve` | Serve the production build of the webmail on port 5000 |
| `npm test` | Unit tests (Jest, `dom` and `node` projects) |
| `npm run test:scripts` | Tests of the Node scripts (`node --test`) |
| `npm run lint` / `lint:fix` | Rslint; `lint` also checks the types |
| `npm run format` / `format:check` | rs fmt |
| `npm run typecheck` | `tsc -b` on every workspace |
| `npm run import-flutter-arb` | Import translations from tmail-flutter, see [docs/i18n.md](docs/i18n.md) |
| `npm run copy-from-common` | Copy a `common` module into the app to override it (`@injected`) |

## Project structure

```
apps/private/        the webmail: entry point, routes, pages, Dockerfile
apps/intents/        the intents page (`/intents`), the composer other apps open
common/src/
  app/               query client, Sentry, top-level providers
  ds/                local design system (`@/ds/`): UI twake-mui lacks, no business logic
  components/        shared screens (loader, errors)
  config/            runtime configuration
  features/auth/     OIDC and basic authentication, login pages, route guard
  features/mailbox/  folder tree, default folder
  features/thread/   email list of a folder
  features/email/    reading view, keywords (read, starred)
  features/push/     JMAP push over WebSocket
  features/<name>/   one folder per feature, with its queries.ts
  i18n/ locales/     translations (en, fr, ru, vi, it, de, mn, es)
  jmap/              JMAP client and session providers
  layout/            top bar, sidebar, app layout
  testing/           test helpers (renderWithProviders, fake JMAP server)
deploy/docker/       nginx configuration and entrypoint script of the image
deploy/docker-compose/ Docker Compose examples: the app alone, a demo with tmail-backend
deploy/helm/         Helm chart
docs/                deployment, twake-mui gaps, translations
release-notes/       what users see in the "What's new" dialog: notes and images, see Release notes
scripts/             project scripts
upgrade-instructions/ configuration changes per release
e2e/                 end-to-end tests, separate npm package (not a workspace)
```

## Docker

```bash
docker build -f apps/private/Dockerfile --build-arg BUILD_VERSION=0.20.0 -t twake-mail-frontend .
docker run -p 127.0.0.1:8080:80 --read-only --tmpfs /tmp \
  -v $PWD/my.env.js:/usr/share/nginx/html/.env.js:ro \
  twake-mail-frontend
```

The image builds the app itself (Node 24) and serves it with an unprivileged
nginx on port 80 (`LISTEN_PORT`; user 101, read-only root filesystem supported, health
endpoint `/healthz`). It sends security headers, a Content-Security-Policy
included, configured by environment variables; the origins of the JMAP server
and of the SSO are derived from the configuration (more in `CSP_CONNECT_SRC`). nginx
caches hashed assets for a year (not when `DEBUG = true`) and masks OIDC
codes, states, tokens and tickets in its access log.

Everything about deploying (image, variables, CSP, reverse proxy, iframe
embedding in Twake Workplace, Docker Compose, Helm) is in
[`docs/deployment.md`](docs/deployment.md). To try it out with a demo
backend: `cd deploy/docker-compose/demo && docker compose up -d --build`, then
<http://localhost:8080> as `alice@example.com` / `alice`.

## Release notes

[`release-notes/en.md`](release-notes/en.md) and
[`release-notes/fr.md`](release-notes/fr.md) are what users read in the
"What's new in Twake Mail" dialog. The Docker build writes them into
`/version.json`; another language is one more `<code>.md`, and a language
without its file falls back to English. Above them, the dialog shows
`release-notes/whats-new-light.png` or `whats-new-dark.png`, as the app's
theme: the image build serves them under `/release-notes/`.

Before tagging a release, rewrite both files with what the users will see
since the release they run: one line per change, starting with `- `, plain
text (no Markdown), no issue or PR number. The CHANGELOG stays the
technical record. Replace both images with a capture of the main change, in
the light and dark themes, with fictional data only, cropped to 960 × 312 px
(the bottom sixth is hidden).

## Registry

The app shows in the Twake Workplace home and bar as a standalone app: the
archive is [`manifest/manifest.webapp`](manifest/manifest.webapp) and its icon,
no code, and the home opens the URL held by the `mailng.embedded-app-url` flag.
Pushing a `vX.Y.Z` tag publishes it on the dev channel of the registry with
[`publish-manifest.yml`](.github/workflows/publish-manifest.yml); the version
comes from the tag and must equal the one in `package.json`.

The manifest also declares the intent other apps of the Workplace open the
composer with, `CREATE io.cozy.mails`, served on `/intents` of the same
origin (`service_url_flag`: `mailng.embedded-app-url` again): see
`docs/cozy-intents.md` (#269). The OIDC client of the app is exchanged for a
token of the `mailng` app (`registry://mailng` in `oidc.app_token_exchange` of
the cozy-stack), the only one the stack lets read the intent.

## Error reporting

Set `SENTRY_ENABLED = true` and `SENTRY_DSN` in `.env.js` to report errors; events are scrubbed of query
strings, tokens and email addresses before leaving the browser. To upload
source maps at build time, set `SENTRY_URL`, `SENTRY_AUTH_TOKEN`,
`SENTRY_ORG` and `SENTRY_PROJECT`: the maps are uploaded, then deleted from
the build output.

## JMAP

The app talks JMAP through
[jmap-client-ts](https://github.com/linagora/jmap-client-ts) v2, installed
from npm as `@linagora/jmap-client-ts` (prereleases under the `next` tag,
pinned to an exact version in `common/package.json`).

One client is created per sign-in (`common/src/jmap/JmapClientProvider.tsx`),
authenticated by the auth service (`makeJmapAuth.ts`: Bearer or Basic header,
token renewal on 401). The JMAP session is loaded before the mail screens
(`JmapSessionProvider.tsx`).

## Mail features

- **Folders** (`Mailbox/get`): nested under their parent, system folders
  first in the order of tmail-flutter (inbox, drafts, outbox, sent, trash,
  spam, templates, archive), then `sortOrder`, then name; translated names
  for system folders, unread counters, collapsible levels. The app opens on
  the inbox.
- **Email list**: one JMAP request per page (`Email/query` sorted by
  `receivedAt`, then `Email/get` of its ids by back-reference), loaded as
  the end of the list comes into view; unread and starred state, star
  toggle, mark as read or unread on hover. The list is the `VirtualizedTable`
  of twake-mui, as in Twake Contacts, through the `VirtualizedListTable` of
  the local design system (`common/src/ds/`), which adds what a message list
  needs (see [docs/twake-mui-gaps.md](docs/twake-mui-gaps.md)): each row is
  a real link (middle click, keyboard), arrow keys move between rows, column
  headers exist for screen readers only, and new emails are announced.
- **Reading**: as tmail-flutter on desktop, the email replaces the list.
  The HTML body is sanitized with DOMPurify, then shown in an iframe
  sandboxed without `allow-scripts` and under a Content Security Policy
  forbidding scripts; links open in a new tab (`noopener`). Inline `cid:`
  images and attachments are downloaded with the session credentials. An
  unread email is marked read when opened, the counters and the list being
  updated before the server answers.
- **Push**: a JMAP WebSocket (with the Linagora ticket when the server
  offers it) refetches the folders and emails the server says changed, and
  everything when the connection (re)opens.

## Known issues

- `twake-i18n` imports every `date-fns` 2 locale and the whole of lodash,
  which makes the largest chunk of the bundle (about 170 kB gzipped).
- The app is designed for desktop first; small screens come later.
- Push refetches the whole folder list and every loaded page of the email
  lists: with 2 000 emails loaded, one new email costs 69 requests and 6 s
  before it shows ([docs/perf/phase0.md](docs/perf/phase0.md)). Incremental
  updates (`Mailbox/changes`, `Email/changes`; James has no
  `Email/queryChanges`) come next.
- Team and shared mailboxes are not listed yet (`Mailbox/get` without the
  James `shares` capability).
- Remote images of an email are loaded as soon as it is opened.

## License

[AGPL-3.0](LICENSE), as tmail-flutter.
