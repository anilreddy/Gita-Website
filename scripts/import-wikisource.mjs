#!/usr/bin/env node
/**
 * Build an unpublished Sanskrit-only bundle from pinned Wikisource revisions.
 * This script never stages or publishes content.
 * Usage: node scripts/import-wikisource.mjs [--output /path/to/bundle.json]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanVerseText } from './lib/wikisource-extract.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(resolve(root, 'data/scripture/wikisource-revisions.json'), 'utf8'));
const outputArg = process.argv.indexOf('--output');
const outputPath = outputArg >= 0 ? resolve(process.argv[outputArg + 1] ?? '') : resolve(root, 'data/scripture/wikisource-700.bundle.json');

const digits = '०१२३४५६७८९';
const toAscii = (value) => [...value].map((c) => digits.includes(c) ? String(digits.indexOf(c)) : c).join('');
const vowels = new Map([['अ','a'],['आ','ā'],['इ','i'],['ई','ī'],['उ','u'],['ऊ','ū'],['ऋ','ṛ'],['ॠ','ṝ'],['ऌ','ḷ'],['ॡ','ḹ'],['ए','e'],['ऐ','ai'],['ओ','o'],['औ','au']]);
const consonants = new Map([['क','k'],['ख','kh'],['ग','g'],['घ','gh'],['ङ','ṅ'],['च','c'],['छ','ch'],['ज','j'],['झ','jh'],['ञ','ñ'],['ट','ṭ'],['ठ','ṭh'],['ड','ḍ'],['ढ','ḍh'],['ण','ṇ'],['त','t'],['थ','th'],['द','d'],['ध','dh'],['न','n'],['प','p'],['फ','ph'],['ब','b'],['भ','bh'],['म','m'],['य','y'],['र','r'],['ल','l'],['व','v'],['श','ś'],['ष','ṣ'],['स','s'],['ह','h'],['ळ','ḷ']]);
const matras = new Map([['ा','ā'],['ि','i'],['ी','ī'],['ु','u'],['ू','ū'],['ृ','ṛ'],['ॄ','ṝ'],['ॢ','ḷ'],['ॣ','ḹ'],['े','e'],['ै','ai'],['ो','o'],['ौ','au']]);
const signs = new Map([['ं','ṃ'],['ः','ḥ'],['ँ','m̐'],['ऽ','’'],['ॐ','oṃ'],['़','']]);

function toIAST(input) {
  let output = '';
  let pending = false;
  for (const c of input.normalize('NFC')) {
    if (consonants.has(c)) {
      if (pending) output += 'a';
      output += consonants.get(c);
      pending = true;
    } else if (c === '्') {
      pending = false;
    } else if (matras.has(c)) {
      output += matras.get(c);
      pending = false;
    } else if (vowels.has(c)) {
      if (pending) output += 'a';
      output += vowels.get(c);
      pending = false;
    } else if (signs.has(c)) {
      if (pending) output += 'a';
      output += signs.get(c);
      pending = false;
    } else {
      if (pending) output += 'a';
      pending = false;
      if (c === '।') output += '|';
      else if (c === '॥') output += '||';
      else if (c === '‌' || c === '‍') continue;
      else output += c;
    }
  }
  if (pending) output += 'a';
  return output.normalize('NFC').replace(/[ \t]+/g, ' ').trim();
}

function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\u00a0/g, ' ').normalize('NFC');
}

function parseVerse(paragraph, chapter) {
  const text = decodeHtml(paragraph).replace(/\[[0-9]+\]/g, '').replace(/\s+/g, ' ').trim();
  const marker = text.match(/(?:॥|।)\s*([०-९0-9]+)\s*[-–.]\s*([०-९0-9]+)\s*(?:॥|।)\s*$/u);
  if (!marker) return null;
  const markerChapter = Number(toAscii(marker[1]));
  const verse = Number(toAscii(marker[2]));
  if (markerChapter !== chapter || !Number.isInteger(verse)) return null;
  const devanagari = cleanVerseText(text.slice(0, marker.index).trim().replace(/[|।॥]+$/u, '').trim());
  if (!devanagari || !/\p{Script=Devanagari}/u.test(devanagari)) return null;
  return { chapter, verse, devanagari, roman: toIAST(devanagari) };
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function fetchRevision(revision) {
  const url = new URL('https://sa.wikisource.org/w/api.php');
  url.search = new URLSearchParams({action:'parse',oldid:String(revision),prop:'text',format:'json',formatversion:'2'}).toString();
  const headers = {
    'User-Agent':'GitaWebsiteCorpusImporter/1.1 (attribution and editorial review; https://github.com/anilreddy/Gita-Website)',
    'Accept':'application/json'
  };
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let response;
    try {
      response = await fetch(url, {headers});
    } catch (error) {
      if (attempt === maxAttempts) throw new Error('Wikisource revision ' + revision + ': network request failed after ' + maxAttempts + ' attempts: ' + error.message);
      await sleep(Math.min(30000, 2000 * (2 ** (attempt - 1))));
      continue;
    }
    if (response.status === 429 || response.status >= 500) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(60000, retryAfter * 1000)
        : Math.min(60000, 5000 * (2 ** (attempt - 1)));
      if (attempt === maxAttempts) throw new Error('Wikisource revision ' + revision + ': HTTP ' + response.status + ' after ' + maxAttempts + ' attempts');
      process.stdout.write('Wikisource throttled revision ' + revision + ' (HTTP ' + response.status + '); retrying in ' + delay + 'ms…\\n');
      await sleep(delay);
      continue;
    }
    if (!response.ok) throw new Error('Wikisource revision ' + revision + ': HTTP ' + response.status);
    const payload = await response.json();
    if (payload.error) throw new Error('Wikisource revision ' + revision + ': ' + (payload.error.info ?? payload.error.code));
    if (typeof payload.parse?.text !== 'string') throw new Error('Wikisource revision ' + revision + ': parsed HTML missing');
    return payload.parse.text;
  }
  throw new Error('Wikisource revision ' + revision + ': exhausted retry attempts');
}

const verses = [];
const revisionEvidence = [];
for (const chapter of manifest.chapters) {
  process.stdout.write('Fetching chapter ' + chapter.chapter + '/18 revision ' + chapter.revision + '…\n');
  const html = await fetchRevision(chapter.revision);
  // Be polite to the volunteer-run Wikisource API and avoid burst requests.
  if (chapter.chapter < manifest.chapters.length) await sleep(5000);
  const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => m[1]);
  const found = paragraphs.map((p) => parseVerse(p, chapter.chapter)).filter(Boolean);
  const expected = manifest.canonicalVerseCounts[chapter.chapter - 1];
  const indexed = new Map();
  for (const verse of found) {
    if (indexed.has(verse.verse)) throw new Error('Chapter ' + chapter.chapter + ': duplicate verse ' + verse.verse);
    indexed.set(verse.verse, verse);
  }
  const missing = [];
  for (let n = 1; n <= expected; n++) if (!indexed.has(n)) missing.push(n);
  const unexpected = [...indexed.keys()].filter((n) => n < 1 || n > expected);
  if (missing.length || unexpected.length || indexed.size !== expected) {
    throw new Error('Chapter ' + chapter.chapter + ' extraction mismatch; expected ' + expected + ', got ' + indexed.size + '; missing=[' + missing.join(',') + '], unexpected=[' + unexpected.join(',') + ']. No bundle written.');
  }
  verses.push(...[...indexed.values()].sort((a,b) => a.verse - b.verse));
  revisionEvidence.push(chapter.chapter + ':' + chapter.revision);
}
if (verses.length !== 700) throw new Error('Expected 700 records, extracted ' + verses.length);

const generatedAt = new Date().toISOString();
const evidence = 'index:' + manifest.source.rootRevision + ';chapters:' + revisionEvidence.join(';');
const bundle = {
  schemaVersion: 1,
  source: {
    slug:'sanskrit-wikisource', title:manifest.source.title, url:manifest.source.url,
    publisher:'Sanskrit Wikisource contributors', authors:['Sanskrit Wikisource contributors'],
    citation:'Sanskrit Wikisource, Bhagavad Gita; ' + evidence + '; retrieved ' + generatedAt + '.',
    license:'Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), subject to final page-level rights review',
    licenseUrl:manifest.source.licenseUrl, attribution:manifest.source.attribution,
    rightsEvidence:'Project approval to prepare unpublished draft content; page-level source rights and attribution review remain pending.'
  },
  edition: {
    slug:'sanskrit-wikisource-digital-transcription', title:'Bhagavad Gita — Sanskrit Wikisource digital transcription',
    editionStatement:'Pinned digital transcription; not represented as a critical printed edition.',
    publisher:'Sanskrit Wikisource contributors', reference:evidence, referenceUrl:manifest.source.url,
    sourceRevision:evidence, textualBasis:'Sanskrit Wikisource digital transcription; independent textual collation remains pending.',
    numberingConvention:'Existing website canonical map: 18 chapters, 700 verses; Chapter 13 uses 34 numbered verses. Any unnumbered opening passage or variant must be documented separately and not silently discarded.',
    transliterationScheme:'IAST'
  },
  verification: {
    method:'Automated extraction from pinned revisions with chapter-count and sequential-reference checks only. No human textual verification or independent collation is claimed.',
    claimedVerifier:'Automated extraction — human review pending', claimedVerifiedAt:generatedAt,
    evidenceReference:'data/scripture/wikisource-revisions.json; ' + evidence
  },
  verses
};
await writeFile(outputPath, JSON.stringify(bundle,null,2) + '\n', 'utf8');
process.stdout.write('Wrote ' + verses.length + ' unpublished Sanskrit records to ' + outputPath + '\n');
process.stdout.write('Next: run the Go validator, compare every verse with an independent witness, and obtain rights/editorial approvals. This script does not stage or publish.\n');
