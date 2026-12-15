export const TRANSLATION_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', script: 'Latin' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam' }
];

export const TRANSLATION_PROMPT_VERSION = 'gita-original-draft-v1';

const LANGUAGE_BY_CODE = new Map(TRANSLATION_LANGUAGES.map((language) => [language.code, language]));

const SCRIPT_PATTERNS = {
  Latin: /\p{Script=Latin}/u,
  Devanagari: /\p{Script=Devanagari}/u,
  Telugu: /\p{Script=Telugu}/u,
  Tamil: /\p{Script=Tamil}/u,
  Kannada: /\p{Script=Kannada}/u,
  Malayalam: /\p{Script=Malayalam}/u
};

export function buildTranslationMessages(languageCode, verses) {
  const language = LANGUAGE_BY_CODE.get(languageCode);
  if (!language) throw new Error('Unsupported translation language: ' + languageCode);
  const source = verses.map((verse) => ({
    chapter: verse.chapter,
    verse: verse.verse,
    sanskrit: verse.devanagari,
    iast: verse.roman
  }));
  return [
    {
      role: 'system',
      content: [
        'You are preparing an ORIGINAL, AI-ASSISTED study translation draft of the Bhagavad Gita directly from the supplied Sanskrit source.',
        'Target language: ' + language.name + ' (' + language.nativeName + '). Write in natural, contemporary, literate ' + language.name + '.',
        'Translate only the Sanskrit supplied in this request. Do not quote, imitate, paraphrase from memory, or reproduce wording from any named or published modern translator.',
        'Preserve the meaning and logical relationships of the Sanskrit. Do not add commentary, theological claims, explanations, headings, verse numbers, citations, or devotional embellishments.',
        'Keep philosophical terms consistent within this batch. Where a Sanskrit term has no exact equivalent, use a clear contextual rendering rather than silently omitting it.',
        'Return exactly one concise but complete translation for every input reference. Do not merge verses or omit repeated phrases that carry meaning.',
        'The result is a machine-assisted draft, not a scholarly or human-reviewed translation.',
        'Respond only with JSON matching the required schema.'
      ].join(' ')
    },
    {
      role: 'user',
      content: JSON.stringify({
        task: 'Translate each Sanskrit verse into ' + language.name + '.',
        targetLanguage: language.name,
        targetLanguageNativeName: language.nativeName,
        targetLanguageCode: language.code,
        verses: source
      })
    }
  ];
}

export function validateTranslationBatch(languageCode, expectedVerses, payload) {
  const language = LANGUAGE_BY_CODE.get(languageCode);
  if (!language) throw new Error('Unsupported translation language: ' + languageCode);
  if (!payload || !Array.isArray(payload.translations)) {
    throw new Error(languageCode + ': model response must contain a translations array.');
  }
  const expected = new Map(expectedVerses.map((verse) => [
    verse.chapter + '.' + verse.verse,
    verse
  ]));
  const seen = new Set();
  const records = [];
  for (const item of payload.translations) {
    const key = Number(item?.chapter) + '.' + Number(item?.verse);
    if (!Number.isInteger(Number(item?.chapter)) || !Number.isInteger(Number(item?.verse))) {
      throw new Error(languageCode + ': response contains a non-integer verse reference.');
    }
    if (!expected.has(key)) throw new Error(languageCode + ': unexpected reference ' + key + '.');
    if (seen.has(key)) throw new Error(languageCode + ': duplicate reference ' + key + '.');
    seen.add(key);
    const text = typeof item.text === 'string' ? item.text.normalize('NFC').trim() : '';
    if (text.length < 8 || text.length > 1800) {
      throw new Error(languageCode + ' ' + key + ': translation text length is invalid.');
    }
    if (!SCRIPT_PATTERNS[language.script].test(text)) {
      throw new Error(languageCode + ' ' + key + ': text does not contain expected ' + language.script + ' script.');
    }
    if (text === String(expected.get(key).devanagari ?? '').normalize('NFC').trim()) {
      throw new Error(languageCode + ' ' + key + ': translation repeats the Sanskrit source instead of translating it.');
    }
    records.push({ chapter: Number(item.chapter), verse: Number(item.verse), text });
  }
  const missing = [...expected.keys()].filter((key) => !seen.has(key));
  if (missing.length) {
    throw new Error(languageCode + ': response omitted references ' + missing.join(', ') + '.');
  }
  return records.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
}

export function makeDraftRecord(languageCode, translation, sourceVerse, model, generatedAt) {
  if (!LANGUAGE_BY_CODE.has(languageCode)) throw new Error('Unsupported translation language: ' + languageCode);
  return {
    chapter: translation.chapter,
    verse: translation.verse,
    language: languageCode,
    text: translation.text,
    contentOrigin: 'original_ai_assisted_draft',
    workflowStatus: 'draft',
    reviewStatus: 'pending',
    isAiAssisted: true,
    reviewer: null,
    reviewedAt: null,
    sourceSanskrit: sourceVerse.devanagari,
    sourceIast: sourceVerse.roman,
    sourceReference: sourceVerse.chapter + '.' + sourceVerse.verse,
    generationModel: model,
    promptVersion: TRANSLATION_PROMPT_VERSION,
    generatedAt
  };
}

export function makeDraftBundle(sourceBundle, sourceBundleSha256, records, generatedAt = new Date().toISOString(), languageCodes = TRANSLATION_LANGUAGES.map(({ code }) => code)) {
  const source = sourceBundle?.source ?? {};
  const edition = sourceBundle?.edition ?? {};
  const chapters = Array.isArray(sourceBundle?.chapters) ? sourceBundle.chapters : [];
  const revisionList = chapters.map((chapter) => chapter.revision).join(',');
  const revisionEvidence = edition.sourceRevision ?? source.citation ??
    ('root=' + String(source.rootRevision ?? 'pinned') + '; chapters=' + revisionList);
  return {
    schemaVersion: 1,
    translationMethod: 'original_ai_assisted_draft',
    generatedAt,
    sourceBundleSha256,
    source: {
      editionTitle: edition.title ?? source.title ?? 'Bhagavad Gita Sanskrit source',
      sourceUrl: source.url ?? 'https://sa.wikisource.org/wiki/भगवद्गीता',
      sourceRevision: String(revisionEvidence),
      sourceLicense: source.license ?? 'CC BY-SA 4.0; confirm page-level notices before redistribution',
      sourceAttribution: source.attribution ?? 'Sanskrit Wikisource contributors; preserve revision-level attribution and change notices.',
      rightsReviewStatus: 'pending'
    },
    languages: TRANSLATION_LANGUAGES.filter(({ code }) => languageCodes.includes(code)).map(({ code, name, nativeName }) => ({
      code, name, nativeName, translationMethod: 'original_ai_assisted_draft'
    })),
    records
  };
}
