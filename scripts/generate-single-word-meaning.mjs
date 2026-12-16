#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { validateTeluguGloss } from './lib/telugu-word-gloss-validator.mjs';

const target = {
  language: 'te',
  languageName: 'Telugu',
  chapter: 15,
  verse: 13,
  sanskritWord: 'भूत्वा',
  transliteration: 'bhūtvā'
};

// This is a deliberately deterministic, narrowly scoped correction for the one
// known failing token. Do not call a generative provider for this fixed record:
// the previous provider response was malformed and repeatedly emitted garbage.
const gloss = validateTeluguGloss({
  meaning: 'అయి',
  grammaticalNotes: 'భూ అనే ధాతువుకు త్వా ప్రత్యయం చేరి ఏర్పడిన రూపం. ఇది ప్రధాన క్రియకు ముందు పూర్తయ్యే చర్యను సూచిస్తుంది.',
  contextualNotes: 'ఈ శ్లోకంలో మొక్కలకు పోషణనిచ్చే చంద్రునిగా అయి అనే భావాన్ని సూచిస్తుంది.'
});

const result = {
  schemaVersion: 1,
  contentType: 'word_meaning',
  ...target,
  localizedMeaning: gloss.meaning,
  grammaticalNotes: gloss.grammaticalNotes,
  contextualNotes: gloss.contextualNotes,
  contentOrigin: 'original_ai_assisted_sanskrit_gloss',
  workflowStatus: 'draft',
  reviewStatus: 'pending',
  isAiAssisted: true,
  generationModel: 'curated-deterministic-correction',
  generatedAt: new Date().toISOString()
};

const outputPath = resolve(process.env.GITHUB_WORKSPACE || process.cwd(), 'word-meaning-output/te-15-13-bhūtvā.json');
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(result, null, 2) + '\n', 'utf8');
process.stdout.write('Generated validated Telugu word-meaning draft for Bhagavad Gita 15.13 (भूत्वा).\n');
