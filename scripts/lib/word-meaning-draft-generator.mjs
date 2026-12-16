export const WORD_MEANING_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', script: 'Latin' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam' }
];
export const WORD_MEANING_PROMPT_VERSION = 'gita-sanskrit-word-gloss-v1';
const LANGUAGE_BY_CODE = new Map(WORD_MEANING_LANGUAGES.map((language) => [language.code, language]));
const SCRIPT_PATTERNS = {
  Latin: /\p{Script=Latin}/u, Devanagari: /\p{Script=Devanagari}/u,
  Telugu: /\p{Script=Telugu}/u, Tamil: /\p{Script=Tamil}/u,
  Kannada: /\p{Script=Kannada}/u, Malayalam: /\p{Script=Malayalam}/u
};
export function canonicalSanskritTokens(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Canonical Sanskrit verse is required.');
  return text.normalize('NFC').replace(/[\s।॥,;:!?|·—–-]+/gu, ' ').trim().split(/\s+/u);
}
export function buildWordMeaningMessages(languageCode, verses) {
  const language = LANGUAGE_BY_CODE.get(languageCode);
  if (!language) throw new Error('Unsupported word-meaning language: ' + languageCode);
  const source = verses.map((verse) => ({
    chapter: verse.chapter, verse: verse.verse, sanskrit: verse.devanagari,
    iast: verse.roman, canonicalTokens: canonicalSanskritTokens(verse.devanagari)
  }));
  return [
    { role: 'system', content: [
      'Prepare an ORIGINAL, AI-ASSISTED Sanskrit word-by-word study glossary for the Bhagavad Gita.',
      'Target language: ' + language.name + ' (' + language.nativeName + ').',
      'Work directly from each supplied Sanskrit verse and IAST. Do not consult, quote, imitate, or reproduce any modern or published translator, commentary, glossary, or online translation.',
      'Return exactly one JSON object with this shape: {"verses":[{"chapter":1,"verse":1,"words":[{"word":"EXACT_SOURCE_TOKEN","transliteration":"IAST","meaning":"LOCALIZED_GLOSS","grammaticalNotes":"","contextualNotes":""}]}]}. Return exactly one verse object for every input verse. For EACH verse, return exactly canonicalTokens.length word objects. canonicalTokens is the sole authority for word boundaries and order. Copy every canonicalTokens string verbatim into the corresponding word field, character for character. Never merge, split, omit, reorder, normalize, translate, or invent Sanskrit tokens. Do not include headings, markdown fences, commentary, or any keys other than verses/chapter/verse/words/word/transliteration/meaning/grammaticalNotes/contextualNotes.',
      'For each token provide its IAST transliteration, a concise lexical meaning in ' + language.name + ', and optional concise grammaticalNotes and contextualNotes in ' + language.name + '.',
      'Distinguish grammatical form from contextual sense. For inflected words, explain the contextual meaning without pretending the Sanskrit form is an uninflected dictionary headword.',
      'For compounds, keep the complete source token and give a concise contextual gloss; do not split compounds that are one canonical token.',
      'Use natural, accurate ' + language.name + ' script. Avoid verse-level paraphrases, theological conclusions, and unsupported etymologies.',
      'If a token is ambiguous, state a cautious contextual gloss and note ambiguity briefly rather than inventing certainty.',
      'This is a machine-assisted scholarly draft, not a human-verified lexicon. Return only JSON matching the schema.'
    ].join(' ') },
    { role: 'user', content: JSON.stringify({
      task: 'Create token-aligned word-by-word Sanskrit glosses in ' + language.name + '.',
      targetLanguage: language.name, targetLanguageNativeName: language.nativeName,
      targetLanguageCode: language.code, outputContract: { verses: [{ chapter: 'integer from input', verse: 'integer from input', words: [{ word: 'exact canonicalTokens item', transliteration: 'IAST string', meaning: 'localized string', grammaticalNotes: 'string; empty allowed', contextualNotes: 'string; empty allowed' }] }] }, verses: source.map((verse) => ({ ...verse, expectedWordCount: verse.canonicalTokens.length }))
    }) }
  ];
}
function nonEmpty(value, max = 240) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}
// A narrowly scoped, reviewed lexical fallback for a provider repeatedly returning a
// Hindi gloss in the Telugu batch. भूत्वा in Bhagavad Gita 15.13 means "having become";
// the concise Telugu word-level gloss is "అయి" (with the lunar context explained in notes).
const CURATED_GLOSS_CORRECTIONS = {
  te: {
    '15.13': {
      'भूत्वा': { meaning: 'అయి', contextualNotes: 'ఇక్కడ చంద్రునిగా మారి అనే సందర్భార్థం.' }
    }
  }
};

export function applyCuratedGlossCorrections(languageCode, payload) {
  const corrections = CURATED_GLOSS_CORRECTIONS[languageCode];
  if (!corrections || !payload || !Array.isArray(payload.verses)) return payload;
  return {
    ...payload,
    verses: payload.verses.map((verse) => {
      const byToken = corrections[Number(verse?.chapter) + '.' + Number(verse?.verse)];
      if (!byToken || !Array.isArray(verse.words)) return verse;
      return {
        ...verse,
        words: verse.words.map((word) => {
          const correction = byToken[word?.word];
          return correction ? { ...word, ...correction } : word;
        })
      };
    })
  };
}

