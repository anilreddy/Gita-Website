#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXPLANATION_LANGUAGES, buildExplanationMessages, makeExplanationDraftBundle,
  getTransientRetryDelayMs, normalizeExplanationPayload, splitOmittedExplanationVerses, validateExplanationBatch
} from './lib/verse-explanation-generator.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}
if (args.includes('--help')) {
  process.stdout.write('Usage: OPENAI_API_KEY=... OPENAI_MODEL=... node scripts/generate-simple-explanation-drafts.mjs [--input data/scripture/wikisource-700.bundle.json] [--output data/explanations/drafts.bundle.json] [--languages en,hi,te] [--batch-size 5] [--min-interval-ms 12000]\n');
  process.exit(0);
}
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL;
if (!apiKey || !model) throw new Error('OPENAI_API_KEY and OPENAI_MODEL are required; configure them as protected GitHub Actions secret/variable values.');
const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
const provider = process.env.AI_PROVIDER ?? (baseUrl.includes('integrate.api.nvidia.com') ? 'nvidia' : 'gemini');
if (!['gemini', 'nvidia'].includes(provider)) throw new Error('AI_PROVIDER must be gemini or nvidia.');
if (provider === 'nvidia' && /decision-8b/i.test(model)) throw new Error('The selected NVIDIA model is not a text-generation model.');
const endpoint = baseUrl + '/chat/completions';
const inputPath = resolve(root, option('--input', 'data/scripture/wikisource-700.bundle.json'));
const outputPath = resolve(root, option('--output', 'data/explanations/drafts.bundle.json'));
const batchSize = Number(option('--batch-size', '5'));
const minIntervalMs = Number(option('--min-interval-ms', '12000'));
const languageCodes = option('--languages', 'en,hi,te').split(',').map((v) => v.trim()).filter(Boolean);
const supported = new Set(EXPLANATION_LANGUAGES.map(({ code }) => code));
if (!languageCodes.length || new Set(languageCodes).size !== languageCodes.length || languageCodes.some((code) => !supported.has(code))) {
  throw new Error('Use unique supported --languages codes: ' + [...supported].join(',') + '.');
}
if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 10) throw new Error('--batch-size must be an integer from 1 to 10.');
if (!Number.isInteger(minIntervalMs) || minIntervalMs < 0 || minIntervalMs > 120000) throw new Error('--min-interval-ms must be 0-120000.');

const sourceBundle = JSON.parse(await readFile(inputPath, 'utf8'));
const verses = Array.isArray(sourceBundle?.verses) ? sourceBundle.verses : [];
if (verses.length !== 700) throw new Error('Sanskrit source must contain exactly 700 verse records; found ' + verses.length + '.');
const sourceHash = createHash('sha256').update(JSON.stringify({
  sourceUrl: sourceBundle?.source?.url ?? '',
  sourceLicense: sourceBundle?.source?.license ?? '',
  sourceRevision: sourceBundle?.edition?.sourceRevision ?? sourceBundle?.source?.citation ?? '',
  verses
})).digest('hex');
const sourceByKey = new Map();
for (const verse of verses) {
  const key = verse.chapter + '.' + verse.verse;
  if (!Number.isInteger(verse.chapter) || !Number.isInteger(verse.verse) || !verse.devanagari || !verse.roman) throw new Error('Invalid Sanskrit source verse ' + key + '.');
  if (sourceByKey.has(key)) throw new Error('Duplicate Sanskrit source verse ' + key + '.');
  sourceByKey.set(key, verse);
}
if (sourceByKey.size !== 700) throw new Error('Expected 700 unique Sanskrit references.');

