#!/usr/bin/env node
/**
 * Verify that every pinned Wikisource revision belongs to the exact page
 * recorded in the source manifest. This is metadata verification only.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIntegrityReport } from './lib/wikisource-integrity.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, 'data/scripture/wikisource-revisions.json');
const outputPath = resolve(root, 'artifacts/source-integrity/wikisource-source-integrity.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

function retryDelay(response, attempt) {
  const retryAfter = Number(response.headers.get('retry-after'));
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(60000, retryAfter * 1000);
  return Math.min(60000, 3000 * (2 ** (attempt - 1)));
}
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const revisionIds = [manifest.source.rootRevision, ...manifest.chapters.map((chapter) => chapter.revision)];
if (revisionIds.some((id) => !Number.isInteger(id) || id < 1)) {
  throw new Error('Source manifest contains an invalid root or chapter revision ID');
}
const url = new URL('https://sa.wikisource.org/w/api.php');
url.search = new URLSearchParams({
  action: 'query',
  prop: 'revisions',
  revids: revisionIds.join('|'),
  rvprop: 'ids|timestamp|sha1|contentmodel',
  rvslots: 'main',
  format: 'json',
  formatversion: '2'
}).toString();

const headers = {
  'User-Agent': 'GitaWebsiteSourceIntegrity/1.0 (source provenance verification; https://github.com/anilreddy/Gita-Website)',
  'Accept': 'application/json'
};
let payload;
for (let attempt = 1; attempt <= 6; attempt += 1) {
  let response;
  try {
    response = await fetch(url, { headers });
  } catch (error) {
    if (attempt === 6) throw new Error('Wikisource metadata request failed after 6 attempts: ' + error.message);
    await sleep(Math.min(30000, 2000 * (2 ** (attempt - 1))));
    continue;
  }
  if (response.status === 429 || response.status >= 500) {
    if (attempt === 6) throw new Error('Wikisource metadata request failed with HTTP ' + response.status);
    const delay = retryDelay(response, attempt);
    process.stdout.write('Wikisource metadata request throttled (HTTP ' + response.status + '); retrying in ' + delay + 'ms.\n');
    await sleep(delay);
    continue;
  }
  if (!response.ok) throw new Error('Wikisource metadata request failed with HTTP ' + response.status);
  payload = await response.json();
  if (payload.error) throw new Error('Wikisource API error: ' + (payload.error.info ?? payload.error.code));
  break;
}
const pages = payload?.query?.pages;
if (!Array.isArray(pages)) throw new Error('Wikisource API response did not contain a pages array');

const report = buildIntegrityReport(manifest, pages);
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
process.stdout.write(JSON.stringify({
  status: report.status,
  summary: report.summary,
  errors: report.errors,
  output: outputPath
}, null, 2) + '\n');
if (report.status !== 'source_revision_mappings_verified') process.exitCode = 1;
