export const CANONICAL_VERSE_COUNTS = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78];

const hasDevanagariLetter = (value) => [...value].some((character) => /\p{Script=Devanagari}/u.test(character) && /\p{L}/u.test(character));
const hasLatinLetter = (value) => [...value].some((character) => /\p{Script=Latin}/u.test(character) && /\p{L}/u.test(character));
const containsMarkup = (value) => /<\/?[a-z][^>]*>|&(?:nbsp|amp|lt|gt|quot|#\d+);/i.test(value);
const containsResidualVerseMarker = (value) => /[॥।]\s*[०-९0-9]+\s*[-–.]\s*[०-९0-9]+\s*[॥।]/u.test(value);
const containsSourcePreamble = (value) => /^ॐ\s*श्रीपरमात्मने\s*नमः|^अथ\s+.*?(?:अ|ऽ)ध्यायः/u.test(value.trim());
const startsWithSpeakerLabel = (value) => {
  const withoutPagePreamble = value.trim()
    .replace(/^ॐ\s*श्रीपरमात्मने\s*नमः\s*/u, '')
    .replace(/^अथ\s+.*?(?:अ|ऽ)ध्यायः\s*/u, '');
  return /^(?:श्रीभगवानुवाच|धृतराष्ट्र\s*उवाच|सञ्जय\s*उवाच|संजय\s*उवाच|अर्जुन\s*उवाच|भीष्म\s*उवाच)/u.test(withoutPagePreamble);
};

function normalizeForDuplicateCheck(value) {
  return value.normalize('NFC').replace(/[\s।॥|,;:·]+/gu, '');
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function auditBundle(bundle) {
  const flagsByReference = new Map();
  const errors = [];
  const seen = new Map();
  const normalizedText = new Map();
  const records = Array.isArray(bundle?.verses) ? bundle.verses : [];
  const chapters = CANONICAL_VERSE_COUNTS.map((expected, index) => ({
    chapter: index + 1, expected, received: 0, missing: 0
  }));

  for (const record of records) {
    const chapter = Number(record?.chapter);
    const verse = Number(record?.verse);
    const key = String(chapter) + '.' + String(verse);
    const flags = [];
    flagsByReference.set(key, flags);

    if (!Number.isInteger(chapter) || chapter < 1 || chapter > 18 ||
        !Number.isInteger(verse) || verse < 1 || verse > (CANONICAL_VERSE_COUNTS[chapter - 1] ?? 0)) {
      flags.push('INVALID_CANONICAL_REFERENCE');
      errors.push(key + ': invalid canonical reference');
      continue;
    }

    chapters[chapter - 1].received += 1;
    if (seen.has(key)) {
      flags.push('DUPLICATE_REFERENCE');
      errors.push(key + ': duplicate reference');
      seen.get(key).flags.push('DUPLICATE_REFERENCE');
    } else {
      seen.set(key, { flags, record });
    }

    const devanagari = String(record?.devanagari ?? '');
    const roman = String(record?.roman ?? '');
    if (!hasDevanagariLetter(devanagari)) flags.push('MISSING_DEVANAGARI_LETTER');
    if (!hasLatinLetter(roman)) flags.push('MISSING_IAST_LATIN_LETTER');
    if (devanagari && devanagari.normalize('NFC') !== devanagari) flags.push('DEVANAGARI_NOT_NFC');
    if (roman && roman.normalize('NFC') !== roman) flags.push('IAST_NOT_NFC');
    if (containsMarkup(devanagari) || containsMarkup(roman)) flags.push('HTML_OR_ENTITY_RESIDUE');
    if (containsResidualVerseMarker(devanagari)) flags.push('RESIDUAL_VERSE_MARKER');
    if (containsSourcePreamble(devanagari)) flags.push('SOURCE_PREAMBLE_RESIDUE');
    if (startsWithSpeakerLabel(devanagari)) flags.push('SPEAKER_LABEL_RESIDUE');
    if ([...devanagari].length < 8 || [...devanagari].length > 600) flags.push('UNUSUAL_DEVANAGARI_LENGTH_REVIEW');

    const normalized = normalizeForDuplicateCheck(devanagari);
    if (normalized) {
      if (normalizedText.has(normalized)) {
        flags.push('DUPLICATE_TEXT_REVIEW');
        normalizedText.get(normalized).flags.push('DUPLICATE_TEXT_REVIEW');
      } else {
        normalizedText.set(normalized, { flags, key });
      }
    }
    if (chapter === 13) flags.push('CHAPTER_13_CONCORDANCE_REVIEW');
  }

  for (const chapter of chapters) {
    const present = new Set(records
      .filter((record) => Number(record?.chapter) === chapter.chapter)
      .map((record) => Number(record?.verse)));
    for (let verse = 1; verse <= chapter.expected; verse += 1) {
      if (!present.has(verse)) chapter.missing += 1;
    }
    if (chapter.received !== chapter.expected || chapter.missing !== 0) {
      errors.push('Chapter ' + chapter.chapter + ': expected ' + chapter.expected +
        ', received ' + chapter.received + ', missing ' + chapter.missing);
    }
  }

  const reviewRows = records.map((record) => {
    const key = String(record.chapter) + '.' + String(record.verse);
    const flags = flagsByReference.get(key) ?? ['INVALID_CANONICAL_REFERENCE'];
    return {
      chapter: record.chapter,
      verse: record.verse,
      reference: key,
      devanagari: record.devanagari ?? '',
      iast: record.roman ?? '',
      automatedFlags: [...new Set(flags)].join('|'),
      independentWitness: '',
      witnessReference: '',
      variantDisposition: '',
      reviewer: '',
      reviewedAt: '',
      reviewerNotes: '',
      textReviewStatus: 'pending',
      iastReviewStatus: 'pending',
      rightsReviewStatus: 'pending',
      chapter13ConcordanceStatus: Number(record.chapter) === 13 ? 'pending' : 'not_applicable'
    };
  });

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: bundle?.source ?? null,
    edition: bundle?.edition ?? null,
    summary: {
      expectedReferences: 700,
      receivedRecords: records.length,
      uniqueReferences: seen.size,
      chapterCount: chapters.length,
      chaptersWithExactCoverage: chapters.filter((chapter) => chapter.received === chapter.expected && chapter.missing === 0).length,
      rowsWithAutomatedFlags: reviewRows.filter((row) => row.automatedFlags).length,
      rowsAwaitingTextReview: reviewRows.length,
      rowsAwaitingIASTReview: reviewRows.length,
      chapter13RowsAwaitingConcordance: reviewRows.filter((row) => row.chapter === 13).length,
      editorialApprovalsGranted: 0,
      publicationReady: false
    },
    chapters,
    errors,
    limitations: [
      'Automated checks assess structure and obvious formatting anomalies only.',
      'No automated check establishes Sanskrit textual correctness or edition fidelity.',
      'Generated IAST is mechanical and requires Sanskrit reviewer confirmation.',
      'Independent-witness comparison and variant disposition are human editorial tasks.',
      'Chapter 13 numbering/concordance remains pending and must not be silently altered.',
      'Rights approval is separate from text review and remains pending.'
    ],
    reviewRows
  };
}

export function renderReviewCsv(reviewRows) {
  const headers = [
    'chapter', 'verse', 'reference', 'devanagari', 'iast', 'automatedFlags',
    'independentWitness', 'witnessReference', 'variantDisposition', 'reviewer',
    'reviewedAt', 'reviewerNotes', 'textReviewStatus', 'iastReviewStatus',
    'rightsReviewStatus', 'chapter13ConcordanceStatus'
  ];
  return [headers.join(','), ...reviewRows.map((row) =>
    headers.map((header) => csvCell(row[header])).join(',')
  )].join('\n') + '\n';
}
