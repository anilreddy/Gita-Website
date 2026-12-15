# SMTP Configuration

## Status and safety

The API implements email magic-link delivery through a transactional outbox. Source and tests were reviewed, but no live or staging SMTP provider was contacted during this audit, and no email was sent. Validate with a provider sandbox, mail sink, or designated test inbox only; do not send audit messages to real users.

## Application behavior

- Magic-link sign-in is enabled only when the API has a database, canonical `PUBLIC_SITE_URL`, `COMMUNITY_AUTH_SECRET`, and a valid SMTP mailer.
- The API writes notification work to a database outbox; a worker retries delivery and records attempts. Treat delivery as **at least once**, not exactly once: a provider can accept a message while the local receipt update fails, causing a duplicate retry.
- Link tokens are single-use and expiry-checked. Do not log links, tokens, recipient addresses, or authorization data.
- SMTP uses implicit TLS for port 465. Other configured ports require STARTTLS. Authentication credentials must be configured as a pair.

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
4. Test bad credentials, TLS failure, provider timeout, and transient 4xx responses in the sink environment. Confirm outbox attempt/backoff behavior and alerts.
5. Confirm a provider-accepted message followed by a failed DB receipt update can result in a safe duplicate, and that retries eventually stop or alert.
6. Verify bounce/complaint handling, sender authentication, and operational ownership before enabling the feature for real users.

## Operations and incident response

Monitor pending/failed outbox counts, retry age, SMTP connection errors, bounce/complaint rates, and delivery latency. Set thresholds and an owner before launch. If credentials are suspected compromised, revoke them in the provider and rotate them in the secret manager; do not share them in tickets or logs. For a sustained outage, disable new email sign-in via approved server configuration while preserving queued data and existing sessions, and communicate through an approved channel.
