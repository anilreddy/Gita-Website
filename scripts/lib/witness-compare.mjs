import { createHash } from 'node:crypto';

export const CANONICAL_VERSE_COUNTS = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78];

function keyOf(record) {
  return String(record.chapter) + '.' + String(record.verse);
}

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function canonicalize(value) {
  return String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();
}

function normalizePunctuation(value) {
  return canonicalize(value)
    .replace(/[।॥|]/gu, ' ')
    .replace(/[.,;:!?'"“”‘’()[\]{}\-–—]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function normalizeOrthography(value) {
  return normalizePunctuation(value)
    .replace(/ँ/gu, 'ं')
    .replace(/ऽ/gu, '')
    .replace(/़/gu, '');
}

function validateWitnessMetadata(witness) {
  const errors = [];
  const required = [
    'slug', 'title', 'publisher', 'editionStatement', 'sourceRevision',
    'textualBasis', 'numberingConvention', 'licenseOrPermission',
    'rightsEvidence', 'accessedAt'
  ];
  for (const field of required) {
    if (!String(witness?.[field] ?? '').trim()) errors.push('independent witness metadata requires ' + field);
  }
  try {
    const parsed = new URL(String(witness?.sourceUrl ?? ''));
    if (parsed.protocol !== 'https:') errors.push('independent witness sourceUrl must use HTTPS');
  } catch {
    errors.push('independent witness sourceUrl must be an absolute HTTPS URL');
  }
  if (witness?.accessedAt && Number.isNaN(Date.parse(witness.accessedAt))) {
    errors.push('independent witness accessedAt must be a valid date');
  }
  return errors;
}

function validateBundle(bundle, label) {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || !Array.isArray(bundle.verses)) {
    return { errors: [label + ' must be a JSON object with a verses array'], byReference: new Map() };
  }
  const byReference = new Map();
  for (const record of bundle.verses) {
    const chapter = Number(record?.chapter);
    const verse = Number(record?.verse);
    const key = keyOf({ chapter, verse });
    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18 ||
        !Number.isInteger(verse) || verse < 1 || verse > (CANONICAL_VERSE_COUNTS[chapter - 1] ?? 0)) {
      errors.push(label + ' has invalid reference ' + key);
      continue;
    }
    if (byReference.has(key)) {
      errors.push(label + ' has duplicate reference ' + key);
      continue;
    }
    const text = String(record?.devanagari ?? '').trim();
    if (!text) errors.push(label + ' has empty Devanagari text at ' + key);
    byReference.set(key, { chapter, verse, devanagari: text });
  }
  for (let chapter = 1; chapter <= 18; chapter += 1) {
    for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
      const key = chapter + '.' + verse;
      if (!byReference.has(key)) errors.push(label + ' is missing ' + key);
    }
  }
  if (bundle.verses.length !== 700) errors.push(label + ' must contain exactly 700 records');
  return { errors, byReference };
}

function classify(left, right) {
  const a = canonicalize(left);
  const b = canonicalize(right);
  if (a === b) return 'exact_match';
  if (normalizePunctuation(a) === normalizePunctuation(b)) return 'punctuation_or_spacing_only';
  if (normalizeOrthography(a) === normalizeOrthography(b)) return 'orthographic_variant_review';
  return 'textual_difference_review';
}

export function compareWitnessBundles(primaryBundle, witnessBundle) {
  const primary = validateBundle(primaryBundle, 'primary bundle');
  const witness = validateBundle(witnessBundle, 'independent witness');
  const errors = [...primary.errors, ...witness.errors, ...validateWitnessMetadata(witnessBundle?.witness)];
  const comparisons = [];

  if (errors.length === 0) {
    for (let chapter = 1; chapter <= 18; chapter += 1) {
      for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
        const key = chapter + '.' + verse;
        const primaryText = primary.byReference.get(key).devanagari;
        const witnessText = witness.byReference.get(key).devanagari;
        comparisons.push({
          chapter, verse, reference: key,
          primaryText, witnessText,
          classification: classify(primaryText, witnessText),
          primaryTextSHA256: sha256(primaryText),
          witnessTextSHA256: sha256(witnessText),
          reviewerDisposition: 'pending',
          reviewer: '',
          reviewedAt: '',
          notes: ''
        });
      }
    }
  }

  const counts = {
    exact_match: 0,
    punctuation_or_spacing_only: 0,
    orthographic_variant_review: 0,
    textual_difference_review: 0
  };
  for (const row of comparisons) counts[row.classification] += 1;

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    status: errors.length === 0 ? 'comparison_generated_pending_human_review' : 'blocked_invalid_input',
    primaryEdition: primaryBundle?.edition ?? null,
    witnessMetadata: witnessBundle?.witness ?? null,
    summary: {
      expectedReferences: 700,
      comparedReferences: comparisons.length,
      ...counts,
      humanDispositionsCompleted: 0,
      textVerifiedReferences: 0,
      publicationReady: false
    },
    errors,
    methodology: [
      'Comparison is keyed strictly by the website canonical chapter.verse reference.',
      'Exact match compares NFC-normalized text with whitespace collapsed.',
      'Punctuation/spacing-only classification ignores punctuation and danda variants.',
      'Orthographic classification additionally ignores selected anusvara, avagraha, and nukta distinctions; every such row still requires human review.',
      'Textual difference means the normalized strings differ; it is not an assertion that either reading is wrong.',
      'No automated classification verifies Sanskrit grammar, meaning, source independence, edition fidelity, or rights.',
      'All 700 rows remain pending human editorial disposition.'
    ],
    comparisons
  };
}

export function renderComparisonCsv(comparisons) {
  const headers = [
    'chapter', 'verse', 'reference', 'classification', 'primaryText', 'witnessText',
    'primaryTextSHA256', 'witnessTextSHA256', 'reviewerDisposition', 'reviewer',
    'reviewedAt', 'notes'
  ];
  const cell = (value) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  return [headers.join(','), ...comparisons.map((row) =>
    headers.map((header) => cell(row[header])).join(',')
  )].join('\n') + '\n';
}
