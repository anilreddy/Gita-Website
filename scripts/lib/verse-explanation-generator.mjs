export const EXPLANATION_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', script: /\p{Script=Latin}/u },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: /\p{Script=Devanagari}/u },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: /\p{Script=Telugu}/u }
];

export const EXPLANATION_PROMPT_VERSION = 'gita-simple-explanation-v1';
const byCode = new Map(EXPLANATION_LANGUAGES.map((item) => [item.code, item]));
const SECTION_LABELS = {
  en: { teaching: 'Key teaching', application: 'Practical application', context: 'Context' },
  hi: { teaching: 'मुख्य शिक्षा', application: 'व्यावहारिक उपयोग', context: 'संदर्भ' },
  te: { teaching: 'ముఖ్య బోధన', application: 'ఆచరణలో అన్వయం', context: 'సందర్భం' }
};

export function buildExplanationMessages(languageCode, verses) {
  const language = byCode.get(languageCode);
  if (!language) throw new Error('Unsupported explanation language: ' + languageCode);
  return [
    {
      role: 'system',
      content: [
        'You are writing original, accessible study explanations of the Bhagavad Gita directly from the Sanskrit verse supplied.',
        'Write in natural, contemporary ' + language.name + ' (' + language.nativeName + ').',
        'Do not quote, imitate, paraphrase from memory, or reproduce any published translation, commentary, website, or named author.',
        'Explain the verse faithfully in plain language for a general reader. Distinguish what the Sanskrit says from interpretive application.',
        'Avoid sectarian claims, unsupported historical claims, invented dialogue, exaggerated promises, or presenting one school interpretation as universal fact.',
        'Return one object per requested verse with chapter, verse, simpleExplanation, keyTeaching, practicalApplication, and context.',
        'simpleExplanation should be 2-4 clear sentences. keyTeaching should be one concise sentence. practicalApplication should be 1-2 practical, non-prescriptive sentences. context should briefly explain the immediate verse context only when supported by the supplied chapter/verse and text; otherwise give a cautious contextual note.',
        'All four text fields must be in ' + language.name + ' and use its normal writing system. Do not include Sanskrit transliteration or English labels in localized fields.',
        'The result is an AI-assisted educational draft, not a scholarly, religious, or human-reviewed interpretation.',
        'Return only valid JSON, without markdown fences or commentary.'
      ].join(' ')
    },
    {
      role: 'user',
      content: JSON.stringify({
        task: 'Create original plain-language verse explanations in ' + language.name + '.',
        targetLanguage: language.name,
        targetLanguageCode: language.code,
        verses: verses.map((verse) => ({
          chapter: verse.chapter,
          verse: verse.verse,
          sanskrit: verse.devanagari,
          iast: verse.roman
        }))
      })
    }
  ];
}

export function normalizeExplanationPayload(payload) {
  const visited = new Set();
  function unwrap(value, depth = 0) {
    if (depth > 6 || value == null) return null;
    if (Array.isArray(value)) return { verses: value };
    if (typeof value === 'string') {
      try { return unwrap(JSON.parse(value), depth + 1); } catch { return null; }
    }
    if (typeof value !== 'object' || visited.has(value)) return null;
    visited.add(value);
    if (Array.isArray(value.verses)) return value;
    for (const key of ['data', 'result', 'output', 'response', 'content', 'json', 'parsed', 'items']) {
      if (value[key] !== undefined) {
        const nested = unwrap(value[key], depth + 1);
        if (nested) return nested;
      }
    }
    const entries = Object.entries(value);
    if (entries.length && entries.every(([key, item]) => /^\d+\.\d+$/.test(key) && item && typeof item === 'object' && !Array.isArray(item))) {
      return {
        verses: entries.map(([key, item]) => {
          const [chapter, verse] = key.split('.').map(Number);
          return { chapter, verse, ...item };
        })
      };
    }
    if (Number.isInteger(Number(value.chapter)) && Number.isInteger(Number(value.verse))) return { verses: [value] };
    return null;
  }
  return unwrap(payload);
}

export function splitOmittedExplanationVerses(expectedVerses, errorMessage) {
  const match = String(errorMessage).match(/response omitted references (\d+\.\d+(?:\s*,\s*\d+\.\d+)*)\.?$/i);
  if (!match) return null;
  const omittedKeys = match[1].split(',').map((value) => value.trim()).filter(Boolean);
  if (!omittedKeys.length || new Set(omittedKeys).size !== omittedKeys.length) return null;
  const expectedByKey = new Map(expectedVerses.map((verse) => [verse.chapter + '.' + verse.verse, verse]));
  if (omittedKeys.some((key) => !expectedByKey.has(key))) return null;
  const missingVerses = omittedKeys.map((key) => expectedByKey.get(key));
  const missingSet = new Set(omittedKeys);
  return {
    acceptedVerses: expectedVerses.filter((verse) => !missingSet.has(verse.chapter + '.' + verse.verse)),
    missingVerses
  };
}

