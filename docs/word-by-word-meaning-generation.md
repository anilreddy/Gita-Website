# Bhagavad Gita word-by-word meaning drafts

## Initial rollout scope

The initial content rollout generates original AI-assisted Sanskrit word glosses for all 700 canonical Bhagavad Gita references in **English, Hindi, and Telugu** (2,100 verse-language records). Each gloss is aligned to the exact whitespace/punctuation-delimited Devanagari token sequence in the pinned Sanskrit source. Compounds remain intact when the canonical source presents them as one token.

Kannada, Tamil, and Malayalam remain supported locales in the generator and validator, but are deferred to a later rollout. They are not included in the default workflow run.

The existing verse reader already displays published word-meaning records. This workflow prepares the missing content corpus; it does not change the live publication state.

## Run

1. For Gemini, configure the secret `GEMINI_API_KEY` (or legacy `OPENAI_API_KEY`) and repository variable `GITA_TRANSLATION_MODEL` (or `GEMINI_MODEL` if you want a separate Gemini model setting).
2. For NVIDIA NIM, configure the secret `NVIDIA_API_KEY` (or `NVIDIA_NIM_API_KEY`). The workflow defaults to the text-generation model `nvidia/nemotron-3.5-lightning-30b-a3b`; optionally override it with repository variable `NVIDIA_MODEL`. Do not use `nvidia/nemotron-3.5-decision-8b`: it is a decision/classification model and does not support text generation.
3. Open GitHub Actions and run **Generate English, Hindi and Telugu word-by-word meaning drafts**. The provider defaults to `auto`, which selects NVIDIA when either `NVIDIA_MODEL` or `GITA_TRANSLATION_MODEL` starts with `nvidia/`; otherwise it selects Gemini. You can explicitly choose `gemini` or `nvidia`.
4. Keep the default locale selection `en,hi,te` for the initial rollout.
5. If interrupted, use the previous run ID to resume from its uploaded checkpoint artifact.
6. Review the generated draft PR and CSV audit register.

Both providers use their OpenAI-compatible chat-completions interface. NVIDIA NIM uses `https://integrate.api.nvidia.com/v1`; Gemini retains `https://generativelanguage.googleapis.com/v1beta/openai`. NVIDIA requests use JSON mode, disable reasoning for the structured response, and are checked against the same strict local token/schema validator. The workflow explicitly disables streaming so the generator receives a complete JSON response.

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
