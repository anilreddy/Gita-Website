export const SUPPORTED_TRANSLATION_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' }
];

export const CANONICAL_VERSE_COUNTS = [
  47, 72, 43, 42, 29, 47, 30, 28, 34,
  42, 55, 20, 34, 27, 20, 24, 28, 78
];

export const EXPECTED_VERSE_COUNT = CANONICAL_VERSE_COUNTS.reduce(
  (total, count) => total + count,
  0
);

const LANGUAGE_CODES = new Set(SUPPORTED_TRANSLATION_LANGUAGES.map(({ code }) => code));
const REQUIRED_SOURCE_FIELDS = [
  'editionTitle',
  'sourceUrl',
  'sourceRevision',
  'sourceLicense',
  'sourceAttribution',
  'rightsReviewStatus'
];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function auditTranslationBundle(bundle) {
  const errors = [];
  const records = Array.isArray(bundle?.records) ? bundle.records : [];
  const languages = Array.isArray(bundle?.languages) ? bundle.languages : [];
  const source = bundle?.source ?? {};

  if (bundle?.schemaVersion !== 1) errors.push('schemaVersion must be 1.');
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    errors.push('Bundle must be a JSON object.');
  }
  for (const field of REQUIRED_SOURCE_FIELDS) {
    if (!isNonEmptyString(source[field])) errors.push(`source.${field} is required.`);
  }
  if (isNonEmptyString(source.rightsReviewStatus) &&
      !['pending', 'approved', 'blocked'].includes(source.rightsReviewStatus)) {
    errors.push('source.rightsReviewStatus must be pending, approved, or blocked.');
  }
  if (source.rightsReviewStatus === 'blocked') {
    errors.push('Source rights are blocked; do not prepare translation content from this source.');
  }
  if (bundle?.translationMethod !== 'original_ai_assisted_draft') {
    errors.push('translationMethod must be original_ai_assisted_draft.');
  }

  const languageMetadata = new Map();
  for (const language of languages) {
    if (!LANGUAGE_CODES.has(language?.code)) {
      errors.push(`Unsupported language metadata code: ${String(language?.code)}.`);
      continue;
    }
    if (languageMetadata.has(language.code)) {
      errors.push(`Duplicate language metadata: ${language.code}.`);
    }
    languageMetadata.set(language.code, language);
    if (!isNonEmptyString(language.nativeName)) {
      errors.push(`languages[${language.code}].nativeName is required.`);
    }
    if (language.translationMethod !== 'original_ai_assisted_draft') {
      errors.push(`languages[${language.code}] must disclose original_ai_assisted_draft.`);
    }
  }
  const selectedLanguages = SUPPORTED_TRANSLATION_LANGUAGES.filter(({ code }) => languageMetadata.has(code));
  if (selectedLanguages.length === 0) errors.push('At least one supported language must be declared in bundle.languages.');
  for (const code of languageMetadata.keys()) {
    if (!LANGUAGE_CODES.has(code)) errors.push(`Unexpected language metadata: ${code}.`);
  }
  for (const record of records) {
    if (LANGUAGE_CODES.has(record?.language) && !languageMetadata.has(record.language)) {
      errors.push(`Record language ${record.language} is missing from bundle.languages metadata.`);
    }
  }

  const seen = new Map();
  const receivedByLanguage = Object.fromEntries(
    selectedLanguages.map(({ code }) => [code, 0])
  );
  const reviewRows = [];
  const missingByLanguage = Object.fromEntries(
    selectedLanguages.map(({ code }) => [code, []])
  );

  for (const [index, record] of records.entries()) {
    const label = `records[${index}]`;
    const chapter = record?.chapter;
    const verse = record?.verse;
    const language = record?.language;
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18) {
      errors.push(`${label}.chapter must be an integer from 1 to 18.`);
      continue;
    }
    if (!Number.isInteger(verse) || verse < 1 || verse > CANONICAL_VERSE_COUNTS[chapter - 1]) {
      errors.push(`${label}.verse is outside the canonical chapter range.`);
      continue;
    }
    if (!LANGUAGE_CODES.has(language)) {
      errors.push(`${label}.language is unsupported: ${String(language)}.`);
      continue;
    }

    const reference = `${chapter}.${verse}`;
    const key = `${language}:${reference}`;
    if (seen.has(key)) errors.push(`Duplicate translation record: ${key}.`);
    seen.set(key, (seen.get(key) ?? 0) + 1);
    receivedByLanguage[language] += 1;

    if (!isNonEmptyString(record.text)) errors.push(`${key} has empty translation text.`);
    if (record.contentOrigin !== 'original_ai_assisted_draft') {
      errors.push(`${key} must identify its contentOrigin as original_ai_assisted_draft.`);
    }
    if (record.workflowStatus !== 'draft') {
      errors.push(`${key} must remain workflowStatus=draft.`);
    }
    if (record.reviewStatus !== 'pending') {
      errors.push(`${key} must remain reviewStatus=pending in this draft bundle.`);
    }
    if (record.isAiAssisted !== true) {
      errors.push(`${key} must disclose isAiAssisted=true.`);
    }
    if (record.reviewer != null || record.reviewedAt != null) {
      errors.push(`${key} cannot claim reviewer approval in a draft bundle.`);
    }
    reviewRows.push({
      chapter,
      verse,
      reference,
      language,
      text: record.text ?? '',
      contentOrigin: record.contentOrigin ?? '',
      workflowStatus: record.workflowStatus ?? '',
      reviewStatus: record.reviewStatus ?? '',
      reviewer: record.reviewer ?? '',
      reviewedAt: record.reviewedAt ?? ''
    });
  }

  for (const { code } of selectedLanguages) {
    for (let chapter = 1; chapter <= 18; chapter += 1) {
      for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
        const key = `${code}:${chapter}.${verse}`;
        if (!seen.has(key)) missingByLanguage[code].push(`${chapter}.${verse}`);
      }
    }
    if (missingByLanguage[code].length > 0) {
      errors.push(`${code} is missing ${missingByLanguage[code].length} canonical verse translation(s).`);
    }
  }

  const completeLanguages = selectedLanguages.filter(
    ({ code }) => missingByLanguage[code].length === 0 &&
      receivedByLanguage[code] === EXPECTED_VERSE_COUNT
  ).length;
  const expectedRecords = EXPECTED_VERSE_COUNT * selectedLanguages.length;
  const summary = {
    expectedVersesPerLanguage: EXPECTED_VERSE_COUNT,
    expectedLanguages: selectedLanguages.length,
    selectedLanguageCodes: selectedLanguages.map(({ code }) => code),
    expectedRecords,
    receivedRecords: records.length,
    completeLanguages,
    receivedByLanguage,
    missingByLanguage,
    structurallyComplete: errors.length === 0 &&
      records.length === expectedRecords &&
      completeLanguages === selectedLanguages.length,
    humanReviewRequired: true,
    publicationReady: false
  };

  return { summary, errors, reviewRows };
}

export function renderTranslationReviewCsv(rows) {
  const headers = [
    'chapter', 'verse', 'reference', 'language', 'text', 'contentOrigin',
    'workflowStatus', 'reviewStatus', 'reviewer', 'reviewedAt'
  ];
  return [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))
  ].join('\n') + '\n';
}
