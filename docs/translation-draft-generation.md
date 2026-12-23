# Translation draft generation (English, Hindi, Telugu; six languages as long-term target)

## Approval and scope

This workflow prepares original AI-assisted translations directly from the pinned Sanskrit source. It does not copy modern published translations. The long-term target is 700 canonical references in each of English, Hindi, Telugu, Tamil, Kannada, and Malayalam (4,200 draft records). The initial rollout is limited to English, Telugu, and Hindi (2,100 records); Kannada, Tamil, and Malayalam remain marked “Coming soon” until their drafts and editorial review are complete.

User approval to proceed authorizes this project to prepare the draft content. It does not establish the legal rights status of the underlying source edition or approve any translation for publication. The generator therefore records source rights as pending and every translation as AI-assisted, draft, and pending review.

## Current status

As of 2026-12-20, drafts exist only for English, Hindi, and Telugu: `data/translations/drafts.bundle.json` holds 2,100 records (700 per language), all with review status `pending`. No Kannada, Tamil, or Malayalam drafts have been generated, and **0 of 700 verses are verified or published**. The workflow cannot currently run as documented: its required input, the Sanskrit source bundle `data/scripture/wikisource-700.bundle.json`, is not present in the repository.

## Required GitHub configuration

Before running the workflow, configure:

- Repository secret `GEMINI_API_KEY` (preferred) or `OPENAI_API_KEY` (legacy name): a Gemini API key from Google AI Studio. The workflow maps this secret to the request client's key variable. Never paste the key into chat, source files, workflow inputs, or logs.
- Repository variable `GITA_TRANSLATION_MODEL`: a Gemini model identifier enabled for your Gemini API project. For example, Google's OpenAI-compatibility guide currently demonstrates `gemini-4-hydrogen`.
- Workflow input `languages`: comma-separated locale codes. It defaults to `en,te,hi` for the initial release; supported values are `en,te,hi,kn,ta,ml`.
- The workflow routes requests to `https://generativelanguage.googleapis.com/v1beta/openai`; do not point a Gemini key at the default OpenAI endpoint.

The generator uses Google's OpenAI-compatible Chat Completions endpoint with a strict JSON Schema response format. See Google's [OpenAI compatibility guide](https://ai.google.dev/gemini-api/docs/openai) and [structured outputs guide](https://ai.google.dev/gemini-api/docs/structured-output).

## Run

1. Open GitHub Actions in the repository.
2. Select **Generate six-language translation drafts**.
3. Choose **Run workflow** on the intended branch.
4. The workflow verifies the pinned Sanskrit revisions, extracts and validates the 700-verse source, and generates the selected language batches (English, Hindi, Telugu by default).
5. It creates a **draft pull request** containing `data/translations/drafts.bundle.json` and uploads the audit/review artifacts.

The generator resumes from an existing partial bundle only when its Sanskrit source SHA-256 matches the current source text and pinned edition revision. If a workflow run is interrupted, its final step uploads the partial bundle as an artifact. Start another workflow run and supply that prior run ID in **resume_from_run_id** to restore the partial bundle. It refuses to mix translations generated from different source revisions. It retries transient API failures, limits concurrency, validates target script and exact verse coverage per batch, and serializes atomic checkpoints.

## Draft record and review requirements

Each record retains its Sanskrit source verse, IAST, source reference, model identifier, prompt version, generation timestamp, and explicit AI-assisted provenance. All records are initialized with:

- `workflowStatus: draft`
- `reviewStatus: pending`
- `isAiAssisted: true`
- `reviewer: null`
- `reviewedAt: null`

The audit requires 700 unique references per language and creates a CSV review register. Structural completeness does not establish translation accuracy, Sanskrit correctness, source redistribution rights, or publication readiness.

Native-language reviewers must assess meaning, grammar, fluency, philosophical terminology, consistency, and contextual fidelity. A Sanskrit reviewer should resolve source ambiguities. Page-level source licence evidence and required attribution/share-alike notices must be reviewed independently. Only the existing editorial workflow may authorize publication.

## Failure and cost controls

The workflow requires an explicitly configured API key and model. It uses batches of ten verses, at most two concurrent requests, bounded retries, and a six-hour job timeout. API usage is billed to the API project associated with the configured key. Review the model and account limits before starting. If interrupted, use the partial bundle artifact from that run as the next run's `resume_from_run_id`. Do not resume from an artifact if its source revision differs.
