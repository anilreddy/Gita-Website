#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareWitnessBundles, renderComparisonCsv } from './lib/witness-compare.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}
if (args.includes('--help') || !option('--primary') || !option('--witness')) {
  process.stdout.write(
    'Usage: node scripts/compare-sanskrit-witnesses.mjs --primary primary.json --witness witness.json [--out-dir artifacts/witness-comparison]\n' +
    'The witness JSON must contain witness provenance metadata and exactly 700 chapter/verse/Devanagari records.\n'
  );
  process.exit(args.includes('--help') ? 0 : 2);
}

const primaryPath = resolve(root, option('--primary'));
const witnessPath = resolve(root, option('--witness'));
const outputDir = resolve(root, option('--out-dir') ?? 'artifacts/witness-comparison');
const primary = JSON.parse(await readFile(primaryPath, 'utf8'));
const witness = JSON.parse(await readFile(witnessPath, 'utf8'));
const report = compareWitnessBundles(primary, witness);

await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, 'witness-comparison.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
await writeFile(resolve(outputDir, 'witness-comparison.csv'), renderComparisonCsv(report.comparisons), 'utf8');

process.stdout.write(JSON.stringify({
  status: report.status,
  summary: report.summary,
  errors: report.errors,
  outputs: [
    resolve(outputDir, 'witness-comparison.json'),
    resolve(outputDir, 'witness-comparison.csv')
  ]
}, null, 2) + '\n');

if (report.status !== 'comparison_generated_pending_human_review') process.exitCode = 1;
