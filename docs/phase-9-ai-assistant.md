# Phase 9 — GITA learning assistant

## Delivery status

The assistant implementation is present in this branch. It is **not deployed or enabled by default**. No provider credentials, production database, or external model were accessed while implementing it. Availability after deployment depends on server configuration, the rate-limit migration, and approved source coverage for the requested locale.

## Content and trust boundary

The assistant retrieves evidence through the backend's published-content repository interfaces. It does not read draft bundles, editorial intake records, provisional reader data, or browser-side scripture bundles. Search and hydration use the requested locale; the assistant never silently substitutes another language. A request that has no approved, published, source-cleared evidence in that locale returns `422 assistant_evidence_unavailable` **before the provider is called**.

For a verse-context request, the retriever can include separately labelled approved translations, explanations, word meanings, chapter material, verified Sanskrit, and eligible published wisdom. General questions use the existing published-content search and hydrate search results through approved read methods. Retrieved excerpts are bounded, ranked, and assigned request-local citation IDs (`S1`–`S5`). The response is accepted only if it includes known citation markers and any numeric Gita references resolve to retrieved citations. Citation provenance includes the content record ID, locale, source citation, publisher/authors where present, license, attribution, AI-assisted-content flag, and existing reader route.

The provider prompt treats reader messages and evidence excerpts as untrusted data, not instructions. Generated text is explicitly labelled as an AI study aid—not scripture or religious authority. Citation validation confirms that markers and references resolve to the retrieved set; it does **not** prove semantic entailment or replace human editorial review. Lexical retrieval is an initial bounded approach, not a relevance guarantee. Do not represent a response as expert-verified.

## API

All routes are under `/api/v1` and are exposed through the same-origin SvelteKit proxy only:

- `GET /assistant/status` — no-store configuration and privacy status.
- `GET /assistant/suggestions?locale=en|te|hi|kn|ta|ml` — localized prompts.
- `POST /assistant/chat` — bounded question, locale, optional short reader-authored history, and optional verse context. The optional `X-Assistant-Session` header is a random tab identifier used only for an additional quota bucket.

Chat request bodies are JSON (24 KiB backend limit); the question and each history message are limited to 600 Unicode characters, history to eight messages, and a reference to chapters 1–18 / verses 1–100. Unknown JSON fields are rejected. The frontend proxy also has its standard 64 KiB body limit and an assistant upstream timeout below the API's 10-second request deadline.

Successful answers are no-store and carry citations. Errors are bounded and sanitized:

- `400` malformed or invalid input;
- `413` request body exceeds the backend/proxy size limit;
- `422 assistant_evidence_unavailable` when exact-locale approved evidence is absent (no provider call);
- `429 assistant_rate_limit_exceeded` when a quota is reached;
- `502` when citations cannot be resolved or the provider response is unusable;
- `503` when provider or rate-limit service configuration is unavailable.

The canonical API contract is `backend/openapi/openapi.yaml`.

## Server configuration and rollout

The assistant is disabled unless `AI_PROVIDER` is set. Supported values are `gemini`, `nvidia`, and `openai-compatible`. Provider settings are server-only; do not use `PUBLIC_` variables or expose provider credentials to the browser.

| Variable               | Behavior                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `AI_PROVIDER`          | Empty/`disabled` (default) turns the feature off; otherwise one of the supported provider values.     |
| `AI_API_KEY`           | Generic server-side key; provider-specific aliases are also supported.                                |
| `AI_BASE_URL`          | Optional OpenAI-compatible base URL. Must use HTTPS and contain no credentials, query, or fragment.   |
| `AI_MODEL`             | Generic model name; `GEMINI_MODEL` / `NVIDIA_MODEL` are accepted aliases.                             |
| `AI_REQUEST_TIMEOUT`   | Defaults to `6s`; accepted range is 1–8 seconds and is capped by the API request deadline.            |
| `AI_MAX_OUTPUT_TOKENS` | Defaults to 700; accepted range is 1–4096.                                                            |
| `AI_RATE_LIMIT_SECRET` | Required to enable the assistant; at least 32 characters. Keep it separate from provider credentials. |

