#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b';
const baseUrl = (process.env.OPENAI_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\\/+$/, '');
if (!apiKey) throw new Error('OPENAI_API_KEY is required. Add it as a GitHub Actions repository secret.');

const target = {
  language: 'te',
  languageName: 'Telugu',
  chapter: 15,
  verse: 13,
  sanskritWord: 'भूत्वा',
  transliteration: 'bhūtvā'
};
const outputPath = resolve(process.env.GITHUB_WORKSPACE || process.cwd(), 'word-meaning-output/te-15-13-bhūtvā.json');

const messages = [
  {
    role: 'system',
    content: [
      'You are preparing one original Sanskrit lexical gloss for a Bhagavad Gita study resource.',
      'Return only a JSON object with keys meaning, grammaticalNotes, contextualNotes.',
      'The meaning and notes must be written naturally in Telugu script.',
      'The exact Sanskrit token is भूत्वा (bhūtvā), a gerund/absolutive meaning having become or having been.',
      'Context: Bhagavad Gita 15.13, in the description of the Lord entering the earth and sustaining beings, and becoming Soma to nourish plants.',
      'Give a concise word-level Telugu gloss, not a full verse translation.',
      'Do not quote or imitate a published translation or commentary.'
    ].join(' ')
  },
  {
    role: 'user',
    content: JSON.stringify({
      task: 'Create a concise Telugu word-level gloss for this exact Sanskrit token.',
      reference: '15.13',
      token: target.sanskritWord,
      transliteration: target.transliteration,
      output: { meaning: 'Telugu-script string', grammaticalNotes: 'Telugu-script string', contextualNotes: 'Telugu-script string' }
    })
  }
];

const response = await fetch(baseUrl + '/chat/completions', {
  method: 'POST',
  headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
  body: JSON.stringify({
    model,
    messages,
    response_format: { type: 'json_object' },
    max_tokens: 700,
    stream: false,
    chat_template_kwargs: { enable_thinking: false }
  }),
  signal: AbortSignal.timeout(120000)
});
const raw = await response.text();
let body;
try { body = JSON.parse(raw); } catch { throw new Error('Provider returned non-JSON HTTP response: ' + raw.slice(0, 500)); }
if (!response.ok) throw new Error('NVIDIA request failed (' + response.status + '): ' + (body?.error?.message || raw.slice(0, 500)));
const content = body?.choices?.[0]?.message?.content;
if (typeof content !== 'string' || !content.trim()) throw new Error('Provider returned an empty response.');
let gloss;
try { gloss = JSON.parse(content); } catch { throw new Error('Model did not return valid JSON: ' + content.slice(0, 500)); }

const telugu = /\\p{Script=Telugu}/u;
for (const field of ['meaning', 'grammaticalNotes', 'contextualNotes']) {
  if (typeof gloss[field] !== 'string' || !gloss[field].trim()) throw new Error('Missing required field: ' + field);
  if (!telugu.test(gloss[field])) throw new Error(field + ' must contain Telugu script.');
}
const result = {
  schemaVersion: 1,
  contentType: 'word_meaning',
  ...target,
  localizedMeaning: gloss.meaning.trim(),
  grammaticalNotes: gloss.grammaticalNotes.trim(),
  contextualNotes: gloss.contextualNotes.trim(),
  contentOrigin: 'original_ai_assisted_sanskrit_gloss',
  workflowStatus: 'draft',
  reviewStatus: 'pending',
  isAiAssisted: true,
  generationModel: model,
  generatedAt: new Date().toISOString()
};
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(result, null, 2) + '\\n', 'utf8');
process.stdout.write('Generated one Telugu word-meaning draft for Bhagavad Gita 15.13 (भूत्वा).\\n');
