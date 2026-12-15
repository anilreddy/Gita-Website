#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TRANSLATION_LANGUAGES,
  buildTranslationMessages,
  makeDraftBundle,
  makeDraftRecord,
  validateTranslationBatch
} from './lib/translation-draft-generator.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}
if (args.includes('--help')) {
  process.stdout.write(
    'Usage: OPENAI_API_KEY=... OPENAI_MODEL=... node scripts/generate-translation-drafts.mjs [--input SanskritBundle.json] [--output drafts.bundle.json] [--batch-size 10] [--concurrency 2]\n' +
    'Generates original AI-assisted drafts only. It never approves, stages, or publishes scripture.\n'
  );
  process.exit(0);
}

const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL;
if (!apiKey) throw new Error('OPENAI_API_KEY is required. Configure it as a protected GitHub Actions secret; do not put it in source code.');
if (!model) throw new Error('OPENAI_MODEL is required. Configure it as the GITA_TRANSLATION_MODEL GitHub Actions variable.');
const endpoint = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '') + '/chat/completions';
const inputPath = resolve(root, option('--input', 'data/scripture/wikisource-700.bundle.json'));
const outputPath = resolve(root, option('--output', 'data/translations/drafts.bundle.json'));
const batchSize = Number(option('--batch-size', '10'));
const concurrency = Number(option('--concurrency', '1'));
const minIntervalMs = Number(option('--min-interval-ms', '15000'));
const languageCodes = option('--languages', 'en,te,hi').split(',').map((code) => code.trim()).filter(Boolean);
const supportedLanguageCodes = new Set(TRANSLATION_LANGUAGES.map(({ code }) => code));
if (!languageCodes.length || new Set(languageCodes).size !== languageCodes.length ||
    languageCodes.some((code) => !supportedLanguageCodes.has(code))) {
  throw new Error('--languages must be a comma-separated list of unique supported codes: ' +
    TRANSLATION_LANGUAGES.map(({ code }) => code).join(',') + '.');
}
if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 20) throw new Error('--batch-size must be an integer from 1 to 20.');
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) throw new Error('--concurrency must be an integer from 1 to 4.');
if (!Number.isInteger(minIntervalMs) || minIntervalMs < 0 || minIntervalMs > 120000) throw new Error('--min-interval-ms must be an integer from 0 to 120000.');

const sourceBundle = JSON.parse(await readFile(inputPath, 'utf8'));
const sourceVerses = Array.isArray(sourceBundle?.verses) ? sourceBundle.verses : [];
if (sourceVerses.length !== 700) throw new Error('Sanskrit source must contain exactly 700 verse records; found ' + sourceVerses.length + '.');
const sourceFingerprint = {
  sourceUrl: sourceBundle?.source?.url ?? '',
  sourceLicense: sourceBundle?.source?.license ?? '',
  sourceRevision: sourceBundle?.edition?.sourceRevision ?? sourceBundle?.source?.citation ?? '',
  verses: sourceVerses
};
const sourceHash = createHash('sha256').update(JSON.stringify(sourceFingerprint)).digest('hex');
const sourceByReference = new Map();
for (const verse of sourceVerses) {
  const key = verse.chapter + '.' + verse.verse;
  if (!Number.isInteger(verse.chapter) || !Number.isInteger(verse.verse) || !verse.devanagari || !verse.roman) {
    throw new Error('Sanskrit source has an invalid or incomplete record at ' + key + '.');
  }
  if (sourceByReference.has(key)) throw new Error('Sanskrit source contains duplicate reference ' + key + '.');
  sourceByReference.set(key, verse);
}
if (sourceByReference.size !== 700) throw new Error('Sanskrit source does not contain 700 unique references.');

let existingRecords = [];
try {
  const existing = JSON.parse(await readFile(outputPath, 'utf8'));
  if (existing.sourceBundleSha256 !== sourceHash) {
    throw new Error('Existing draft bundle was generated from a different Sanskrit source revision. Use a new output path rather than mixing editions.');
  }
  existingRecords = Array.isArray(existing.records) ? existing.records : [];
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const recordsByKey = new Map();
for (const record of existingRecords) {
  const key = record.language + ':' + record.chapter + '.' + record.verse;
  if (recordsByKey.has(key)) throw new Error('Existing output has duplicate draft record ' + key + '.');
  recordsByKey.set(key, record);
}

const selectedLanguages = TRANSLATION_LANGUAGES.filter(({ code }) => languageCodes.includes(code));
const tasks = [];
for (const language of selectedLanguages) {
  for (let start = 0; start < sourceVerses.length; start += batchSize) {
    const batch = sourceVerses.slice(start, start + batchSize);
    const missing = batch.filter((verse) => !recordsByKey.has(language.code + ':' + verse.chapter + '.' + verse.verse));
    if (missing.length) tasks.push({ languageCode: language.code, verses: missing });
  }
}
const totalTasks = tasks.length;
let completedTasks = 0;
let cursor = 0;
let failure = null;

// A shared request gate spaces calls across all workers, including retries.
// Gemini quotas are project/model scoped, so separate workers must not burst
// requests independently.
let requestGate = Promise.resolve();
let nextRequestAt = 0;
async function waitForRequestSlot() {
  let release;
  const previous = requestGate;
  requestGate = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    nextRequestAt = Date.now() + minIntervalMs;
  } finally {
    release();
  }
}

