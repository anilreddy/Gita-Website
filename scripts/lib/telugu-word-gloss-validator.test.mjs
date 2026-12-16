import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTeluguGloss } from './telugu-word-gloss-validator.mjs';

const valid = {
  meaning: 'అయి',
  grammaticalNotes: 'భూ అనే ధాతువుకు త్వా ప్రత్యయం చేరగా ఏర్పడిన పూర్వకాలిక క్రియారూపం.',
  contextualNotes: 'ఈ సందర్భంలో చంద్రునిగా మారి అనే భావాన్ని సూచిస్తుంది.'
};

test('accepts a clean Telugu gloss with the approved lexical meaning', () => {
  assert.deepEqual(validateTeluguGloss(valid), valid);
});

test('rejects mixed Telugu and English contamination', () => {
  assert.throws(() => validateTeluguGloss({ ...valid, grammaticalNotes: 'ధాతువు gerund రూపం.' }), /Telugu script only/);
});

test('rejects mixed Telugu and Devanagari contamination', () => {
  assert.throws(() => validateTeluguGloss({ ...valid, contextualNotes: 'ఇక్కడ भूत्वा అనే పదం.' }), /Telugu script only/);
});

test('rejects malformed output without required fields', () => {
  assert.throws(() => validateTeluguGloss({ meaning: 'అయి' }), /exactly/);
});

test('rejects a non-approved lexical meaning', () => {
  assert.throws(() => validateTeluguGloss({ ...valid, meaning: 'ఉండుట' }), /approved concise Telugu lexical gloss/);
});

test('rejects empty notes', () => {
  assert.throws(() => validateTeluguGloss({ ...valid, contextualNotes: '  ' }), /non-empty string/);
});
