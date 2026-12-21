import type { AuthMode } from '@common/config/config'

export {}

/**
 * Runtime configuration, set by `public/.env.js` and `public/version.js`
 * before the bundle loads. These files are written by operators: read the
 * entries through `getConfigResult()`, which validates them, never directly.
 */
declare global {
  interface Window {
    /**
     * Keys shared with the `env.file` of tmail-flutter: same names, same
     * value formats. `env.file` values are strings (`'true'`, not `true`).
     */
    /** Base URL of the JMAP server: the session is `<SERVER_URL>/.well-known/jmap` */
    SERVER_URL?: string
    /** URL of the app: the redirect URIs are `<it>/login-callback.html` and `<it>/logout-callback.html` */
    DOMAIN_REDIRECT_URL?: string
    WEB_OIDC_CLIENT_ID?: string
    /** Separated by commas, e.g. `openid,profile,email,offline_access` (spaces work too) */
    OIDC_SCOPES?: string
    /** Shown in Settings > Forwarding when set */
    FORWARD_WARNING_MESSAGE?: string
    /** `true` starts Sentry (with a DSN) */
    SENTRY_ENABLED?: boolean | string
    SENTRY_DSN?: string
    SENTRY_ENVIRONMENT?: string
    /** `true` offers the feedback widget to the users who opted in to error reporting */
    SENTRY_FEEDBACK_ENABLED?: boolean | string

    /** @deprecated use SERVER_URL */
    JMAP_SESSION_URL?: string
    /** @deprecated use WEB_OIDC_CLIENT_ID */
    SSO_CLIENT_ID?: string
    /** @deprecated use OIDC_SCOPES */
    SSO_SCOPE?: string

    /** Defaults to 'oidc' */
    AUTH_MODE?: AuthMode
    /** OIDC issuer URL; without it the issuer is found by WebFinger on SERVER_URL (tmail-flutter) */
    SSO_BASE_URL?: string
    /** Overrides the redirect URI built from DOMAIN_REDIRECT_URL (default `<origin>/callback`) */
    SSO_REDIRECT_URI?: string
    /** Overrides the post-logout URI built from DOMAIN_REDIRECT_URL (default `<origin>/`) */
    SSO_POST_LOGOUT_REDIRECT?: string

    DEBUG?: boolean | string
    /** Default UI language: en, fr, ru or vi */
    LANG?: string

    /** URI templates of the other Twake applications */
    CALENDAR_SPA_URL?: string
    CHAT_SPA_URL?: string
    WORKPLACE_FQDN_FALLBACK?: string

    /** Adapts the top bar inside an iframe of Twake Workplace */
    WORKPLACE_EMBEDDING?: boolean | string
    /** Same as WORKPLACE_EMBEDDING, as named by tmail-flutter */
    COZY_INTEGRATION?: boolean | string
    /**
     * tmail-flutter: false for the servers that answer the ids of the
     * updated mailboxes alone when `updatedProperties` is null
     */
    JMAP_UPDATED_PROPERTIES_ENABLED?: boolean | string
    /** The Twake Drive picker of the composer (as Twake Calendar) */
    TDRIVE_ENABLED?: boolean | string
    /** "Save to my Drive" on the attachments, with TDRIVE_ENABLED */
    SAVE_TO_DRIVE_ENABLED?: boolean | string
    /** "See in Drive" opens the Drive viewer in Mail, with SAVE_TO_DRIVE_ENABLED */
    DRIVE_VIEWER_ENABLED?: boolean | string
    /** Offers a reload when the server serves a newer build than the tab's */
    NEW_VERSION_CHECK_ENABLED?: boolean | string
    /** Where users read every change, linked under the release notes */
    RELEASE_NOTES_URL?: string
    /** Basic mode: how long a new tab waits for another tab's session, in ms */
    BASIC_SESSION_SHARING_TIMEOUT_MS?: number | string
    /** The privacy notice of the deployment, linked next to the AI features */
    PRIVACY_NOTICE_URL?: string
    /** The Twake Harness (https) of the assistant card above the results of a search */
    ASSISTANT_API_URL?: string

    APP_VERSION?: string

    /**
     * Texts of the deployment, set by the optional `public/i18n-overrides.js`:
     * per language, the dotted key of a text of `common/src/locales/<lang>.json`
     * and the text to show instead. Read by `I18nProvider` only, through the
     * `overrides` option of twake-i18n, which leaves out a value that is not a
     * text.
     */
    I18N_OVERRIDES?: Record<string, Record<string, unknown>>
  }
}