let existingRecords = [];
let existingLanguages = null;
try {
  const previous = JSON.parse(await readFile(outputPath, 'utf8'));
  if (previous.sourceBundleSha256 !== sourceHash) throw new Error('Existing explanation checkpoint uses a different Sanskrit source revision.');
  existingRecords = Array.isArray(previous.records) ? previous.records : [];
  existingLanguages = Array.isArray(previous.languages) ? previous.languages.map((x) => x.code) : null;
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (existingRecords.length && (!existingLanguages || JSON.stringify([...existingLanguages].sort()) !== JSON.stringify([...languageCodes].sort()))) {
  throw new Error('Resume with the same --languages selection used by the previous checkpoint.');
}
const recordsByKey = new Map();
for (const record of existingRecords) {
  const key = record.language + ':' + record.chapter + '.' + record.verse;
  if (recordsByKey.has(key)) throw new Error('Duplicate checkpoint record ' + key + '.');
  if (record.workflowStatus !== 'draft' || record.reviewStatus !== 'pending' || record.isAiAssisted !== true) throw new Error('Checkpoint contains non-draft content: ' + key);
  recordsByKey.set(key, record);
}
const tasks = [];
for (const languageCode of languageCodes) {
  for (let start = 0; start < verses.length; start += batchSize) {
    const batch = verses.slice(start, start + batchSize);
    const missing = batch.filter((v) => !recordsByKey.has(languageCode + ':' + v.chapter + '.' + v.verse));
    if (missing.length) tasks.push({ languageCode, verses: missing });
  }
}
process.stdout.write('Restored ' + recordsByKey.size + ' records; remaining batches: ' + tasks.length + '.\n');

let nextRequestAt = 0;
let requestGate = Promise.resolve();
async function waitForSlot() {
  let release;
  const previous = requestGate;
  requestGate = new Promise((resolve) => { release = resolve; });
  await previous;
  try {
    const delay = Math.max(0, nextRequestAt - Date.now());
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    nextRequestAt = Date.now() + minIntervalMs;
  } finally { release(); }
}
let persistChain = Promise.resolve();
function persist() {
  persistChain = persistChain.then(async () => {
    const bundle = makeExplanationDraftBundle(sourceBundle, sourceHash, [...recordsByKey.values()], new Date().toISOString(), languageCodes);
    await mkdir(dirname(outputPath), { recursive: true });
    const temp = outputPath + '.tmp';
    await writeFile(temp, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
    await rename(temp, outputPath);
  });
  return persistChain;
}

async function generate(task) {
  let messages = buildExplanationMessages(task.languageCode, task.verses);
  for (let attempt = 1; attempt <= 6; attempt++) {
    await waitForSlot();
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
        body: JSON.stringify(provider === 'nvidia'
          ? { model, messages, response_format: { type: 'json_object' }, max_tokens: 12000, stream: false, chat_template_kwargs: { enable_thinking: false } }
          : { model, messages, response_format: { type: 'json_object' }, stream: false }),
        signal: AbortSignal.timeout(120000)
      });
    } catch (error) {
      if (attempt === 6) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(60000, 1500 * 2 ** (attempt - 1))));
      continue;
    }
    const raw = await response.text();
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* provider response is reported below */ }
    if (response.status === 429) {
      const message = body?.error?.message ?? raw.slice(0, 900);
      if (/per day limit exceeded|generate_content_free_tier_requests/i.test(message)) {
        throw new Error('Provider daily quota exhausted. Completed explanation records are checkpointed; resume after quota reset. ' + message);
      }
      if (attempt === 6) throw new Error('Provider rate limit persisted: ' + message);
      const retryAfter = Number(response.headers.get('retry-after'));
      await new Promise((resolve) => setTimeout(resolve, retryAfter > 0 ? Math.min(120000, retryAfter * 1000) : Math.min(60000, 3000 * 2 ** (attempt - 1))));
      continue;
    }
    if (!response.ok) {
      const message = body?.error?.message ?? body?.detail ?? raw.slice(0, 1000);
      const retryDelay = getTransientRetryDelayMs(response.status, response.headers.get('retry-after'), attempt);
      if (retryDelay !== null && attempt < 6) {
        process.stderr.write('Transient provider HTTP ' + response.status + ' for ' + task.languageCode + ' (attempt ' + attempt + '/6); retrying in ' + Math.ceil(retryDelay / 1000) + 's.\\n');
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        continue;
      }
      throw new Error('Explanation request failed (' + response.status + ')' + (retryDelay !== null ? ' after 6 attempts' : '') + ': ' + message);
    }
    const choice = body?.choices?.[0];
    const content = choice?.message?.content;
    let payload;
    try {
      payload = normalizeExplanationPayload(JSON.parse(content ?? ''));
      if (!payload) throw new Error('JSON response did not contain a recognizable verses array or verse records.');
    }
    catch {
      if (attempt === 6) throw new Error('Provider returned invalid JSON for ' + task.languageCode + ' after 6 attempts.');
      messages = [...messages, { role: 'assistant', content: String(content ?? '') }, { role: 'user', content: 'Repair the previous response. Return only one valid JSON object with a top-level verses array. Each array item must contain chapter, verse, simpleExplanation, keyTeaching, practicalApplication, and context. Do not wrap the object in data/result/output fields, markdown fences, or commentary. Include every requested reference exactly once.' }];
      continue;
    }
    try {
      return validateExplanationBatch(task.languageCode, task.verses, payload);
    } catch (error) {
      const omission = splitOmittedExplanationVerses(task.verses, error.message);
      if (omission && task.verses.length > 1) {
        const recovered = omission.acceptedVerses.length
          ? validateExplanationBatch(task.languageCode, omission.acceptedVerses, payload)
          : [];
        process.stderr.write('Provider omitted ' + omission.missingVerses.length + ' reference(s) for ' + task.languageCode + '; recovering only: ' + omission.missingVerses.map((v) => v.chapter + '.' + v.verse).join(', ') + '.\n');
        for (const missingVerse of omission.missingVerses) {
          const singleVerseRecords = await generate({ languageCode: task.languageCode, verses: [missingVerse] });
          recovered.push(...singleVerseRecords);
        }
        return recovered.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
      }
      if (attempt === 6) throw new Error('Explanation validation failed for ' + task.languageCode + ': ' + error.message);
      messages = [...messages, { role: 'assistant', content }, { role: 'user', content: 'Your previous response failed validation: ' + error.message + '. Return the complete corrected JSON object for exactly these requested references: ' + task.verses.map((v) => v.chapter + '.' + v.verse).join(', ') + '. Do not omit or add verses.' }];
    }
  }
  throw new Error('Explanation generation retries exhausted.');
}

