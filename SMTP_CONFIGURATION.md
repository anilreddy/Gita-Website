# SMTP Configuration

## Status and safety

The API implements email magic-link delivery and a separate database-backed outbox for editorial status notifications. Magic-link delivery is synchronous and is **not** queued or retried; only suggestion-status notifications use the outbox worker. Source and tests were reviewed, but no live or staging SMTP provider was contacted for this assessment and no email was sent. Validate with a provider sandbox, mail sink, or designated test inbox only; do not send audit messages to real users.

## Application behavior

- Magic-link sign-in is enabled only when the API has a database, canonical `PUBLIC_SITE_URL`, `COMMUNITY_AUTH_SECRET`, and a valid SMTP mailer.
- A magic-link request stores a SHA-256 token digest and then attempts SMTP delivery inline. If delivery fails, the API logs only a generic warning and still returns the same neutral `202` response; there is no automatic magic-link retry. The stored link expires after 15 minutes. A new request retires previous unconsumed links for that address.
- Suggestion status notifications (in-review, accepted, rejected) are written by the database trigger to `community_notification_outbox`. The worker claims pending rows, retries delivery with exponential backoff, and stops claiming after 10 attempts. Delivery is **at least once**, not exactly once: if the provider accepts a message but the receipt update fails, a duplicate may be sent. Rows at the attempt limit remain unsent and require monitoring/operational handling.
- Link tokens are single-use and expiry-checked. Do not log links, tokens, recipient addresses, or authorization data.
- SMTP uses implicit TLS for port 465. Other configured ports require STARTTLS; the client fails closed when STARTTLS is unavailable. Authentication credentials are used only after TLS and must be configured as a pair.

## Configuration

Set these only on the Go API:

- `SMTP_HOST`: provider hostname.
- `SMTP_PORT`: normally `587` for STARTTLS or `465` for implicit TLS. The application default is `587`.
- `SMTP_FROM`: verified sender mailbox.
- `SMTP_USERNAME` and `SMTP_PASSWORD`: both set or both omitted, according to the provider's policy.
- `PUBLIC_SITE_URL`: canonical HTTPS origin used to construct callback links.
- `COMMUNITY_AUTH_SECRET`: unique secret of at least 32 characters.

Keep credentials in a secret manager. Do not configure them as Worker client variables or commit them to `.env.example`. See `ENVIRONMENT_VARIABLES.md` for the full variable inventory.

## Provider setup

1. Choose a provider with documented TLS, authentication, delivery events, bounce/complaint handling, and an acceptable data-processing agreement.
2. Verify the sending domain and configure SPF, DKIM, and DMARC according to that provider's current instructions. Avoid making DNS changes without the domain owner and approved change window.
3. Create a scoped credential for this application; grant only send capability if supported.
4. Configure the staging API with the provider's sandbox or a test sink, and use a staging sender/domain.
5. Confirm the provider hostname, TLS mode, sender address, authentication pair, egress allowlist, and rate limits without printing credential values.

## Staging verification checklist

1. Request a magic link using a controlled test account and verify the message lands only in the sink/test inbox.
2. Confirm the generated host/path uses the configured HTTPS site origin and does not leak token values into application logs.
3. Complete a single-use link; verify reuse, expiry, altered token, and wrong origin are rejected.
4. Test bad credentials, TLS failure, provider timeout, and transient 4xx responses in the staging sink. For a magic-link request, verify the neutral response, generic redacted log entry, no automatic retry, and the user-facing recovery path (request a fresh link). Do not treat this as an outbox retry test.
5. For a suggestion-status notification, induce transient delivery failures and verify persisted attempts/backoff, the 10-attempt stop condition, alerts/owner action, and no PII or message body in logs. Confirm that a provider-accepted message followed by a failed DB receipt update can result in a duplicate.
6. Verify successful STARTTLS or implicit-TLS negotiation, sender authentication, bounce/complaint handling, and operational ownership before enabling the feature for real users. The local test suite only verifies configuration and fail-closed behavior when STARTTLS is absent; it does not prove provider negotiation or deliverability.

## Operations and incident response

Monitor pending/failed outbox counts, retry age, SMTP connection errors, bounce/complaint rates, and delivery latency. Set thresholds and an owner before launch. If credentials are suspected compromised, revoke them in the provider and rotate them in the secret manager; do not share them in tickets or logs. For a sustained outage, disable new email sign-in via approved server configuration while preserving queued data and existing sessions, and communicate through an approved channel.
