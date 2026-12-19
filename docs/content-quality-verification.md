# Multilingual content-quality verification

The verification pipeline is a read-only audit of existing content bundles. It joins records to the repository's canonical chapter/verse numbering, checks source claims only against a supplied pinned Sanskrit bundle, runs deterministic structure/script/governance checks, and can request four independent AI reviews: translation quality, native-language quality, independent semantic review, and adversarial review.

It does **not** edit or publish content, approve source rights, assert a verified edition, or claim human/scholarly/native-speaker review. An automated `PASS` is not editorial approval. Provider suitability for every language is currently `not_benchmarked`, and terminology flags are not reviewer-approved glossary decisions.

## Run locally

Requires the repository's Node.js version. Run a zero-provider audit first:

```sh
npm run verify:content-quality -- \
  --deterministic-only \
  --as-of 2026-12-14T00:00:00.000Z \
  --output-dir /tmp/gita-content-quality
```

To include AI reviews, configure one or more provider keys and models in the process environment, then omit `--deterministic-only`. For example:

```sh
export CONTENT_QUALITY_PROVIDER_ORDER=gemini,nvidia,openai-compatible
export CONTENT_QUALITY_GEMINI_API_KEY=…
export CONTENT_QUALITY_GEMINI_MODEL_EN=…
export CONTENT_QUALITY_GEMINI_MODEL_TE=…
export CONTENT_QUALITY_GEMINI_MODEL_HI=…

npm run verify:content-quality -- \
  --languages en,te,hi \
  --output-dir /tmp/gita-content-quality
```

Provider keys are optional per provider; configure only providers you intend to use. Model resolution supports per-language variables such as `CONTENT_QUALITY_GEMINI_MODEL_TE`, followed by provider-level defaults (`CONTENT_QUALITY_GEMINI_MODEL`, `GEMINI_MODEL`, and the existing `GITA_TRANSLATION_MODEL` fallback for Gemini). NVIDIA and generic OpenAI-compatible providers have corresponding `CONTENT_QUALITY_NVIDIA_*` and `CONTENT_QUALITY_OPENAI_*` variables. The generic compatible adapter accepts only HTTPS base URLs. Request interval, timeout, retry count, and fallback order can be bounded with CLI options and environment variables; see `--help` for all available flags.

Keep keys in a secret manager or shell environment. Do not put them in source control, CLI arguments, reports, or committed `.env` files. The audit avoids writing credentials into provider descriptors, result records, cache entries, and reports.

## Inputs

Defaults are resolved from the repository:

- `data/scripture/wikisource-700.bundle.json` — optional pinned Sanskrit source bundle.
- `data/translations/drafts.bundle.json` and `data/explanations/drafts.bundle.json`.
- `data/daily-quotes/drafts.bundle.json`.
- `static/data/word-meanings/{locale}.json` for registered locales.
- `src/lib/data/wisdom-drafts.ts` for unmapped editorial wisdom drafts.

Override paths with `--source`, `--translations`, `--explanations`, `--daily-quotes`, `--word-meanings-root`, `--wisdom-drafts`, `--data-root`, and `--static-root`. The central language registry is `src/lib/data/language-registry.ts`; it separates supported interface locales from the locales/content types currently enabled for draft auditing. The Phase 8 audit set and default verification-language set derive from this registry.

If the pinned source bundle is absent, the audit records source integrity as unavailable/`REVIEW`; it does not treat source text embedded in generated drafts as canonical evidence. The existing workspace currently lacks `data/scripture/wikisource-700.bundle.json`, so do not interpret bundle-size or script checks as verse concordance or source validation. Editorial wisdom drafts are not verse-mapped. Daily selections are explicitly treated as editorial reflections rather than direct scripture quotations.

## Reports and resume state

The default output directory is `reports/content-quality`. For an ad hoc local run, prefer a temporary output directory outside the repository. The CLI protects source/content roots, checks canonical paths and symlink aliases, rejects input/report/state/history collisions, and fails closed on malformed state/history rather than replacing it.

A run writes a self-contained `quality-dashboard.html` alongside six machine-readable/text reports:

1. `quality-dashboard.html` — responsive, accessible triage dashboard with language coverage, issue summaries, evidence/recommendations, and links to the complete reports.
2. `summary.json` and `summary.md` — triage, scope, provider/cache configuration, limitations, and safeguards.
3. `language-summary.json` — registered languages, coverage, validation metadata, and pending human review.
4. `issues.json` — grouped deterministic/provider/agent findings with affected-record counts.
5. `agent-disagreements.json` — independent-agent disagreements; no voting or consensus resolution.
6. `correction-proposals.json` — evidence-backed, script-checked, before/after-hash-pinned proposals.

The dashboard is static and self-contained: it runs no JavaScript, does not fetch external resources, escapes report text before rendering, and keeps the no-publication/human-review warning visible.

`state.json` contains resumable AI-agent cache results. Cache keys include the full record, language criteria, agent/prompt version, and configured provider/model descriptors. Unchanged inputs are reused by default; `--refresh` bypasses cached results for a run, while `--no-resume` disables reuse without deleting prior state. Save `correction-history.jsonl` with the cache state when preserving an audit trail. The history is append-only; conflicting immutable events or malformed trailing data stop the run.

Suggested corrections are never applied automatically. The report and ledger explicitly retain `humanReviewStatus: pending`, `autoApplied: false`, and `published: false`.

## Triage and interpretation

- **PASS** — deterministic checks passed and each configured independent AI agent returned no actionable issue. This is automated-only, not human or scholarly verification.
- **REVIEW** — evidence is missing, an AI review was skipped/failed, or a reviewer must resolve an actionable finding.
- **FAIL** — a deterministic structural or supplied-source-integrity requirement failed. AI results cannot override this status.

No agent confidence score or majority vote is used. Numeric confidence is not requested or retained. Publication eligibility remains false for every record in every report.

## GitHub Actions

The manual `Verify multilingual content quality` workflow is deliberately **not** scheduled and does not run on pull requests. Its default mode is deterministic-only; AI mode is a separate manual choice, restricted to the trusted `main` ref and repository secrets. Outputs are uploaded as a short-lived artifact and are not committed to content bundles. A missing source bundle remains visible as a blocker instead of being silently replaced with embedded claims.

## Tests

```sh
node --test scripts/lib/content-quality/*.test.mjs scripts/verify-content-quality.test.mjs
npm test
npm run check
```
