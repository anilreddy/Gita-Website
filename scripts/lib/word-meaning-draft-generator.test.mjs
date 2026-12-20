import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORD_MEANING_LANGUAGES, canonicalSanskritTokens, buildWordMeaningMessages,
  makeWordMeaningDraftRecord, makeWordMeaningDraftBundle, applyCuratedGlossCorrections, validateWordMeaningBatch
} from './word-meaning-draft-generator.mjs';

const sample = [
  { chapter: 1, verse: 1, devanagari: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः।', roman: 'dharmakṣetre kurukṣetre samavetā yuyutsavaḥ' },
  { chapter: 1, verse: 2, devanagari: 'दृष्ट्वा तु पाण्डवानीकं व्यूढं दुर्योधनस्तदा।', roman: 'dṛṣṭvā tu pāṇḍavānīkaṃ vyūḍhaṃ duryodhanas tadā' }
];
const glosses = {
  en: ['on the field of dharma', 'at Kurukshetra', 'assembled', 'desiring to fight', 'having seen', 'then/but', 'the Pandava army', 'arrayed', 'Duryodhana then'],
  hi: ['धर्मभूमि में', 'कुरुक्षेत्र में', 'एकत्र हुए', 'युद्ध की इच्छा वाले', 'देखकर', 'तब', 'पाण्डवों की सेना', 'सजी हुई', 'दुर्योधन तब'],
  te: ['ధర్మక్షేత్రంలో', 'కురుక్షేత్రంలో', 'సమావేశమైన', 'యుద్ధం కోరుకున్న', 'చూచి', 'అప్పుడు', 'పాండవ సైన్యాన్ని', 'వ్యవస్థితమైన', 'దుర్యోధనుడు అప్పుడు'],
  ta: ['அறநிலத்தில்', 'குருக்ஷேத்திரத்தில்', 'ஒன்றுகூடிய', 'போர்விரும்பிய', 'கண்டு', 'அப்போது', 'பாண்டவர் படையை', 'அணிவகுத்த', 'துரியோதனன் அப்போது'],
  kn: ['ಧರ್ಮಭೂಮಿಯಲ್ಲಿ', 'ಕುರುಕ್ಷೇತ್ರದಲ್ಲಿ', 'ಒಟ್ಟುಗೂಡಿದ', 'ಯುದ್ಧ ಬಯಸಿದ', 'ನೋಡಿ', 'ಆಗ', 'ಪಾಂಡವರ ಸೇನೆಯನ್ನು', 'ವ್ಯೂಹಗೊಳಿಸಿದ', 'ದುರ್ಯೋಧನನು ಆಗ'],
  ml: ['ധർമ്മഭൂമിയിൽ', 'കുരുക്ഷേത്രത്തിൽ', 'ഒന്നിച്ചുകൂടിയ', 'യുദ്ധം ആഗ്രഹിച്ച', 'കണ്ട്', 'അപ്പോൾ', 'പാണ്ഡവസേനയെ', 'അണിനിരത്തിയ', 'ദുര്യോധനൻ അപ്പോൾ']
};
function payloadFor(language) {
  let offset = 0;
  return { verses: sample.map((verse) => {
    const tokens = canonicalSanskritTokens(verse.devanagari);
    const words = tokens.map((word) => ({
      word, transliteration: 'iast-' + offset,
      meaning: glosses[language][offset++]
    }));
    return { chapter: verse.chapter, verse: verse.verse, words };
  }) };
}

test('tokenizes canonical Sanskrit with punctuation boundaries used by editorial checks', () => {
  assert.deepEqual(canonicalSanskritTokens(' धर्मक्षेत्रे, कुरुक्षेत्रे। समवेता॥ '), ['धर्मक्षेत्रे', 'कुरुक्षेत्रे', 'समवेता']);
});
test('builds source-only prompts and declares all six supported locales', () => {
  assert.deepEqual(WORD_MEANING_LANGUAGES.map(({ code }) => code), ['en', 'te', 'hi', 'kn', 'ta', 'ml']);
  const messages = buildWordMeaningMessages('te', sample);
  assert.match(messages[0].content, /Do not consult, quote, imitate/);
  assert.match(messages[0].content, /canonicalTokens is the sole authority for word boundaries and order/);
  assert.match(messages[1].content, /తెలుగు/);
  assert.match(messages[1].content, /canonicalTokens/);
  assert.match(messages[1].content, /expectedWordCount/);
  assert.match(messages[1].content, /outputContract/);
  assert.match(messages[0].content, /Return exactly one JSON object/);
  assert.match(messages[0].content, /Never merge, split, omit, reorder/);
});
test('validates exact token coverage, order and localized script for all locales', () => {
  for (const language of WORD_MEANING_LANGUAGES) {
    const records = validateWordMeaningBatch(language.code, sample, payloadFor(language.code));
    assert.equal(records.length, 2);
    assert.equal(records[0].items.length, 4);
    assert.deepEqual(records[0].items.map((item) => item.sanskritWord), canonicalSanskritTokens(sample[0].devanagari));
    assert.equal(records[0].items[0].wordOrder, 1);
  }
});
test('rejects missing, duplicate, unexpected and reordered references', () => {
  const valid = payloadFor('en');
  assert.throws(() => validateWordMeaningBatch('en', sample, { verses: valid.verses.slice(0, 1) }), /omitted references/);
  assert.throws(() => validateWordMeaningBatch('en', sample, { verses: [...valid.verses, valid.verses[0]] }), /duplicate reference/);
  assert.throws(() => validateWordMeaningBatch('en', sample, { verses: [...valid.verses, { chapter: 9, verse: 9, words: [] }] }), /unexpected reference/);
  const reordered = payloadFor('en');
  [reordered.verses[0].words[0], reordered.verses[0].words[1]] = [reordered.verses[0].words[1], reordered.verses[0].words[0]];
  assert.throws(() => validateWordMeaningBatch('en', sample, reordered), /must exactly match/);
});
test('rejects missing meanings, wrong target script and malformed notes', () => {
  const missing = payloadFor('en'); missing.verses[0].words[0].meaning = ' ';
  assert.throws(() => validateWordMeaningBatch('en', sample, missing), /localized meaning/);
  const wrongScript = payloadFor('te'); wrongScript.verses[0].words[0].meaning = 'meaning in English';
  assert.throws(() => validateWordMeaningBatch('te', sample, wrongScript), /not written in Telugu/);
  const badNotes = payloadFor('en'); badNotes.verses[0].words[0].contextualNotes = 'x'.repeat(501);
  assert.throws(() => validateWordMeaningBatch('en', sample, badNotes), /at most 500 characters/);
});
test('retains AI-draft status and exact source traceability', () => {
  const record = validateWordMeaningBatch('en', sample, payloadFor('en'))[0];
  const draft = makeWordMeaningDraftRecord('en', record, sample[0], 'test-model', '2026-12-16T00:00:00.000Z');
  assert.equal(draft.workflowStatus, 'draft');
  assert.equal(draft.reviewStatus, 'pending');
  assert.equal(draft.isAiAssisted, true);
  assert.equal(draft.reviewer, null);
  assert.equal(draft.sourceSanskrit, sample[0].devanagari);
  assert.equal(draft.items.length, 4);
});
test('bundle records source rights as pending and selected locales', () => {
  const sourceBundle = { source: { title: 'Sanskrit Gita', url: 'https://example.org', license: 'CC BY-SA 4.0' }, chapters: [{ revision: 123 }] };
  const bundle = makeWordMeaningDraftBundle(sourceBundle, 'abc123', [], '2026-12-16T00:00:00.000Z', ['en', 'te']);
  assert.equal(bundle.contentType, 'word_meanings');
  assert.equal(bundle.source.rightsReviewStatus, 'pending');
  assert.deepEqual(bundle.languages.map(({ code }) => code), ['en', 'te']);
});


test('repairs the isolated Telugu Gita 15.13 भूत्वा gloss with a reviewed Telugu equivalent', () => {
  const verse = { chapter: 15, verse: 13, devanagari: 'सोमो भूत्वा रसात्मकः।', roman: 'somo bhūtvā rasātmakaḥ' };
  const payload = { verses: [{
    chapter: 15, verse: 13,
    words: [
      { word: 'सोमो', transliteration: 'somo', meaning: 'చంద్రుడు' },
      { word: 'भूत्वा', transliteration: 'bhūtvā', meaning: 'होकर' },
      { word: 'रसात्मकः', transliteration: 'rasātmakaḥ', meaning: 'రసస్వరూపమైనది' }
    ]
  }] };
  const repaired = applyCuratedGlossCorrections('te', payload);
  const records = validateWordMeaningBatch('te', [verse], repaired);
  assert.equal(records[0].items[1].localizedMeaning, 'అయి');
  assert.equal(records[0].items[1].contextualNotes, 'ఇక్కడ చంద్రునిగా మారి అనే సందర్భార్థం.');
  assert.equal(payload.verses[0].words[1].meaning, 'होकर', 'the provider response remains unmodified');
  assert.equal(applyCuratedGlossCorrections('hi', payload), payload, 'other locales are untouched');
});
