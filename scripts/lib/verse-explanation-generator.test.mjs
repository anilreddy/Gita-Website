import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPLANATION_LANGUAGES,
  buildExplanationMessages,
  makeExplanationDraftBundle,
  normalizeExplanationPayload,
  splitOmittedExplanationVerses,
  validateExplanationBatch
} from './verse-explanation-generator.mjs';

const sampleVerse = {
  chapter: 2,
  verse: 47,
  devanagari: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।',
  roman: 'karmaṇyevādhikāraste mā phaleṣu kadācana'
};
const samples = {
  en: {
    simpleExplanation: 'You have the right to perform your responsibilities, but you cannot control every result. Focus on acting with care rather than becoming attached to the outcome.',
    keyTeaching: 'Give your best effort without making the result your only concern.',
    practicalApplication: 'At work or in study, prepare sincerely and respond calmly to outcomes you cannot control.',
    context: 'Krishna is guiding Arjuna on action and the attitude with which duties should be performed.'
  },
  hi: {
    simpleExplanation: 'तुम्हारा अधिकार अपने कर्तव्य को निभाने पर है, लेकिन हर परिणाम को नियंत्रित करना तुम्हारे हाथ में नहीं है। इसलिए परिणाम की चिंता में उलझने के बजाय पूरी निष्ठा से कर्म करना चाहिए।',
    keyTeaching: 'अपने कर्तव्य को पूरी लगन से करो और परिणाम को ही अपना एकमात्र लक्ष्य मत बनाओ।',
    practicalApplication: 'पढ़ाई या काम में ईमानदारी से प्रयास करो और उन परिणामों को शांत मन से स्वीकार करो जिन्हें तुम नियंत्रित नहीं कर सकते।',
    context: 'कृष्ण अर्जुन को कर्म और कर्तव्य निभाने की उचित भावना समझा रहे हैं।'
  },
  te: {
    simpleExplanation: 'నీకు కర్తవ్యాన్ని నిర్వర్తించే హక్కు ఉంది, కానీ ప్రతి ఫలితాన్ని నియంత్రించడం నీ చేతుల్లో ఉండదు. కాబట్టి ఫలితంపై అతిగా ఆధారపడకుండా శ్రద్ధతో పని చేయాలి.',
    keyTeaching: 'ఫలితంపై మాత్రమే దృష్టి పెట్టకుండా నీ కర్తవ్యాన్ని నిబద్ధతతో నిర్వర్తించు.',
    practicalApplication: 'చదువులో లేదా పనిలో నిజాయితీగా ప్రయత్నించు; నీ నియంత్రణలో లేని ఫలితాలను ప్రశాంతంగా స్వీకరించు.',
    context: 'కర్మను ఎలా నిర్వర్తించాలో, దాని ఫలితాల పట్ల ఎలాంటి దృక్పథం కలిగి ఉండాలో కృష్ణుడు అర్జునుడికి వివరిస్తున్నాడు.'
  }
};

for (const language of EXPLANATION_LANGUAGES) {
  test(language.code + ' explanations validate and retain localized sections', () => {
    const result = validateExplanationBatch(language.code, [sampleVerse], {
      verses: [{ chapter: 2, verse: 47, ...samples[language.code] }]
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].interpretationType, 'simple_explanation');
    assert.ok(result[0].text.includes(samples[language.code].keyTeaching));
    assert.ok(result[0].text.includes(samples[language.code].practicalApplication));
    assert.ok(result[0].text.includes(samples[language.code].context));
  });
}

test('validator rejects missing, duplicate and unexpected references', () => {
  assert.throws(() => validateExplanationBatch('en', [sampleVerse], { verses: [] }), /omitted references/);
  assert.throws(() => validateExplanationBatch('en', [sampleVerse], {
    verses: [{ chapter: 2, verse: 47, ...samples.en }, { chapter: 2, verse: 47, ...samples.en }]
  }), /duplicate reference/);
  assert.throws(() => validateExplanationBatch('en', [sampleVerse], {
    verses: [{ chapter: 2, verse: 48, ...samples.en }]
  }), /unexpected reference/);
});

test('splits omitted references so valid batch results can be retained', () => {
  const secondVerse = { ...sampleVerse, chapter: 1, verse: 20 };
  const thirdVerse = { ...sampleVerse, chapter: 1, verse: 26 };
  const split = splitOmittedExplanationVerses([sampleVerse, secondVerse, thirdVerse], 'en: response omitted references 1.20, 1.26.');
  assert.deepEqual(split.acceptedVerses, [sampleVerse]);
  assert.deepEqual(split.missingVerses, [secondVerse, thirdVerse]);
  assert.equal(splitOmittedExplanationVerses([sampleVerse], 'unexpected reference 1.20.'), null);
});

test('validator rejects text written in the wrong language script', () => {
  assert.throws(() => validateExplanationBatch('te', [sampleVerse], {
    verses: [{ chapter: 2, verse: 47, ...samples.en }]
  }), /expected Telugu script/);
});

test('bundle marks rights review as pending and keeps every record draft-only', () => {
  const record = validateExplanationBatch('en', [sampleVerse], {
    verses: [{ chapter: 2, verse: 47, ...samples.en }]
  })[0];
  const bundle = makeExplanationDraftBundle({
    source: { url: 'https://sa.wikisource.org/wiki/भगवद्गीता', license: 'CC BY-SA 4.0' },
    edition: { title: 'Test Sanskrit edition', sourceRevision: 'test-revision' }
  }, 'abc123', [{ ...record, workflowStatus: 'draft', reviewStatus: 'pending', isAiAssisted: true }], '2026-12-17T00:00:00.000Z', ['en']);
  assert.equal(bundle.contentType, 'verse_explanations');
  assert.equal(bundle.source.rightsReviewStatus, 'pending');
  assert.equal(bundle.records[0].workflowStatus, 'draft');
  assert.equal(bundle.records[0].reviewStatus, 'pending');
});

test('message builder explicitly requests original content in the target language', () => {
  const messages = buildExplanationMessages('te', [sampleVerse]);
  assert.match(messages[0].content, /Do not quote, imitate/);
  assert.match(messages[0].content, /Telugu/);
});

test('normalizes common provider JSON response wrappers', () => {
  const record = { chapter: 2, verse: 47, ...samples.en };
  assert.deepEqual(normalizeExplanationPayload({ data: { verses: [record] } }), { verses: [record] });
  assert.deepEqual(normalizeExplanationPayload([record]), { verses: [record] });
  assert.deepEqual(normalizeExplanationPayload({ '2.47': samples.en }), {
    verses: [{ chapter: 2, verse: 47, ...samples.en }]
  });
  assert.equal(normalizeExplanationPayload({ message: 'not a verse payload' }), null);
});


test('retries transient gateway and server errors with bounded backoff', async (t) => {
  const { getTransientRetryDelayMs } = await import('./verse-explanation-generator.mjs');
  assert.equal(getTransientRetryDelayMs(502, null, 1), 3000);
  assert.equal(getTransientRetryDelayMs(503, '15', 2), 15000);
  assert.equal(getTransientRetryDelayMs(504, null, 6), 60000);
  assert.equal(getTransientRetryDelayMs(400, null, 1), null);
  assert.equal(getTransientRetryDelayMs(401, '30', 1), null);
  assert.equal(getTransientRetryDelayMs(429, null, 1), null);
});