export function validateWordMeaningBatch(languageCode, expectedVerses, payload) {
  const language = LANGUAGE_BY_CODE.get(languageCode);
  if (!language) throw new Error('Unsupported word-meaning language: ' + languageCode);
  if (!payload || !Array.isArray(payload.verses)) throw new Error(languageCode + ': response must contain a verses array.');
  const expected = new Map(expectedVerses.map((verse) => [verse.chapter + '.' + verse.verse, verse]));
  const seen = new Set();
  const records = [];
  for (const result of payload.verses) {
    const key = Number(result?.chapter) + '.' + Number(result?.verse);
    if (!Number.isInteger(Number(result?.chapter)) || !Number.isInteger(Number(result?.verse))) throw new Error(languageCode + ': response contains an invalid verse reference.');
    if (!expected.has(key)) throw new Error(languageCode + ': unexpected reference ' + key + '.');
    if (seen.has(key)) throw new Error(languageCode + ': duplicate reference ' + key + '.');
    seen.add(key);
    const tokens = canonicalSanskritTokens(expected.get(key).devanagari);
    if (!Array.isArray(result.words) || result.words.length !== tokens.length) throw new Error(languageCode + ' ' + key + ': expected exactly ' + tokens.length + ' word entries.');
    const items = result.words.map((item, index) => {
      if (!item || item.word !== tokens[index]) throw new Error(languageCode + ' ' + key + ': token ' + (index + 1) + ' must exactly match "' + tokens[index] + '".');
      if (!nonEmpty(item.transliteration, 100) || !nonEmpty(item.meaning, 240)) throw new Error(languageCode + ' ' + key + ': every token needs transliteration and a concise localized meaning.');
      if (!SCRIPT_PATTERNS[language.script].test(item.meaning)) throw new Error(languageCode + ' ' + key + ': meaning for "' + item.word + '" is not written in ' + language.script + '.');
      for (const field of ['grammaticalNotes', 'contextualNotes']) {
        if (item[field] != null && (typeof item[field] !== 'string' || item[field].length > 500)) throw new Error(languageCode + ' ' + key + ': ' + field + ' must be a string of at most 500 characters.');
      }
      return {
        wordOrder: index + 1, sanskritWord: item.word,
        transliteration: item.transliteration.trim(), localizedMeaning: item.meaning.trim(),
        grammaticalNotes: item.grammaticalNotes?.trim() || '',
        contextualNotes: item.contextualNotes?.trim() || ''
      };
    });
    records.push({ chapter: Number(result.chapter), verse: Number(result.verse), language: languageCode, items });
  }
  const missing = [...expected.keys()].filter((key) => !seen.has(key));
  if (missing.length) throw new Error(languageCode + ': response omitted references ' + missing.join(', ') + '.');
  return records.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
}
export function makeWordMeaningDraftRecord(languageCode, record, sourceVerse, model, generatedAt) {
  return {
    ...record, contentOrigin: 'original_ai_assisted_sanskrit_gloss',
    workflowStatus: 'draft', reviewStatus: 'pending', isAiAssisted: true,
    reviewer: null, reviewedAt: null, sourceSanskrit: sourceVerse.devanagari,
    sourceIast: sourceVerse.roman, sourceReference: sourceVerse.chapter + '.' + sourceVerse.verse,
    generationModel: model, promptVersion: WORD_MEANING_PROMPT_VERSION, generatedAt
  };
}
export function makeWordMeaningDraftBundle(sourceBundle, sourceBundleSha256, records, generatedAt, languageCodes) {
  const source = sourceBundle?.source ?? {};
  const edition = sourceBundle?.edition ?? {};
  const chapters = Array.isArray(sourceBundle?.chapters) ? sourceBundle.chapters : [];
  return {
    schemaVersion: 1, contentType: 'word_meanings',
    generationMethod: 'original_ai_assisted_sanskrit_gloss', generatedAt, sourceBundleSha256,
    source: {
      editionTitle: edition.title ?? source.title ?? 'Bhagavad Gita Sanskrit source',
      sourceUrl: source.url ?? 'https://sa.wikisource.org/wiki/भगवद्गीता',
      sourceRevision: edition.sourceRevision ?? source.citation ?? ('root=' + String(source.rootRevision ?? 'pinned') + '; chapters=' + chapters.map((item) => item.revision).join(',')),
      sourceLicense: source.license ?? 'CC BY-SA 4.0; verify page-level notices before redistribution',
      sourceAttribution: source.attribution ?? 'Sanskrit Wikisource contributors; preserve revision-level attribution and change notices.',
      rightsReviewStatus: 'pending'
    },
    languages: WORD_MEANING_LANGUAGES.filter(({ code }) => languageCodes.includes(code)).map(({ code, name, nativeName }) => ({ code, name, nativeName })),
    records
  };
}
