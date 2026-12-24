# Amplify-to-Go Community identity bridge

## Scope

This bridge lets a server-authenticated Amplify profile establish a session in
the existing Go Community UUID namespace. It does not replace the Go suggestion,
history, withdrawal, or moderation workflows, and it does not migrate or rewrite
Community users, suggestions, moderation events, editorial users, or audit
records. Existing Google and enabled email sign-in remain available as separate
Community sign-in methods.

The external mapping key is `(issuer, subject)`. A verified, normalized email
is used only to link that external identity to an existing Community account or
to create a new Community user. The existing Community UUID remains the
ownership key for suggestions and history.

## Request flow

1. After an Amplify session is present, the Community page makes a same-origin
   `POST /api/community/session/amplify` with no identity data in the request
   body. The SvelteKit server reads the Amplify session cookie and calls the
   auth server's `getUser()` method; a cached browser session object or
   browser-supplied profile is not accepted as identity proof.
2. The server fails closed unless the authoritative user exists, its email is
   marked verified, its subject/email are bounded and valid, and the issuer is
   the normalized Amplify backend origin. It signs a one-minute HS256 JWT with
   `iss=urn:gita:community:amplify-bridge`,
   `aud=urn:gita:community:api`, the pinned Amplify `identity_issuer`,
   `email_verified=true`, locale, issue/expiry times, and a cryptographically
   random assertion ID (`jti`).
3. SvelteKit sends that assertion server-to-server to
   `POST /api/v1/community/auth/amplify/bridge`. The API route verifies the
   origin, configuration, request bounds, rate limit, strict JWT shape and
   encoding, HS256 signature, issuer, audience, pinned identity issuer, verified
   email, supported locale, subject, issue time, expiry, and maximum lifetime.
4. Only after verification does Go call
   `ResolveAmplifyCommunityIdentity`. The database transaction atomically
   consumes `(issuer, jti)` and resolves/creates the Community identity. A
   replay or conflicting mapping is rejected. On success Go uses the existing
   database-backed Community session and cookies; no Amplify token is forwarded
   to Community APIs or returned to the browser.

The bridge does not route Amplify callbacks through the legacy Go email
verification endpoint. Amplify email magic-link sign-in is shown only when the
Amplify auth backend reports that method enabled; this bridge adds no email
provider configuration.

## Security contract

- `readVerifiedAmplifyIdentity` obtains identity from a server-side
  `getUser()` lookup. It does not treat the client-cached JWT/session profile
  as proof and fails closed on lookup errors or unverified/missing email.
- The SvelteKit and Go API runtimes must use the same
  `COMMUNITY_IDENTITY_BRIDGE_SECRET`, with at least 32 bytes of entropy. Keep
  it out of `PUBLIC_*`, client bundles, logs, and request URLs. It is distinct
  from `COMMUNITY_AUTH_SECRET` and `EDITORIAL_SESSION_SECRET`.
- Go pins `COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER` to the exact normalized
  `AMPLIFY_BACKEND_URL` origin used by SvelteKit. HTTPS is required except for
  HTTP loopback development backends. Never accept an issuer supplied by the
  browser or assertion as the trusted configuration.
- Assertions expire after one minute at the issuer and Go accepts at most two
  minutes with 30 seconds of clock skew. The database stores unique replay IDs
  transactionally until expiry. A valid signature does not bypass replay
  consumption.
- Linking uses the verified, normalized email and preserves the existing
  Community UUID. A changed verified email, inactive account, duplicate
  `(issuer, subject)`, existing link to another Community account, replayed
  assertion, or browser session belonging to a different Community email is
  rejected rather than silently relinked.
- The bridge response is `no-store`; Go establishes the existing HttpOnly
  Community session cookie plus the existing readable CSRF cookie. Suggestion
  writes, profile updates, withdrawals, and moderation still require their
  existing Community session/CSRF or editorial-role checks.
- The external mapping references only `community_users`. It never creates an
  editorial identity or grants editorial permissions. Accepting a suggestion
  remains separate from publication, and reviewer-role enforcement remains in
  the existing moderation path.

## Configuration

Set these only when enabling the bridge:

- `COMMUNITY_IDENTITY_BRIDGE_SECRET`: the same random 32+ byte secret on the
  SvelteKit server/Worker and Go API.
- `COMMUNITY_IDENTITY_BRIDGE_AMPLIFY_ISSUER`: Go API variable containing the
  exact normalized HTTPS origin from `AMPLIFY_BACKEND_URL` (HTTP loopback only
  for local development).
- `API_INTERNAL_URL`: SvelteKit server-to-server origin for the Go API.

The repository's `.env.example`, Docker Compose configuration, and
`ENVIRONMENT_VARIABLES.md` document local/runtime wiring. On Cloudflare or
another serverless runtime, configure the signing key as a runtime secret
binding and keep the API URL internal. Do not publish the secret as a build-time
or browser-visible variable.

## Workflow continuity and parity checks

The Community page still uses the existing Go API for:

- suggestion creation and contributor history;
- withdrawal of pending suggestions;
- editorial moderation queue and decisions, using separate editorial
  credentials and reviewer roles.

The Amplify bridge only establishes the Go Community session needed to use
those routes. Do not remove the legacy Go sign-in methods until equivalent
sign-in paths and the workflows above have been demonstrated in the target
environment. The API auth configuration continues to advertise email magic-link
sign-in only when the Go mailer and its required backend configuration are
actually enabled.

Unit/security coverage is provided for issuer/audience/signature/email/expiry
validation, server-side user lookup, assertion generation, forged and expired
assertions, replay responses, duplicate mapping conflicts, account-session
conflicts, and browser-origin/configuration failures. The opt-in PostgreSQL
integration test exercises identity resolution and replay storage when
`TEST_DATABASE_URL` is supplied.

## Migration and rollout status

- Migration 011 is additive and leaves migrations 001–010 untouched. It adds
  external identity and replay tables; it does not transfer any Community data.
- No live Amplify callback, production identity/email verification, preview
  migration/RLS behavior, deployed bridge configuration, or live end-to-end
  parity is certified by this code change. Confirm those separately in the
  target environment before enabling the bridge for real users.
- Verify that migration 011 is applied and the API database role has only the
  intended grants in preview before deployment. Do not claim RLS/grant
  verification based on local tests alone.
- Keep legacy Community sign-in and existing Go workflows enabled until
  preview testing has covered suggestions, history, withdrawal, and moderation
  with an Amplify-linked identity and with the pre-existing identity methods.
