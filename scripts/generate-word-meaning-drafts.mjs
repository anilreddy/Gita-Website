#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  WORD_MEANING_LANGUAGES, buildWordMeaningMessages, canonicalSanskritTokens, makeWordMeaningDraftBundle,
  makeWordMeaningDraftRecord, applyCuratedGlossCorrections, validateWordMeaningBatch
} from './lib/word-meaning-draft-generator.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; }
if (args.includes('--help')) {
  process.stdout.write('Usage: OPENAI_API_KEY=... OPENAI_MODEL=... node scripts/generate-word-meaning-drafts.mjs [--input SanskritBundle.json] [--output drafts.bundle.json] [--languages en,hi,te] [--batch-size 5] [--min-interval-ms 12000]\nGenerates original AI-assisted token gloss drafts only; it never approves or publishes content.\n');
  process.exit(0);
}
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL;
if (!apiKey || !model) throw new Error('OPENAI_API_KEY and OPENAI_MODEL are required; configure them as protected GitHub Actions secret/variable values.');
const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
const provider = process.env.AI_PROVIDER ?? (baseUrl.includes('integrate.api.nvidia.com') ? 'nvidia' : 'gemini');
if (!['gemini', 'nvidia'].includes(provider)) throw new Error('AI_PROVIDER must be gemini or nvidia.');
if (provider === 'nvidia' && /decision-8b/i.test(model)) throw new Error('The NVIDIA Nemotron Decision 8B model is a classification model and cannot generate word meanings. Use nvidia/nemotron-3.5-lightning-30b-a3b or another NVIDIA text-generation model.');
const maxOutputTokens = provider === 'nvidia' && /^openai\/gpt-oss-(?:120|20)b$/i.test(model) ? 4096 : 16384;
process.stdout.write('Selected provider: ' + provider + '; model: ' + model + '; max output tokens: ' + maxOutputTokens + '\n');
const endpoint = baseUrl + '/chat/completions';
const inputPath = resolve(root, option('--input', 'data/scripture/wikisource-700.bundle.json'));
const outputPath = resolve(root, option('--output', 'data/word-meanings/drafts.bundle.json'));
const batchSize = Number(option('--batch-size', '5'));
const minIntervalMs = Number(option('--min-interval-ms', '12000'));
const languageCodes = option('--languages', 'en,hi,te').split(',').map((code) => code.trim()).filter(Boolean);
const supported = new Set(WORD_MEANING_LANGUAGES.map(({ code }) => code));
if (!languageCodes.length || new Set(languageCodes).size !== languageCodes.length || languageCodes.some((code) => !supported.has(code))) throw new Error('Use unique supported --languages codes: ' + [...supported].join(',') + '.');
if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 10) throw new Error('--batch-size must be an integer from 1 to 10.');
if (!Number.isInteger(minIntervalMs) || minIntervalMs < 0 || minIntervalMs > 120000) throw new Error('--min-interval-ms must be an integer from 0 to 120000.');

const sourceBundle = JSON.parse(await readFile(inputPath, 'utf8'));
const sourceVerses = Array.isArray(sourceBundle?.verses) ? sourceBundle.verses : [];
if (sourceVerses.length !== 700) throw new Error('Sanskrit source must contain exactly 700 verse records; found ' + sourceVerses.length + '.');
const sourceHash = createHash('sha256').update(JSON.stringify({
  sourceUrl: sourceBundle?.source?.url ?? '',
  sourceLicense: sourceBundle?.source?.license ?? '',
  sourceRevision: sourceBundle?.edition?.sourceRevision ?? sourceBundle?.source?.citation ?? '',
  verses: sourceVerses
})).digest('hex');
const sourceByReference = new Map();
for (const verse of sourceVerses) {
  const key = verse.chapter + '.' + verse.verse;
  if (!Number.isInteger(verse.chapter) || !Number.isInteger(verse.verse) || !verse.devanagari || !verse.roman) throw new Error('Invalid Sanskrit source record at ' + key + '.');
  if (sourceByReference.has(key)) throw new Error('Duplicate Sanskrit reference ' + key + '.');
  sourceByReference.set(key, verse);
}
if (sourceByReference.size !== 700) throw new Error('Sanskrit source does not contain 700 unique references.');

