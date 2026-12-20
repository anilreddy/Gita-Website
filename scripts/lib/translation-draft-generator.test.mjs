import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSLATION_LANGUAGES,
  buildTranslationMessages,
  makeDraftBundle,
  makeDraftRecord,
  validateTranslationBatch
} from './translation-draft-generator.mjs';

const sample = [
  { chapter: 1, verse: 1, devanagari: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः।', roman: 'dharmakṣetre kurukṣetre samavetā yuyutsavaḥ' },
  { chapter: 1, verse: 2, devanagari: 'दृष्ट्वा तु पाण्डवानीकं व्यूढं दुर्योधनस्तदा।', roman: 'dṛṣṭvā tu pāṇḍavānīkaṃ vyūḍhaṃ duryodhanas tadā' }
];

const validByLanguage = {
  en: ['On the field of dharma, at Kurukshetra, assembled and eager for battle,', 'Then, seeing the Pandava army arranged for battle, Duryodhana'],
  hi: ['धर्मभूमि कुरुक्षेत्र में युद्ध की इच्छा से एकत्र हुए', 'तब दुर्योधन ने पाण्डवों की सजी हुई सेना को देखकर'],
  te: ['ధర్మక్షేత్రమైన కురుక్షేత్రంలో యుద్ధం చేయాలనే సంకల్పంతో కూడినవారు', 'అప్పుడు దుర్యోధనుడు పాండవ సైన్యాన్ని చూచి'],
  ta: ['அறத்தின் களமான குருக்ஷேத்திரத்தில் போரிட விரும்பி கூடியவர்கள்', 'அப்போது துரியோதனன் பாண்டவர்களின் அணிவகுத்த படையைக் கண்டு'],
  kn: ['ಧರ್ಮಕ್ಷೇತ್ರವಾದ ಕುರುಕ್ಷೇತ್ರದಲ್ಲಿ ಯುದ್ಧಕ್ಕೆ ಉತ್ಸುಕರಾಗಿ ಸೇರಿದ್ದವರು', 'ಆಗ ದುರ್ಯೋಧನನು ಪಾಂಡವರ ಸೈನ್ಯವನ್ನು ನೋಡಿ'],
  ml: ['ധർമ്മഭൂമിയായ കുരുക്ഷേത്രത്തിൽ യുദ്ധത്തിനായി ഒത്തുകൂടിയവർ', 'അപ്പോൾ ദുര്യോധനൻ പാണ്ഡവരുടെ അണിനിരന്ന സൈന്യത്തെ കണ്ടു']
};

test('defines all six locales and builds source-only translation prompts', () => {
  assert.deepEqual(TRANSLATION_LANGUAGES.map(({ code }) => code), ['en', 'te', 'hi', 'kn', 'ta', 'ml']);
  const messages = buildTranslationMessages('te', sample);
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /Do not quote, imitate/);
  assert.match(messages[1].content, /తెలుగు/);
  assert.match(messages[1].content, /dharmakṣetre/);
});

test('validates complete batch references and target script for every locale', () => {
  for (const language of TRANSLATION_LANGUAGES) {
    const payload = { translations: validByLanguage[language.code].map((text, index) => ({
      chapter: 1, verse: index + 1, text
    })) };
    const records = validateTranslationBatch(language.code, sample, payload);
    assert.equal(records.length, 2);
    assert.equal(records[0].text, validByLanguage[language.code][0]);
  }
});

test('rejects missing, duplicate, unexpected, blank and wrong-script translations', () => {
  assert.throws(() => validateTranslationBatch('en', sample, { translations: [{ chapter: 1, verse: 1, text: 'A sufficiently long English translation.' }] }), /omitted references/);
  assert.throws(() => validateTranslationBatch('en', sample, { translations: [
    { chapter: 1, verse: 1, text: 'A sufficiently long English translation.' },
    { chapter: 1, verse: 1, text: 'A second sufficiently long translation.' }
  ] }), /duplicate reference/);
  assert.throws(() => validateTranslationBatch('en', sample, { translations: [
    { chapter: 1, verse: 1, text: 'A sufficiently long English translation.' },
    { chapter: 1, verse: 3, text: 'An unexpected sufficiently long translation.' }
  ] }), /unexpected reference/);
  assert.throws(() => validateTranslationBatch('te', sample, { translations: [
    { chapter: 1, verse: 1, text: 'This is English not Telugu.' },
    { chapter: 1, verse: 2, text: 'This is English not Telugu either.' }
  ] }), /expected Telugu script/);
});

test('keeps generated records explicitly unreviewed and traces source verse', () => {
  const record = makeDraftRecord('en', { chapter: 1, verse: 1, text: validByLanguage.en[0] }, sample[0], 'test-model', '2026-12-14T00:00:00.000Z');
  assert.equal(record.contentOrigin, 'original_ai_assisted_draft');
  assert.equal(record.workflowStatus, 'draft');
  assert.equal(record.reviewStatus, 'pending');
  assert.equal(record.isAiAssisted, true);
  assert.equal(record.reviewer, null);
  assert.equal(record.reviewedAt, null);
  assert.equal(record.sourceSanskrit, sample[0].devanagari);
});


test('writes only the selected locales into a phased draft bundle', () => {
  const sourceBundle = {
    source: { title: 'Sanskrit Gita', url: 'https://example.org/source', rootRevision: 12, license: 'CC BY-SA 4.0', attribution: 'Source attribution' },
    edition: { title: 'Pinned edition' },
    chapters: [{ revision: 101 }, { revision: 202 }]
  };
  const bundle = makeDraftBundle(sourceBundle, 'abc123', [], '2026-12-14T00:00:00.000Z', ['en', 'te', 'hi']);
  assert.deepEqual(bundle.languages.map(({ code }) => code), ['en', 'te', 'hi']);
});

test('records source attribution and keeps source rights review pending', () => {
  const sourceBundle = {
    source: { title: 'Sanskrit Gita', url: 'https://example.org/source', rootRevision: 12, license: 'CC BY-SA 4.0', attribution: 'Source attribution' },
    edition: { title: 'Pinned edition' },
    chapters: [{ revision: 101 }, { revision: 202 }]
  };
  const bundle = makeDraftBundle(sourceBundle, 'abc123', [], '2026-12-14T00:00:00.000Z');
  assert.equal(bundle.source.sourceRevision, 'root=12; chapters=101,202');
  assert.equal(bundle.source.rightsReviewStatus, 'pending');
  assert.equal(bundle.sourceBundleSha256, 'abc123');
  assert.equal(bundle.languages.length, 6);
});