let cursor = 0;
let completed = 0;
let fatalError = null;
async function worker() {
  while (!fatalError) {
    const index = cursor++;
    if (index >= tasks.length) return;
    const task = tasks[index];
    try {
      const records = await generate(task);
      for (const record of records) {
        const source = sourceByKey.get(record.chapter + '.' + record.verse);
        recordsByKey.set(task.languageCode + ':' + record.chapter + '.' + record.verse, {
          ...record,
          contentOrigin: 'original_ai_assisted_simple_explanation',
          workflowStatus: 'draft',
          reviewStatus: 'pending',
          isAiAssisted: true,
          reviewer: null,
          reviewedAt: null,
          sourceSanskrit: source.devanagari,
          sourceIast: source.roman,
          sourceReference: record.chapter + '.' + record.verse,
          generationModel: model,
          promptVersion: 'gita-simple-explanation-v1',
          generatedAt: new Date().toISOString()
        });
      }
      await persist();
      completed++;
      process.stdout.write('Completed ' + completed + '/' + tasks.length + ' batches; ' + recordsByKey.size + ' records checkpointed.\n');
    } catch (error) {
      fatalError = error;
      process.stderr.write('Stopping; completed drafts are checkpointed: ' + error.message + '\n');
    }
  }
}
await Promise.all(Array.from({ length: Math.min(2, tasks.length) }, () => worker()));
await persist();
if (fatalError) throw fatalError;
const expected = verses.length * languageCodes.length;
if (recordsByKey.size !== expected) throw new Error('Incomplete explanation bundle: expected ' + expected + ', found ' + recordsByKey.size + '.');
process.stdout.write('Generated ' + recordsByKey.size + ' simple explanation drafts. All remain draft/pending and unpublished.\n');
