# Phase 9 — AI learning assistant: repository audit and implementation plan

**Audit baseline:** `origin/main` at `decdece` (fast-forwarded into the active Arena branch before this audit). This is a repository/CI review only; no production database, provider credentials, or external model was accessed.

## Repository findings

- **Frontend:** SvelteKit 3/Svelte 5, TypeScript, six locale routes (`en`, `te`, `hi`, `kn`, `ta`, `ml`), Cloudflare adapter, same-origin API proxy, localized messages, Playwright and Vitest. There is no assistant route or browser-facing AI service.
- **Backend:** Go 1.26, Chi, pgx/PostgreSQL, migrations `001`–`009`, OpenAPI, request IDs, structured request logs, bounded requests, security headers, CORS, and a 10-second router timeout. The API has no runtime LLM provider layer.
- **Approved-content boundary:** public scripture, translations, word meanings, explanations, and wisdom are already queried through provenance/review/publication joins. Reuse those reads; do not read draft files or editorial-intake tables for RAG. The request to restore provisional drafts is reflected in the current tree, but those AI-assisted pending drafts are not assistant evidence.
- **Content readiness:** the checked-in translation bundle has 2,100 AI-assisted `draft/pending` records; the verified Sanskrit bundle and word-meaning draft bundle are absent. The repository does not establish production database coverage. The assistant must return a clear evidence-unavailable response, without calling a provider, when approved sources for the requested locale are absent.
- **Retrieval:** PostgreSQL search is published-content-only substring `ILIKE`; no full-text, trigram, or vector extension/index is present. Given the bounded 700-reference corpus and multilingual requirements, start with lexical retrieval over existing published search/read APIs. Do not add an external vector service or embeddings until corpus scale and retrieval evaluation justify it.
- **Provider capability:** translation and word-meaning generation scripts use OpenAI-compatible chat-completions requests; workflows configure Gemini and NVIDIA NIM models. These are generation workflows, not a reusable runtime adapter. Provider secrets are not in `.env.example` today.
- **Existing user experience/data:** `LearningPaths.svelte` has five chapter-based paths and local chapter progress. Bookmarks, collections, notes, and recent reading are local-first (IndexedDB/localStorage); reuse them and do not create duplicate personal-data tables. Wisdom/category pages already enforce published backend content, while static AI wisdom drafts are separate and must not enter retrieval.
- **Security/operations:** the frontend proxy allowlists paths, bounds JSON request bodies at 64 KiB, filters forwarded cookies, and currently times out upstream requests after 8 seconds. The Go API has a privacy-preserving HMAC rate-limit store for community actions, but its migration currently restricts accepted scopes. CI runs frontend checks/tests/build, Playwright, Go race tests/vet/build against PostgreSQL, dependency scanning, container builds, and a Wrangler dry run.
- **Phase 8 dependency:** source/edition registry and editorial publication gates exist. The 700-reference concordance, verse-level verification desk, and reporting remain incomplete; no assistant feature should imply that those reviews or any rights/publication decisions are complete.

## Proposed architecture

1. **Retrieval service:** a separately testable Go package consumes only published repository interfaces, searches exact requested locale, ranks source records, and returns stable source IDs plus provenance. Citations are validated against that returned set; an empty set short-circuits before provider invocation.
2. **Provider adapter:** server-only OpenAI-compatible chat-completions adapter, configurable for Gemini, NVIDIA NIM, and other compatible endpoints. Validate HTTPS configuration, bound input/output/time/retries, and expose a mockable interface for CI. Never send keys or full conversations to logs.
3. **API:** versioned chat, suggestions, verse-explain/related, learning-journey, and feedback routes behind the same-origin proxy. Reuse request IDs, safe errors, request bounds, and the HMAC rate-limit table with narrowly added AI scopes. Keep chat history out of PostgreSQL.
4. **Frontend:** localized `/{locale}/assistant` page, contextual verse entry point, citations linking to existing reader routes, retry/clear/copy states, and session-only conversation state. Reuse bookmarks/notes and existing chapter learning paths. Show a source-availability notice instead of English or unreviewed fallbacks.
5. **Trust and observability:** treat retrieved text as quoted data, not instructions; require citations to resolve to retrieved sources; reject fabricated references; explicitly label generated interpretation; log only request ID, locale, provider/model, latency, token counts, status, and retrieval/citation outcomes.
6. **Retrieval choice:** begin with exact-locale lexical search and a small ranked result set using existing approved-content SQL. Add tests and measure relevance before considering new search indexes or embeddings.

## Staged implementation

1. Add domain types, provider interface/adapter, configuration validation, and deterministic unit tests.
2. Add approved-source retrieval and citation validation with fail-closed tests for unpublished, wrong-locale, and empty content.
3. Add API endpoints, rate limits, request budgets, safe logging, and OpenAPI updates.
4. Add localized assistant and verse-context UI; integrate personal learning locally without server-side conversation retention.
5. Add journey entry points, accessibility/mobile/E2E coverage, operational docs, and final security/performance review.

**Delivery constraint:** continue on the active Arena branch; the session branch is fixed. No production deployment or source/rights/edition/publication decision is part of this implementation.

## Implementation outcome

The branch implements the core assistant loop: server-only compatible-provider configuration, bounded provider calls, exact-locale published-content retrieval, provenance-bearing citation validation, fail-closed evidence handling, no-store status/suggestions/chat endpoints, HMAC-backed hourly quotas, the localized assistant page, verse context, learning/navigation links, and local-only reflections. The same-origin proxy exposes only the three assistant routes and forwards no community cookies or CSRF data.

The scope is intentionally limited to status, localized suggestions, and chat. There is no separate feedback endpoint or server-persisted journey/conversation API; feedback and personal progress would require their own retention and editorial policies. The UI reuses the existing local stores instead. Implementation, environment configuration, rollout, privacy notes, limitations, and verification commands are recorded in `docs/phase-9-ai-assistant.md`.