export function validateExplanationBatch(languageCode, expectedVerses, payload) {
  const language = byCode.get(languageCode);
  if (!language) throw new Error('Unsupported explanation language: ' + languageCode);
  if (!payload || !Array.isArray(payload.verses)) throw new Error(languageCode + ': response must contain a verses array.');
  const expected = new Set(expectedVerses.map((v) => v.chapter + '.' + v.verse));
  const seen = new Set();
  const records = [];
  for (const item of payload.verses) {
    const chapter = Number(item?.chapter);
    const verse = Number(item?.verse);
    const key = chapter + '.' + verse;
    if (!Number.isInteger(chapter) || !Number.isInteger(verse)) throw new Error(languageCode + ': invalid verse reference.');
    if (!expected.has(key)) throw new Error(languageCode + ': unexpected reference ' + key + '.');
    if (seen.has(key)) throw new Error(languageCode + ': duplicate reference ' + key + '.');
    seen.add(key);
    const fields = {};
    for (const field of ['simpleExplanation', 'keyTeaching', 'practicalApplication', 'context']) {
      const value = typeof item[field] === 'string' ? item[field].normalize('NFC').trim() : '';
      const min = field === 'simpleExplanation' ? 40 : 12;
      const max = field === 'simpleExplanation' ? 1600 : field === 'practicalApplication' ? 900 : 700;
      if (value.length < min || value.length > max) throw new Error(languageCode + ' ' + key + ': ' + field + ' length must be ' + min + '-' + max + ' characters.');
      if (!language.script.test(value)) throw new Error(languageCode + ' ' + key + ': ' + field + ' does not contain the expected ' + language.name + ' script.');
      fields[field] = value;
    }
    const labels = SECTION_LABELS[languageCode];
    const text = [
      fields.simpleExplanation,
      labels.teaching + ': ' + fields.keyTeaching,
      labels.application + ': ' + fields.practicalApplication,
      labels.context + ': ' + fields.context
    ].join('\n\n');
    records.push({ chapter, verse, language: languageCode, ...fields, text, interpretationType: 'simple_explanation' });
  }
  const missing = [...expected].filter((key) => !seen.has(key));
  if (missing.length) throw new Error(languageCode + ': response omitted references ' + missing.join(', ') + '.');
  return records.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
}

export function makeExplanationDraftBundle(sourceBundle, sourceBundleSha256, records, generatedAt, languageCodes) {
  const source = sourceBundle?.source ?? {};
  const edition = sourceBundle?.edition ?? {};
  const chapters = Array.isArray(sourceBundle?.chapters) ? sourceBundle.chapters : [];
  return {
    schemaVersion: 1,
    contentType: 'verse_explanations',
    generationMethod: 'original_ai_assisted_simple_explanation',
    generatedAt,
    sourceBundleSha256,
    source: {
      editionTitle: edition.title ?? source.title ?? 'Bhagavad Gita Sanskrit source',
      sourceUrl: source.url ?? 'https://sa.wikisource.org/wiki/भगवद्गीता',
      sourceRevision: edition.sourceRevision ?? source.citation ?? ('root=' + String(source.rootRevision ?? 'pinned') + '; chapters=' + chapters.map((item) => item.revision).join(',')),
      sourceLicense: source.license ?? 'CC BY-SA 4.0; verify page-level notices before redistribution',
      sourceAttribution: source.attribution ?? 'Sanskrit Wikisource contributors; preserve revision-level attribution and change notices.',
      rightsReviewStatus: 'pending'
    },
    languages: EXPLANATION_LANGUAGES.filter(({ code }) => languageCodes.includes(code)).map(({ code, name, nativeName }) => ({ code, name, nativeName })),
    records: records.sort((a, b) => a.language.localeCompare(b.language) || a.chapter - b.chapter || a.verse - b.verse)
  };
}

export function getTransientRetryDelayMs(status, retryAfterHeader, attempt) {
  if (![408, 425, 500, 502, 503, 504].includes(Number(status))) return null;
  const retryAfter = String(retryAfterHeader ?? '').trim();
  let requestedDelay = 0;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) requestedDelay = seconds * 1000;
    else {
      const retryAt = Date.parse(retryAfter);
      if (Number.isFinite(retryAt)) requestedDelay = Math.max(0, retryAt - Date.now());
    }
  }
  const exponentialDelay = Math.min(60000, 3000 * 2 ** Math.max(0, Number(attempt) - 1));
  return Math.min(120000, Math.max(exponentialDelay, requestedDelay));
}