async function requestBatch(task) {
  const messages = buildTranslationMessages(task.languageCode, task.verses);
  const expectedReferences = task.verses.map((verse) => verse.chapter + '.' + verse.verse);
  let invalidResponseCount = 0;
  const schema = {
    type: 'json_schema',
    json_schema: {
      name: 'gita_translation_batch',
      strict: true,
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          translations: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                chapter: { type: 'integer' },
                verse: { type: 'integer' },
                text: { type: 'string' }
              },
              required: ['chapter', 'verse', 'text']
            }
          }
        },
        required: ['translations']
      }
    }
  };
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    let response;
    try {
      await waitForRequestSlot();
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + apiKey,
          'content-type': 'application/json'
        },
        // Google's OpenAI-compatible Gemini endpoint does not need the
        // OpenAI-specific store flag; omit it for maximum compatibility.
        body: JSON.stringify({ model, messages, response_format: schema }),
        signal: AbortSignal.timeout(120000)
      });
    } catch (error) {
      if (attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(60000, 1500 * (2 ** (attempt - 1)))));
      continue;
    }
    const rawBody = await response.text();
    let parsedBody = {};
    try { parsedBody = rawBody ? JSON.parse(rawBody) : {}; } catch { /* retain raw provider body for diagnostics */ }
    const body = Array.isArray(parsedBody) ? (parsedBody[0] ?? {}) : parsedBody;
    if (response.status === 429) {
      const apiError = body?.error ?? {};
      const details = apiError?.details ?? [];
      const quotaViolation = details.find((detail) => detail?.['@type']?.includes?.('QuotaFailure'))
        ?.violations?.[0];
      const retryInfo = details.find((detail) => detail?.['@type']?.includes?.('RetryInfo'));
      const detailReason = quotaViolation?.reason ?? apiError?.status;
      const code = apiError.code ?? apiError.status ?? apiError.type ?? detailReason ?? 'unknown_429';
      const message = apiError.message ?? body?.message ?? (rawBody || 'The provider returned an empty error body.').slice(0, 1600);
      const isDailyFreeTierLimit = String(quotaViolation?.quotaMetric ?? message)
        .includes('generate_content_free_tier_requests') ||
        /per day limit exceeded on Free Tier/i.test(String(message));
      if (isDailyFreeTierLimit) {
        const retryDelay = retryInfo?.retryDelay ?? '';
        throw new Error(
          'Gemini free-tier daily request quota is exhausted for model ' + model +
          '. This is not a temporary per-minute rate limit; retries will not help. ' +
          'Google says to retry after ' + (retryDelay || 'the quota reset') +
          '. Completed draft records have been checkpointed. Check https://aistudio.google.com/rate-limit ' +
          'and rerun with resume_from_run_id after the quota resets. Provider message: ' +
          String(message).slice(0, 1200)
        );
      }
      const requestId = response.headers.get('x-request-id')
        ?? response.headers.get('request-id')
        ?? response.headers.get('x-goog-request-id')
        ?? 'not provided';

      // Quota/billing failures do not recover by retrying. Stop immediately with
      // an actionable message instead of waiting through exponential backoff.
      if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') {
        throw new Error(
          'OpenAI API quota/billing limit reached (' + code + '). Check API billing, credits, and project usage limits. ' +
          'Request ID: ' + requestId + '. API message: ' + message
        );
      }

      // Rate limits can recover. Honor both standard and OpenAI millisecond
      // retry headers, then fall back to bounded exponential backoff.
      const retryAfterSeconds = Number(response.headers.get('retry-after'));
      const retryAfterMs = Number(response.headers.get('retry-after-ms'));
      const delay = Number.isFinite(retryAfterMs) && retryAfterMs > 0
        ? Math.min(120000, retryAfterMs)
        : Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? Math.min(120000, retryAfterSeconds * 1000)
          : Math.min(120000, 3000 * (2 ** (attempt - 1)));
      if (attempt === 6) {
        throw new Error(
          'OpenAI API rate limit persisted after ' + attempt + ' attempts (' + code + '). ' +
          'Reduce concurrency/batch size or check your project rate limits. Request ID: ' +
          requestId + '. API message: ' + message
        );
      }
      process.stderr.write(
        'Gemini/API rate limit for ' + task.languageCode + ' batch; retrying in ' +
        Math.ceil(delay / 1000) + 's (attempt ' + attempt + '/6, code: ' + code +
        '). Provider message: ' + String(message).slice(0, 500) + '\\n'
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    if (response.status >= 500) {
      if (attempt === 6) {
        throw new Error('Translation API returned HTTP ' + response.status + ' after ' + attempt + ' attempts.');
      }
      const retryAfter = Number(response.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(60000, retryAfter * 1000)
        : Math.min(60000, 2000 * (2 ** (attempt - 1)));
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    if (!response.ok) {
      const message = body?.error?.message
        ?? body?.message
        ?? (rawBody || 'HTTP ' + response.status).slice(0, 1600);
      const requestId = response.headers.get('x-request-id')
        ?? response.headers.get('request-id')
        ?? 'not provided';
      throw new Error(
        'Translation API request failed (HTTP ' + response.status + '): ' +
        String(message) + ' (request ID: ' + requestId + ').'
      );
    }
    const choice = body?.choices?.[0];
    if (choice?.finish_reason !== 'stop') {
      throw new Error('Translation API returned an incomplete response for ' + task.languageCode + ' batch.');
    }
    if (choice?.message?.refusal) {
      throw new Error('Translation API refused a batch for ' + task.languageCode + '.');
    }
    let payload;
    try {
      payload = JSON.parse(choice?.message?.content ?? '');
    } catch {
      throw new Error('Translation API returned invalid JSON for ' + task.languageCode + ' batch.');
    }
    try {
      return validateTranslationBatch(task.languageCode, task.verses, payload);
    } catch (error) {
      invalidResponseCount += 1;
      if (invalidResponseCount >= 3 || attempt === 6) {
        throw new Error(
          task.languageCode + ' batch failed validation after ' + invalidResponseCount +
          ' model response(s). Expected only these references: ' + expectedReferences.join(', ') +
          '. Last validation error: ' + error.message
        );
      }
      // Keep the malformed response out of the draft bundle. Ask the model to
      // repair only the requested references, explicitly enumerating the
      // allowed chapter/verse pairs. The next response must pass the same
      // independent local validator before any record can be checkpointed.
      messages.push({ role: 'assistant', content: choice.message.content });
      messages.push({
        role: 'user',
        content: [
          'Your previous response failed validation: ' + error.message,
          'Regenerate the ENTIRE translations array. Do not add commentary.',
          'The ONLY allowed references are: ' + expectedReferences.join(', ') + '.',
          'Use each allowed reference exactly once. Do not infer, add, substitute, or renumber any chapter or verse.',
          'Preserve the original Sanskrit verse order and translate the exact corresponding Sanskrit text from the original request.'
        ].join(' ')
      });
      process.stderr.write(
        'Invalid ' + task.languageCode + ' batch response; requesting corrected references (' +
        invalidResponseCount + '/3).\n'
      );
    }
  }
  throw new Error('Translation API retries exhausted.');
}

let persistChain = Promise.resolve();
function persist() {
  persistChain = persistChain.then(async () => {
    const records = [...recordsByKey.values()].sort((a, b) =>
      a.language.localeCompare(b.language) || a.chapter - b.chapter || a.verse - b.verse
    );
    const bundle = makeDraftBundle(sourceBundle, sourceHash, records, new Date().toISOString(), languageCodes);
    await mkdir(dirname(outputPath), { recursive: true });
    const temporaryPath = outputPath + '.tmp';
    await writeFile(temporaryPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
    await rename(temporaryPath, outputPath);
  });
  return persistChain;
}

async function worker() {
  while (!failure) {
    const index = cursor++;
    if (index >= tasks.length) return;
    const task = tasks[index];
    try {
      const translations = await requestBatch(task);
      const generatedAt = new Date().toISOString();
      for (const translation of translations) {
        const sourceVerse = sourceByReference.get(translation.chapter + '.' + translation.verse);
        const record = makeDraftRecord(task.languageCode, translation, sourceVerse, model, generatedAt);
        recordsByKey.set(task.languageCode + ':' + translation.chapter + '.' + translation.verse, record);
      }
      await persist();
      completedTasks += 1;
      process.stdout.write('Completed ' + completedTasks + '/' + totalTasks + ' batches; total draft records ' + recordsByKey.size + '/4200.\n');
    } catch (error) {
      failure = error;
      return;
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));
if (failure) throw failure;
await persist();
const expected = selectedLanguages.length * 700;
if (recordsByKey.size !== expected) {
  throw new Error('Draft generation incomplete: expected ' + expected + ' records, found ' + recordsByKey.size + '. The partial bundle is preserved for safe resume.');
}
process.stdout.write('Generated ' + recordsByKey.size + ' original AI-assisted translation drafts. All remain draft/pending; none are publication-ready.\n');