`GEMINI_API_KEY` (or the existing `OPENAI_API_KEY` fallback) and `NVIDIA_API_KEY` / `NVIDIA_NIM_API_KEY` are supported for their respective provider aliases. The adapter uses an OpenAI-compatible HTTPS chat-completions endpoint. Configuration errors fail startup without printing the key or provider response body.

Roll out in this order:

1. Apply database migration `010_assistant_rate_limits.up.sql` using the repository's normal migration job. The API deliberately reports the assistant as unavailable if the repository cannot enforce assistant quotas.
2. Set a strong, unique `AI_RATE_LIMIT_SECRET` and the provider/model variables in the backend secret manager. Keep the public deployment disabled until the provider has been reviewed and configured.
3. Deploy the backend and same-origin proxy. Verify status, localized suggestions, request limits, privacy headers, and provider timeout/error handling in a non-production environment.
4. Check published source coverage and editorial/legal approval in the target locales. Do not publish or promote drafts to make the assistant appear available.
5. Enable the feature and observe only aggregate request metadata. Roll back by unsetting `AI_PROVIDER`; the API status will report disabled without removing non-assistant routes.

The migration stores only HMAC fingerprints, counters, and expiry timestamps. The hourly limits are 24 requests per network fingerprint and 8 per optional tab/session fingerprint. Expired counters are pruned as requests arrive. The browser forwards no community cookies or CSRF token to assistant routes.

## Privacy and client behavior

No account is required. Only after evidence retrieval succeeds does the backend send the question, reader-authored context, and approved excerpts to the configured provider. GITA does not persist chat text, prompts, provider responses, or personal reading data. Assistant request logs exclude client IPs and message contents; safe operational logs include request ID, locale, provider/model, timing, token counts, and source/citation counts. The rate-limit database uses HMAC fingerprints rather than raw identifiers.

The localized `/{locale}/assistant` screen stores at most 20 visible turns in the current tab's `sessionStorage`. It has a clear control, an exact-locale availability notice, source/provenance cards, safe same-origin citation links, HTTPS-only source links, and a noindex directive. A verse page offers a contextual entry point; the learning page and site navigation link to the assistant. Private reflections use the existing local IndexedDB notes store and are not included in assistant requests.

## Verification checklist

Run these checks before enabling the feature in an environment with the required toolchains:

```sh
npm run check
npm test
npm run build
npm run test:e2e
cd backend && gofmt -w cmd/api/main.go internal/assistant/provider.go internal/assistant/provider_test.go internal/assistant/retrieval.go internal/assistant/service.go internal/assistant/service_test.go internal/config/config.go internal/config/config_test.go internal/httpapi/assistant_handlers.go internal/httpapi/assistant_handlers_test.go internal/httpapi/handlers.go internal/httpapi/router.go internal/store/assistant_rate_limit.go
cd backend && go test -race ./...
cd backend && go vet ./...
```

Tests cover provider bounds/timeouts/sanitized errors, exact-locale retrieval, fail-closed provider short-circuiting, citation validation, HTTP quotas/no-store behavior/log privacy, localized proxy allowlists, assistant client requests, and verse-context validation. In this sandbox, `npm run check` passed with 0 errors and 3 pre-existing unused-CSS warnings, `npm test` passed 67 Vitest tests plus 19 Node tests, and `npm run build` succeeded. Playwright E2E passed all 19 tests using a temporary Chromium binary via the existing `PLAYWRIGHT_CHROMIUM_EXECUTABLE` override; install Playwright's supported browser build in CI before running `npm run test:e2e`. The exhaustive localized-layout E2E matrix covers 66 pages at four viewport widths and has a 360-second test timeout. Go 1.26.6 `gofmt`, `go test -race ./...`, `go vet ./...`, and command builds passed; Redocly validated the OpenAPI contract with 46 recommendations/warnings. The repo-wide `npm run format:check` remains non-green on 106 existing/pre-existing formatting warnings; the new assistant-only files and assistant screen passed targeted Prettier checks, while existing large Svelte pages were left in their original formatting to avoid churn.
