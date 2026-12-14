#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditTranslationBundle, renderTranslationReviewCsv } from './lib/translation-draft-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

if (args.includes('--help')) {
  process.stdout.write(
    'Usage: node scripts/audit-translation-drafts.mjs [--input bundle.json] [--out-dir directory]\n' +
    'Validates six-language draft coverage only. It never stages, reviews, approves, or publishes content.\n'
  );
  process.exit(0);
}

const input = resolve(root, option('--input', 'data/translations/drafts.bundle.json'));
const outputDir = resolve(root, option('--out-dir', 'artifacts/translation-draft-review'));
const bundle = JSON.parse(await readFile(input, 'utf8'));
const report = auditTranslationBundle(bundle);

await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, 'translation-draft-audit.json'),
  JSON.stringify(report, null, 2) + '\n', 'utf8');
await writeFile(resolve(outputDir, 'translation-review-register.csv'),
  renderTranslationReviewCsv(report.reviewRows), 'utf8');

process.stdout.write(JSON.stringify({
  summary: report.summary,
  errors: report.errors,
  outputs: [
    resolve(outputDir, 'translation-draft-audit.json'),
    resolve(outputDir, 'translation-review-register.csv')
  ],
  publicationNotice: 'A successful structural audit is not human review, rights approval, or publication approval.'
}, null, 2) + '\n');

if (report.errors.length > 0 || !report.summary.structurallyComplete) {
  process.exitCode = 1;
}