let existingRecords = [];
let existingLanguages = null;
try {
  const existing = JSON.parse(await readFile(outputPath, 'utf8'));
  existingLanguages = Array.isArray(existing.languages) ? existing.languages.map((item) => item.code) : null;
  if (existing.sourceBundleSha256 !== sourceHash) throw new Error('Existing word-meaning bundle uses a different Sanskrit source revision; use a new output path.');
  existingRecords = Array.isArray(existing.records) ? existing.records : [];
} catch (error) { if (error.code !== 'ENOENT') throw error; }
if (existingRecords.length && (!existingLanguages || JSON.stringify([...existingLanguages].sort()) !== JSON.stringify([...languageCodes].sort()))) {
  throw new Error('A resumed bundle must use the same language selection as this run.');
}
const recordsByKey = new Map();
for (const record of existingRecords) {
  const key = record.language + ':' + record.chapter + '.' + record.verse;
  if (recordsByKey.has(key)) throw new Error('Duplicate existing draft ' + key + '.');
  recordsByKey.set(key, record);
}
const restoredCounts = Object.fromEntries(languageCodes.map((code) => [
  code, existingRecords.filter((record) => record.language === code).length
]));
process.stdout.write('Restored ' + existingRecords.length + ' existing records (' +
  languageCodes.map((code) => code + '=' + restoredCounts[code]).join(', ') + ').\\n');
