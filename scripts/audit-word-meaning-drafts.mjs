#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalSanskritTokens, WORD_MEANING_LANGUAGES } from './lib/word-meaning-draft-generator.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; }
const inputPath = resolve(root, option('--input', 'data/word-meanings/drafts.bundle.json'));
const sourcePath = resolve(root, option('--source', 'data/scripture/wikisource-700.bundle.json'));
const outDir = resolve(root, option('--out-dir', 'artifacts/word-meaning-review'));
const bundle = JSON.parse(await readFile(inputPath, 'utf8'));
const source = JSON.parse(await readFile(sourcePath, 'utf8'));
const errors = [];
const sourceVerses = Array.isArray(source.verses) ? source.verses : [];
const expected = new Map(sourceVerses.map((verse) => [verse.chapter + '.' + verse.verse, verse]));
const expectedHash = createHash('sha256').update(JSON.stringify({
  sourceUrl: source?.source?.url ?? '',
  sourceLicense: source?.source?.license ?? '',
  sourceRevision: source?.edition?.sourceRevision ?? source?.source?.citation ?? '',
  verses: sourceVerses
})).digest('hex');
if (sourceVerses.length !== 700 || expected.size !== 700) errors.push('Pinned Sanskrit source must contain 700 unique references.');
if (bundle.schemaVersion !== 1 || bundle.contentType !== 'word_meanings') errors.push('Unsupported word-meaning bundle schema.');
if (bundle.sourceBundleSha256 !== expectedHash) errors.push('Word-meaning bundle does not match the pinned Sanskrit source hash.');
if (bundle.source?.rightsReviewStatus !== 'pending') errors.push('Source rights status must remain pending until independently reviewed.');
const records = Array.isArray(bundle.records) ? bundle.records : [];
const languageCodes = (bundle.languages ?? []).map((item) => item.code);
if (languageCodes.length !== new Set(languageCodes).size || languageCodes.some((code) => !WORD_MEANING_LANGUAGES.some((item) => item.code === code))) errors.push('Bundle contains duplicate or unsupported language codes.');
const csv = ['language,chapter,verse,token_count,workflow_status,review_status,is_ai_assisted,source_reference'];
for (const language of WORD_MEANING_LANGUAGES.filter((item) => languageCodes.includes(item.code))) {
  const selected = records.filter((record) => record.language === language.code);
  const seen = new Set();
  for (const record of selected) {
    const key = record.chapter + '.' + record.verse;
    const sourceVerse = expected.get(key);
    if (!sourceVerse) { errors.push(language.code + ': unexpected reference ' + key); continue; }
    if (seen.has(key)) errors.push(language.code + ': duplicate reference ' + key);
    seen.add(key);
    const tokens = canonicalSanskritTokens(sourceVerse.devanagari);
    if (record.sourceSanskrit !== sourceVerse.devanagari || record.sourceIast !== sourceVerse.roman) errors.push(language.code + ' ' + key + ': source Sanskrit/IAST mismatch.');
    if (record.workflowStatus !== 'draft' || record.reviewStatus !== 'pending' || record.isAiAssisted !== true || record.reviewer !== null || record.reviewedAt !== null) errors.push(language.code + ' ' + key + ': draft review safeguards are not intact.');
    if (!Array.isArray(record.items) || record.items.length !== tokens.length) errors.push(language.code + ' ' + key + ': token count mismatch.');
    else record.items.forEach((item, index) => {
      if (item.wordOrder !== index + 1 || item.sanskritWord !== tokens[index] || !item.transliteration?.trim() || !item.localizedMeaning?.trim()) errors.push(language.code + ' ' + key + ': invalid token mapping at position ' + (index + 1));
    });
    csv.push([language.code, record.chapter, record.verse, record.items?.length ?? 0, record.workflowStatus, record.reviewStatus, record.isAiAssisted, record.sourceReference].map((value) => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(','));
  }
  if (seen.size !== expected.size) errors.push(language.code + ': expected ' + expected.size + ' verse records; found ' + seen.size + '.');
}
await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, 'word-meaning-review-register.csv'), csv.join('\n') + '\n', 'utf8');
await writeFile(resolve(outDir, 'word-meaning-audit.json'), JSON.stringify({ valid: errors.length === 0, languages: languageCodes, verseRecords: records.length, errors }, null, 2) + '\n', 'utf8');
if (errors.length) {
  process.stderr.write(errors.join('\n') + '\n');
  process.exitCode = 1;
} else {
  process.stdout.write('Audit passed: ' + records.length + ' verse-language records; every Sanskrit token has one ordered gloss.\n');
}
