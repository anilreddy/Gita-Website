#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditBundle, renderReviewCsv } from './lib/sanskrit-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}
const input = resolve(root, option('--input', 'data/scripture/wikisource-700.bundle.json'));
const outputDir = resolve(root, option('--out-dir', 'artifacts/sanskrit-review'));
if (args.includes('--help')) {
  process.stdout.write('Usage: node scripts/audit-sanskrit-corpus.mjs [--input bundle.json] [--out-dir directory]\n');
  process.exit(0);
}

const bundle = JSON.parse(await readFile(input, 'utf8'));
const report = auditBundle(bundle);
await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, 'sanskrit-audit.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
await writeFile(resolve(outputDir, 'sanskrit-verse-review.csv'), renderReviewCsv(report.reviewRows), 'utf8');

process.stdout.write(JSON.stringify({
  summary: report.summary,
  errors: report.errors,
  outputs: [
    resolve(outputDir, 'sanskrit-audit.json'),
    resolve(outputDir, 'sanskrit-verse-review.csv')
  ]
}, null, 2) + '\n');

if (report.errors.length > 0 || report.summary.receivedRecords !== 700 || report.summary.uniqueReferences !== 700) {
  process.exitCode = 1;
}
