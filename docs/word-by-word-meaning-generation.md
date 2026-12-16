# Bhagavad Gita word-by-word meaning drafts

## Initial rollout scope

The initial content rollout generates original AI-assisted Sanskrit word glosses for all 700 canonical Bhagavad Gita references in **English, Hindi, and Telugu** (2,100 verse-language records). Each gloss is aligned to the exact whitespace/punctuation-delimited Devanagari token sequence in the pinned Sanskrit source. Compounds remain intact when the canonical source presents them as one token.

Kannada, Tamil, and Malayalam remain supported locales in the generator and validator, but are deferred to a later rollout. They are not included in the default workflow run.

The existing verse reader already displays published word-meaning records. This workflow prepares the missing content corpus; it does not change the live publication state.

## Run

1. Configure the Gemini secret `GEMINI_API_KEY` (or legacy `OPENAI_API_KEY`) and repository variable `GITA_TRANSLATION_MODEL` to retain Gemini generation.
2. For NVIDIA NIM, configure the GitHub Actions secret `NVIDIA_API_KEY` and repository variable `NVIDIA_MODEL` (the workflow falls back to `GITA_TRANSLATION_MODEL` if `NVIDIA_MODEL` is not set).
3. Open GitHub Actions and run **Generate English, Hindi and Telugu word-by-word meaning drafts**; choose `gemini` or `nvidia` in the provider input. Gemini remains the default.
4. Keep the default locale selection `en,hi,te` for the initial rollout.
5. If interrupted, use the previous run ID to resume from its uploaded checkpoint artifact.
6. Review the generated draft PR and CSV audit register.

Both providers use their OpenAI-compatible chat-completions interface. NVIDIA NIM uses `https://integrate.api.nvidia.com/v1`; Gemini retains `https://generativelanguage.googleapis.com/v1beta/openai`.

The workflow verifies the pinned Sanskrit source revisions, extracts the canonical 700-verse bundle, generates token-level glosses in batches, and audits exact token order and language coverage.

## Draft and review policy

Every record is marked:
- `workflowStatus: draft`
- `reviewStatus: pending`
- `isAiAssisted: true`
- `reviewer: null`
- `reviewedAt: null`

Each word entry includes the exact Sanskrit token, IAST transliteration, localized meaning, and optional grammatical/contextual notes. The model is instructed to work directly from the supplied Sanskrit and not reproduce modern published translations or glossaries.

The generated bundle is not automatically imported or published. Before content is submitted through the editorial workflow, reviewers must verify Sanskrit tokenization, sandhi/compound handling, grammatical form, contextual sense, native-language accuracy, source attribution, and applicable rights notices. Only the existing editorial review and publisher workflow can make records visible on the public site.

## Validation

The generator rejects missing, duplicate, unexpected, reordered, or altered Sanskrit tokens; incomplete verse coverage; wrong target scripts; and malformed localized meanings/notes. The audit checks all verse references, token sequences, draft flags, and source traceability.