const selectedLanguages = WORD_MEANING_LANGUAGES.filter(({ code }) => languageCodes.includes(code));
const tasks = [];
for (const language of selectedLanguages) {
  for (let start = 0; start < sourceVerses.length; start += batchSize) {
    const batch = sourceVerses.slice(start, start + batchSize);
    const missing = batch.filter((verse) => !recordsByKey.has(language.code + ':' + verse.chapter + '.' + verse.verse));
    if (missing.length) tasks.push({ languageCode: language.code, verses: missing });
  }
}
const generatedAt = new Date().toISOString();
let nextRequestAt = 0;
let gate = Promise.resolve();
async function waitForSlot() {
  let release;
  const previous = gate;
  gate = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    nextRequestAt = Date.now() + minIntervalMs;
  } finally { release(); }
}
let checkpointGate = Promise.resolve();
async function saveCheckpoint() {
  let release;
  const previous = checkpointGate;
  checkpointGate = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    const bundle = makeWordMeaningDraftBundle(sourceBundle, sourceHash, [...recordsByKey.values()], generatedAt, languageCodes);
    await mkdir(dirname(outputPath), { recursive: true });
    const temporary = outputPath + '.tmp';
    await writeFile(temporary, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
    await rename(temporary, outputPath);
  } finally {
    release();
  }
}
function responseSchema() {
  return {
    type: 'json_schema',
    json_schema: {
      name: 'gita_word_meaning_batch',
      strict: true,
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          verses: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false,
              properties: {
                chapter: { type: 'integer' }, verse: { type: 'integer' },
                words: {
                  type: 'array',
                  items: {
                    type: 'object', additionalProperties: false,
                    properties: {
                      word: { type: 'string' }, transliteration: { type: 'string' },
                      meaning: { type: 'string' }, grammaticalNotes: { type: 'string' },
                      contextualNotes: { type: 'string' }
                    },
                    required: ['word', 'transliteration', 'meaning', 'grammaticalNotes', 'contextualNotes']
                  }
                }
              },
              required: ['chapter', 'verse', 'words']
            }
          }
        },
        required: ['verses']
      }
    }
  };
}
async function requestBatch(task) {
  const messages = buildWordMeaningMessages(task.languageCode, task.verses);
  let requestMessages = [...messages];
  let lastValidationError = null;
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await waitForSlot();
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify(provider === 'nvidia'
          ? { model, messages: requestMessages, response_format: { type: 'json_object' }, max_tokens: maxOutputTokens, stream: false, chat_template_kwargs: { enable_thinking: false } }
          : { model, messages: requestMessages, response_format: responseSchema(), stream: false }),
        signal: AbortSignal.timeout(120000)
      });
    } catch (error) {
      if (attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(60000, 1500 * (2 ** (attempt - 1)))));
      continue;
    }
    const raw = await response.text();
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* retain bounded provider response below */ }
    if (response.status === 429) {
      const message = body?.error?.message ?? raw.slice(0, 1000);
      if (/per day limit exceeded|generate_content_free_tier_requests/i.test(message)) throw new Error('Provider daily quota exhausted; completed word-meaning drafts are checkpointed. Resume after the quota resets. ' + message.slice(0, 700));
      if (attempt === 6) throw new Error('Word-meaning generation rate limit persisted: ' + message.slice(0, 700));
      const retryAfter = Number(response.headers.get('retry-after'));
      await new Promise((resolve) => setTimeout(resolve, Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(120000, retryAfter * 1000) : Math.min(60000, 3000 * (2 ** (attempt - 1)))));
      continue;
    }
    if (!response.ok) throw new Error('Word-meaning model request failed (' + response.status + '): ' + (body?.error?.message ?? raw.slice(0, 1000)));
    const choice = body?.choices?.[0];
    const content = choice?.message?.content;
    let validationError = null;
    let parsed = null;
    if (choice?.finish_reason === 'length') {
      validationError = 'Your previous JSON was truncated. Return the complete JSON object for every requested verse and every canonical Sanskrit token.';
    } else if (typeof content !== 'string' || !content.trim()) {
      validationError = 'Your previous response was empty. Return the complete JSON object now.';
    } else {
      try { parsed = JSON.parse(content); }
      catch { validationError = 'Your previous response was not valid JSON. Return only one valid JSON object, without markdown fences or commentary.'; }
    }
    if (!validationError) {
      try {
        return validateWordMeaningBatch(task.languageCode, task.verses, applyCuratedGlossCorrections(task.languageCode, parsed));
      } catch (error) {
        lastValidationError = error;
        validationError = 'Your previous JSON failed validation: ' + error.message + '. Correct the response. Include every requested verse, and for each verse include exactly ' + task.verses.map((verse) => verse.chapter + '.' + verse.verse + ': ' + JSON.stringify(canonicalSanskritTokens(verse.devanagari))).join('; ') + '. Copy each Sanskrit token exactly and return only the complete JSON object.';
      }
    }
    if (attempt === 6) {
      const detail = lastValidationError ? lastValidationError.message : validationError;
      throw new Error('Provider failed to produce a valid token-aligned JSON batch after 6 attempts for ' + task.languageCode + ': ' + detail);
    }
    if (typeof content === 'string' && content.trim()) requestMessages.push({ role: 'assistant', content });
    requestMessages.push({ role: 'user', content: 'REPAIR REQUIRED (attempt ' + (attempt + 1) + ' of 6): ' + validationError });
    await new Promise((resolve) => setTimeout(resolve, Math.min(15000, 1500 * attempt)));
  }
  throw new Error('Word-meaning generation exhausted retries.');
}
async function requestTaskWithRecovery(task) {
  try {
    return { records: await requestBatch(task), failures: [] };
  } catch (error) {
    if (!String(error.message).startsWith('Provider failed to produce a valid token-aligned JSON batch after 6 attempts')) throw error;
    if (task.verses.length === 1) {
      const verse = task.verses[0];
      return { records: [], failures: [{ languageCode: task.languageCode, reference: verse.chapter + '.' + verse.verse, message: error.message }] };
    }
    const midpoint = Math.ceil(task.verses.length / 2);
    process.stderr.write('Retrying ' + task.languageCode + ' batch as smaller batches after validation failure at ' + task.verses[0].chapter + '.' + task.verses[0].verse + ': ' + error.message + '\n');
    const left = await requestTaskWithRecovery({ languageCode: task.languageCode, verses: task.verses.slice(0, midpoint) });
    const right = await requestTaskWithRecovery({ languageCode: task.languageCode, verses: task.verses.slice(midpoint) });
    return { records: [...left.records, ...right.records], failures: [...left.failures, ...right.failures] };
  }
}
process.stdout.write('Remaining generation batches: ' + tasks.length + '.\n');
let cursor = 0;
let completed = 0;
const failures = [];
let fatalError = null;
async function worker() {
  while (cursor < tasks.length && !fatalError) {
    const task = tasks[cursor++];
    try {
      const recovered = await requestTaskWithRecovery(task);
      for (const record of recovered.records) {
        const sourceVerse = sourceByReference.get(record.chapter + '.' + record.verse);
        const draft = makeWordMeaningDraftRecord(task.languageCode, record, sourceVerse, model, new Date().toISOString());
        recordsByKey.set(task.languageCode + ':' + record.chapter + '.' + record.verse, draft);
      }
      failures.push(...recovered.failures);
      await saveCheckpoint();
      completed += 1;
      process.stdout.write('Completed ' + completed + '/' + tasks.length + ' batches; ' + recordsByKey.size + ' verse-language records saved; ' + failures.length + ' verse failures isolated.\n');
    } catch (error) {
      fatalError = error;
      process.stderr.write('Stopping generation after a provider or transport failure; completed drafts are checkpointed: ' + error.message + '\n');
    }
  }
}
await Promise.all(Array.from({ length: Math.min(2, tasks.length) }, () => worker()));
await saveCheckpoint();
if (fatalError) throw fatalError;
if (failures.length) {
  const summary = failures.map((item) => item.languageCode + ' ' + item.reference + ': ' + item.message).join(' | ');
  process.stderr.write('Generation completed with ' + failures.length + ' isolated verse failures. Successful drafts are checkpointed and can be resumed; failed references: ' + summary + '\n');
  throw new Error('Word-meaning generation incomplete: ' + failures.length + ' verse-language records need retry.');
}
process.stdout.write('Word-meaning draft generation complete: ' + recordsByKey.size + ' verse-language records across ' + selectedLanguages.length + ' languages. All remain draft/pending.\n');
