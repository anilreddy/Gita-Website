# Google OAuth Setup

## Status and safety

Google OAuth is implemented in the Go API but has not been exercised with a real Google project or account in this assessment. No production client settings or credentials were viewed or changed. The Phase 7.4 repository tests use a fake provider to check state, PKCE S256, callback, verified-email rejection, secure session cookies, and replay; a PostgreSQL integration test checks magic-link single-use, verified-email/Google account linking, and session revocation when `TEST_DATABASE_URL` is set. These are code-level tests, not proof of Google Console configuration or live provider behavior. Validate only with a dedicated staging OAuth client and test account.

## Flow implemented by the application

- A one-time random state is stored in a short-lived, HttpOnly, SameSite=Lax cookie scoped to the OAuth routes.
- The application uses PKCE with S256 and encrypts the verifier at rest in the OAuth state record.
- The callback checks state and cookie, exchanges the authorization code server-to-server, then fetches Google userinfo.
- The returned email must be verified. The app does not accept an unverified email as a community identity.
- Community identity is separate from editorial identities and roles. Google sign-in does not confer editorial privileges.

## Google Cloud Console configuration

Perform these steps in the Google project owner account; they are external actions and were not done by this audit.

1. Create/select a project and configure the OAuth consent screen, audience, support contact, and privacy links appropriate to the deployment.
2. Create an OAuth client of type **Web application**.
3. Add the exact approved production origin to Authorized JavaScript origins only if required by the Google Console flow. The authorization-code exchange itself is server-side.
4. Add the exact redirect URI:

   ```text
   https://<canonical-site-origin>/api/v1/community/auth/google/callback
   ```

   For example, with a staging host use its staging origin and a separate staging OAuth client. Do not use a wildcard, path variation, or trailing slash unless the application and Google Console both use that exact value.
5. Store the client ID and client secret only in the Go API's secret configuration. Never expose the secret to the Worker, browser, `PUBLIC_*` variables, source, or logs.

## API configuration

Configure on the **Go API**, not the SvelteKit client:

- `PUBLIC_SITE_URL`: canonical origin (scheme and host).
- `COMMUNITY_AUTH_SECRET`: unique high-entropy secret of at least 32 characters.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- Optional `GOOGLE_REDIRECT_URL`: exact callback URI. If set, it must match the callback derived from the site URL.
- `COMMUNITY_COOKIE_SECURE=true` for HTTPS.
- Database and allowed-origin settings as described by `ENVIRONMENT_VARIABLES.md`.

The Google sign-in route is not advertised unless the needed database, site URL, community secret, and Google client configuration are present. Keep email magic-link and Google sign-in staging checks separate.

## Staging verification checklist

1. Use a disposable staging database and a dedicated Google test account; do not use an administrator's personal account.
2. Initiate sign-in. Confirm a `Secure`/HttpOnly state cookie is set under HTTPS and the authorization request includes state and PKCE S256.
3. Complete consent. Confirm the callback succeeds once, clears the state cookie, and creates or resolves only a community identity.
4. Confirm the browser receives a secure community session cookie and API responses do not expose OAuth tokens or verifier/state material.
5. Attempt callback reuse, altered/missing state, expired state, mismatched redirect, and an unverified email. Each must fail closed without issuing a session.
6. Confirm the resulting community account has no editorial role and cannot access editorial endpoints.
7. Review logs to ensure they contain no authorization code, state, cookie, token, or client secret.

Never perform a test sign-in that sends a real user communication. OAuth itself does not send email from this application.

## Rotation and incident handling

Rotate Google credentials only through the Google project and API secret manager under an approved change. A client secret rotation should be staged and tested before retiring the previous value. If `COMMUNITY_AUTH_SECRET` must be rotated, account for invalidating in-flight OAuth verifier ciphertext and rate-limit fingerprints. Never paste either secret in an issue, deployment transcript, or chat.
