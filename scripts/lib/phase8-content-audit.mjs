import { createHash } from "node:crypto";
import {
  CANONICAL_VERSE_COUNTS,
  auditBundle as auditSanskritBundle,
} from "./sanskrit-audit.mjs";
import { auditTranslationBundle } from "./translation-draft-audit.mjs";
import { validateExplanationBatch } from "./verse-explanation-generator.mjs";
import { compareWitnessBundles } from "./witness-compare.mjs";
import { validateWordMeaningBatch } from "./word-meaning-draft-generator.mjs";

export const PHASE8_EXPECTED_LOCALES = ["en", "hi", "te"];
export const PHASE8_KNOWN_GAPS = [
  {
    collection: "wordMeanings",
    language: "te",
    chapter: 15,
    verse: 13,
    reason:
      "Intentionally withheld; existing editorial guidance says not to invent a replacement gloss.",
  },
];

const LOCALE_SCRIPT = {
  en: /\p{Script=Latin}/u,
  hi: /\p{Script=Devanagari}/u,
  te: /\p{Script=Telugu}/u,
};
const EXPECTED_REFERENCES = new Set(
  CANONICAL_VERSE_COUNTS.flatMap((count, chapterIndex) =>
    Array.from(
      { length: count },
      (_, verseIndex) => `${chapterIndex + 1}:${verseIndex + 1}`,
    ),
  ),
);
const REQUIRED_EXPLANATION_FIELDS = [
  "simpleExplanation",
  "keyTeaching",
  "practicalApplication",
  "context",
];
const SOURCE_METADATA_FIELDS = [
  "editionTitle",
  "sourceUrl",
  "sourceRevision",
  "sourceLicense",
  "sourceAttribution",
  "rightsReviewStatus",
];
const WITNESS_METADATA_FIELDS = [
  "slug",
  "title",
  "publisher",
  "editionStatement",
  "sourceRevision",
  "textualBasis",
  "numberingConvention",
  "licenseOrPermission",
  "rightsEvidence",
  "accessedAt",
];

function referenceKey(record) {
  return `${Number(record?.chapter)}:${Number(record?.verse)}`;
}

function referenceLabel(key) {
  return key.replace(":", ".");
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttpsUrl(value) {
  try {
    return new URL(String(value ?? "")).protocol === "https:";
  } catch {
    return false;
  }
}

function countBy(records, valueOf) {
  return records.reduce((counts, record) => {
    const key = String(valueOf(record) ?? "unset");
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function inspectLocaleMetadata(bundle) {
  const declared = Array.isArray(bundle?.languages) ? bundle.languages : [];
  const codes = declared.map((language) => String(language?.code ?? "unset"));
  const seen = new Set();
  const duplicates = new Set();
  for (const code of codes) {
    if (seen.has(code)) duplicates.add(code);
    seen.add(code);
  }
  const missingExpected = PHASE8_EXPECTED_LOCALES.filter(
    (code) => !seen.has(code),
  );
  const unexpected = [...seen]
    .filter((code) => !PHASE8_EXPECTED_LOCALES.includes(code))
    .sort();
  return {
    declaredLanguages: codes,
    missingExpectedLanguages: missingExpected,
    duplicateLanguages: [...duplicates].sort(),
    unexpectedLanguages: unexpected,
    complete:
      missingExpected.length === 0 &&
      duplicates.size === 0 &&
      unexpected.length === 0,
  };
}

function inspectBundleMetadata(
  bundle,
  { collection, contentType, methodField, method },
) {
  const errors = [];
  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    return {
      errors: [`${collection} bundle must be a JSON object.`],
      sourceRightsReviewStatus: "unset",
    };
  }
  if (bundle.schemaVersion !== 1)
    errors.push(`${collection} schemaVersion must be 1.`);
  if (contentType && bundle.contentType !== contentType) {
    errors.push(`${collection} contentType must be ${contentType}.`);
  }
  if (methodField && method && bundle[methodField] !== method) {
    errors.push(`${collection} ${methodField} must be ${method}.`);
  }

  const source = bundle.source;
  for (const field of SOURCE_METADATA_FIELDS) {
    if (!isNonEmptyString(source?.[field]))
      errors.push(`${collection} source.${field} is missing.`);
  }
  if (isNonEmptyString(source?.sourceUrl) && !isHttpsUrl(source.sourceUrl)) {
    errors.push(`${collection} source.sourceUrl must use HTTPS.`);
  }
  if (
    source?.rightsReviewStatus != null &&
    !["pending", "approved", "blocked"].includes(source.rightsReviewStatus)
  ) {
    errors.push(
      `${collection} source.rightsReviewStatus must be pending, approved, or blocked.`,
    );
  }
  if (typeof bundle.sourceBundleSha256 !== "string") {
    errors.push(`${collection} sourceBundleSha256 is missing.`);
  } else if (!/^[a-f0-9]{64}$/i.test(bundle.sourceBundleSha256)) {
    errors.push(
      `${collection} sourceBundleSha256 must be a 64-character hexadecimal SHA-256 claim.`,
    );
  }
  if (
    !isNonEmptyString(bundle.generatedAt) ||
    !Number.isFinite(Date.parse(bundle.generatedAt))
  ) {
    errors.push(`${collection} generatedAt is missing or invalid.`);
  }

  return {
    errors,
    sourceRightsReviewStatus: source?.rightsReviewStatus ?? "unset",
    sourceBundleSha256: bundle.sourceBundleSha256 ?? null,
    localeMetadata: inspectLocaleMetadata(bundle),
  };
}

function inspectDraftRecordMetadata(record, expectedContentOrigin) {
  const sourceReference = isNonEmptyString(record?.sourceReference)
    ? record.sourceReference
    : null;
  const canonicalReference = referenceLabel(referenceKey(record));
  return {
    unsafeDraftMetadata:
      record?.workflowStatus !== "draft" ||
      record?.reviewStatus !== "pending" ||
      record?.isAiAssisted !== true ||
      record?.reviewer != null ||
      record?.reviewedAt != null,
    wrongContentOrigin: record?.contentOrigin !== expectedContentOrigin,
    missingSanskrit: !isNonEmptyString(record?.sourceSanskrit),
    missingIAST: !isNonEmptyString(record?.sourceIast),
    missingSourceReference: sourceReference == null,
    mismatchedSourceReference:
      sourceReference != null && sourceReference !== canonicalReference,
    missingGenerationMetadata:
      !isNonEmptyString(record?.generationModel) ||
      !isNonEmptyString(record?.promptVersion),
  };
}

function inspectRecords({
  collection,
  records,
  languages = PHASE8_EXPECTED_LOCALES,
  textForRecord,
  expectedContentOrigin,
  knownGaps = [],
}) {
  const safeRecords = Array.isArray(records) ? records : [];
  const perLanguage = {};
  const unexpectedLanguages = new Set();

  for (const language of languages) {
    const selected = safeRecords.filter(
      (record) => record?.language === language,
    );
    const seen = new Set();
    const duplicates = new Set();
    const outOfRange = new Set();
    const emptyText = [];
    let wrongScript = 0;
    let unsafeDraftRecords = 0;
    let wrongContentOrigin = 0;
    let missingEmbeddedSanskrit = 0;
    let missingEmbeddedIAST = 0;
    let missingSourceReference = 0;
    let mismatchedSourceReference = 0;
    let missingGenerationMetadata = 0;

    for (const record of selected) {
      const key = referenceKey(record);
      if (seen.has(key)) duplicates.add(key);
      seen.add(key);
      if (!EXPECTED_REFERENCES.has(key)) outOfRange.add(key);

      const candidateText = textForRecord(record);
      const text = typeof candidateText === "string" ? candidateText : "";
      if (!text.trim()) emptyText.push(key);
      if (!LOCALE_SCRIPT[language]?.test(text)) wrongScript += 1;

      const metadata = inspectDraftRecordMetadata(
        record,
        expectedContentOrigin,
      );
      if (metadata.unsafeDraftMetadata) unsafeDraftRecords += 1;
      if (metadata.wrongContentOrigin) wrongContentOrigin += 1;
      if (metadata.missingSanskrit) missingEmbeddedSanskrit += 1;
      if (metadata.missingIAST) missingEmbeddedIAST += 1;
      if (metadata.missingSourceReference) missingSourceReference += 1;
      if (metadata.mismatchedSourceReference) mismatchedSourceReference += 1;
      if (metadata.missingGenerationMetadata) missingGenerationMetadata += 1;
    }

    const missing = [...EXPECTED_REFERENCES].filter((key) => !seen.has(key));
    const knownMissing = missing.filter((key) =>
      knownGaps.some(
        (gap) =>
          gap.language === language && `${gap.chapter}:${gap.verse}` === key,
      ),
    );
    const unexplainedMissing = missing.filter(
      (key) => !knownMissing.includes(key),
    );
    const structurallyComplete =
      unexplainedMissing.length === 0 &&
      duplicates.size === 0 &&
      outOfRange.size === 0 &&
      emptyText.length === 0 &&
      wrongScript === 0 &&
      unsafeDraftRecords === 0 &&
      wrongContentOrigin === 0 &&
      missingEmbeddedSanskrit === 0 &&
      missingEmbeddedIAST === 0 &&
      missingSourceReference === 0 &&
      mismatchedSourceReference === 0 &&
      missingGenerationMetadata === 0;

    perLanguage[language] = {
      records: selected.length,
      uniqueReferences: seen.size,
      missingReferences: missing,
      knownGaps: knownMissing,
      unexplainedMissingReferences: unexplainedMissing,
      duplicateReferences: [...duplicates],
      outOfRangeReferences: [...outOfRange],
      blankContentRecords: emptyText.length,
      recordsWithoutExpectedScript: wrongScript,
      recordsWithUnsafeDraftMetadata: unsafeDraftRecords,
      recordsWithUnexpectedContentOrigin: wrongContentOrigin,
      recordsMissingEmbeddedSanskrit: missingEmbeddedSanskrit,
      recordsMissingEmbeddedIAST: missingEmbeddedIAST,
      recordsMissingSourceReference: missingSourceReference,
      recordsWithMismatchedSourceReference: mismatchedSourceReference,
      recordsMissingGenerationMetadata: missingGenerationMetadata,
      referenceCoverageComplete: missing.length === 0,
      structurallyComplete,
    };
  }

  for (const record of safeRecords) {
    if (!languages.includes(record?.language)) {
      unexpectedLanguages.add(String(record?.language ?? "unset"));
    }
  }

  return {
    collection,
    totalRecords: safeRecords.length,
    languages: perLanguage,
    unexpectedLanguages: [...unexpectedLanguages].sort(),
    workflowStatuses: countBy(safeRecords, (record) => record?.workflowStatus),
    reviewStatuses: countBy(safeRecords, (record) => record?.reviewStatus),
    aiAssistedCounts: countBy(safeRecords, (record) => record?.isAiAssisted),
    structurallyComplete:
      languages.length > 0 &&
      Object.values(perLanguage).every(
        (language) => language.structurallyComplete,
      ) &&
      unexpectedLanguages.size === 0,
  };
}

function compareEmbeddedSource(records, sourceBundle) {
  const supplied = Boolean(sourceBundle);
  const sourceVerses = Array.isArray(sourceBundle?.verses)
    ? sourceBundle.verses
    : [];
  if (sourceVerses.length === 0) {
    return {
      sourceBundleSupplied: supplied,
      comparisonAvailable: false,
      comparedRecords: 0,
      mismatchingRecords: null,
      missingSourceRecords: null,
    };
  }
  const sourceByReference = new Map(
    sourceVerses.map((verse) => [referenceKey(verse), verse]),
  );
  let comparedRecords = 0;
  let mismatchingRecords = 0;
  let missingSourceRecords = 0;
  for (const record of Array.isArray(records) ? records : []) {
    const source = sourceByReference.get(referenceKey(record));
    if (!source) {
      missingSourceRecords += 1;
      continue;
    }
    comparedRecords += 1;
    if (
      record?.sourceSanskrit !== source.devanagari ||
      record?.sourceIast !== source.roman
    ) {
      mismatchingRecords += 1;
    }
  }
  return {
    sourceBundleSupplied: supplied,
    comparisonAvailable: true,
    comparedRecords,
    mismatchingRecords,
    missingSourceRecords,
  };
}

function inspectCrossLocaleSourceSnapshots(records) {
  const byReference = new Map();
  for (const record of Array.isArray(records) ? records : []) {
    const key = referenceKey(record);
    const snapshots = byReference.get(key) ?? [];
    snapshots.push({
      language: String(record?.language ?? "unset"),
      sourceSanskrit: record?.sourceSanskrit ?? null,
      sourceIast: record?.sourceIast ?? null,
    });
    byReference.set(key, snapshots);
  }
  const mismatchingReferences = [];
  let comparedReferences = 0;
  for (const [key, snapshots] of byReference) {
    const languageSnapshots = new Map();
    for (const snapshot of snapshots)
      languageSnapshots.set(snapshot.language, snapshot);
    if (
      PHASE8_EXPECTED_LOCALES.every((language) =>
        languageSnapshots.has(language),
      )
    )
      comparedReferences += 1;
    if (
      new Set(snapshots.map((item) => item.sourceSanskrit)).size > 1 ||
      new Set(snapshots.map((item) => item.sourceIast)).size > 1
    ) {
      mismatchingReferences.push(key);
    }
  }
  return {
    comparedReferences,
    mismatchingReferences,
    mismatchCount: mismatchingReferences.length,
  };
}

function hasCleanSourceComparison(comparison, recordCount) {
  return (
    !comparison.comparisonAvailable ||
    (comparison.comparedRecords === recordCount &&
      comparison.mismatchingRecords === 0 &&
      comparison.missingSourceRecords === 0)
  );
}

function inspectTranslations(bundle, sourceBundle) {
  const records = Array.isArray(bundle?.records) ? bundle.records : [];
  const metadata = inspectBundleMetadata(bundle, {
    collection: "translations",
    methodField: "translationMethod",
    method: "original_ai_assisted_draft",
  });
  const coverage = inspectRecords({
    collection: "translations",
    records,
    textForRecord: (record) =>
      typeof record?.text === "string" ? record.text : "",
    expectedContentOrigin: "original_ai_assisted_draft",
  });
  let generatorAudit;
  try {
    generatorAudit = auditTranslationBundle(bundle);
  } catch (error) {
    generatorAudit = {
      summary: {
        structurallyComplete: false,
        expectedRecords: null,
        receivedRecords: records.length,
        completeLanguages: 0,
      },
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }
  const embeddedSourceComparison = compareEmbeddedSource(records, sourceBundle);
  const crossLocaleSourceSnapshots = inspectCrossLocaleSourceSnapshots(records);
  const localeMetadata = metadata.localeMetadata;
  const structurallyComplete =
    coverage.structurallyComplete &&
    generatorAudit.summary.structurallyComplete &&
    localeMetadata?.complete === true &&
    metadata.errors.length === 0 &&
    hasCleanSourceComparison(embeddedSourceComparison, records.length) &&
    crossLocaleSourceSnapshots.mismatchCount === 0;
  return {
    ...coverage,
    structurallyComplete,
    sourceRightsReviewStatus: metadata.sourceRightsReviewStatus,
    sourceBundleSha256: metadata.sourceBundleSha256,
    metadataErrors: metadata.errors,
    localeMetadata,
    embeddedSourceComparison,
    crossLocaleSourceSnapshots,
    generatorAudit: {
      structurallyComplete: generatorAudit.summary.structurallyComplete,
      expectedRecords: generatorAudit.summary.expectedRecords,
      receivedRecords: generatorAudit.summary.receivedRecords,
      completeLanguages: generatorAudit.summary.completeLanguages,
      errors: generatorAudit.errors,
    },
  };
}

function inspectExplanations(bundle, sourceBundle) {
  const records = Array.isArray(bundle?.records) ? bundle.records : [];
  const metadata = inspectBundleMetadata(bundle, {
    collection: "simpleExplanations",
    contentType: "verse_explanations",
    methodField: "generationMethod",
    method: "original_ai_assisted_simple_explanation",
  });
  const coverage = inspectRecords({
    collection: "simpleExplanations",
    records,
    textForRecord: (record) =>
      REQUIRED_EXPLANATION_FIELDS.map((field) =>
        typeof record?.[field] === "string" ? record[field] : "",
      ).join(" "),
    expectedContentOrigin: "original_ai_assisted_simple_explanation",
  });
  const expectedVerses = CANONICAL_VERSE_COUNTS.flatMap((count, chapterIndex) =>
    Array.from({ length: count }, (_, verseIndex) => ({
      chapter: chapterIndex + 1,
      verse: verseIndex + 1,
    })),
  );
  const validation = {};
  for (const language of PHASE8_EXPECTED_LOCALES) {
    const selected = records.filter((record) => record?.language === language);
    try {
      const normalized = validateExplanationBatch(language, expectedVerses, {
        verses: selected,
      });
      const keyed = new Map(
        selected.map((record) => [referenceKey(record), record]),
      );
      const flattenedTextMismatches = normalized.filter(
        (record) => keyed.get(referenceKey(record))?.text !== record.text,
      ).length;
      validation[language] = {
        passed: true,
        validatedRecords: normalized.length,
        flattenedTextMismatches,
      };
    } catch (error) {
      validation[language] = {
        passed: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  const embeddedSourceComparison = compareEmbeddedSource(records, sourceBundle);
  const crossLocaleSourceSnapshots = inspectCrossLocaleSourceSnapshots(records);
  const fieldValidationPassed = Object.values(validation).every(
    (result) => result.passed && result.flattenedTextMismatches === 0,
  );
  return {
    ...coverage,
    structurallyComplete:
      coverage.structurallyComplete &&
      fieldValidationPassed &&
      metadata.localeMetadata?.complete === true &&
      metadata.errors.length === 0 &&
      hasCleanSourceComparison(embeddedSourceComparison, records.length) &&
      crossLocaleSourceSnapshots.mismatchCount === 0,
    sourceRightsReviewStatus: metadata.sourceRightsReviewStatus,
    sourceBundleSha256: metadata.sourceBundleSha256,
    metadataErrors: metadata.errors,
    localeMetadata: metadata.localeMetadata,
    embeddedSourceComparison,
    crossLocaleSourceSnapshots,
    fieldValidation: validation,
  };
}

function inspectWordMeanings(bundles, sourceBundle) {
  const languages = {};
  const allRecords = [];
  let totalRecords = 0;
  let allStructurallyComplete = true;
  const metadataErrors = {};
  const sourceRightsReviewStatus = {};
  const sourceBundleSha256 = {};
  const embeddedSourceComparison = {};
  const crossLocaleSourceSnapshots = {
    comparedReferences: 0,
    mismatchingReferences: [],
    mismatchCount: 0,
  };
  let sourceComparisons = 0;

  for (const language of PHASE8_EXPECTED_LOCALES) {
    const bundle = bundles?.[language] ?? null;
    const records = Array.isArray(bundle?.records) ? bundle.records : [];
    allRecords.push(...records);
    totalRecords += records.length;
    const metadata = inspectBundleMetadata(bundle, {
      collection: `wordMeanings.${language}`,
      contentType: "word_meanings",
      methodField: "generationMethod",
      method: "original_ai_assisted_sanskrit_gloss",
    });
    const coverage = inspectRecords({
      collection: `wordMeanings.${language}`,
      records,
      languages: [language],
      textForRecord: (record) =>
        Array.isArray(record?.items)
          ? record.items
              .map((item) =>
                typeof item?.localizedMeaning === "string"
                  ? item.localizedMeaning
                  : "",
              )
              .join(" ")
          : "",
      expectedContentOrigin: "original_ai_assisted_sanskrit_gloss",
      knownGaps: PHASE8_KNOWN_GAPS,
    });
    const perLanguage = coverage.languages[language];
    let tokenAlignmentFailures = 0;
    for (const record of records) {
      try {
        validateWordMeaningBatch(
          language,
          [
            {
              chapter: record?.chapter,
              verse: record?.verse,
              devanagari: record?.sourceSanskrit,
              roman: record?.sourceIast,
            },
          ],
          {
            verses: [
              {
                chapter: record?.chapter,
                verse: record?.verse,
                words: (Array.isArray(record?.items) ? record.items : []).map(
                  (item) => ({
                    word: item?.sanskritWord,
                    transliteration: item?.transliteration,
                    meaning: item?.localizedMeaning,
                    grammaticalNotes: item?.grammaticalNotes,
                    contextualNotes: item?.contextualNotes,
                  }),
                ),
              },
            ],
          },
        );
      } catch {
        tokenAlignmentFailures += 1;
      }
    }
    const sourceComparison = compareEmbeddedSource(records, sourceBundle);
    const sourceCheckFailed =
      sourceComparison.comparisonAvailable &&
      !hasCleanSourceComparison(sourceComparison, records.length);
    const localeMetadata = metadata.localeMetadata;
    const perLanguageStructurallyComplete =
      coverage.structurallyComplete &&
      tokenAlignmentFailures === 0 &&
      !sourceCheckFailed &&
      localeMetadata?.complete === true &&
      metadata.errors.length === 0;
    perLanguage.tokenAlignmentFailuresAgainstEmbeddedSource =
      tokenAlignmentFailures;
    perLanguage.structurallyComplete = perLanguageStructurallyComplete;
    embeddedSourceComparison[language] = sourceComparison;
    metadataErrors[language] = metadata.errors;
    sourceRightsReviewStatus[language] = metadata.sourceRightsReviewStatus;
    sourceBundleSha256[language] = metadata.sourceBundleSha256;
    sourceComparisons += sourceComparison.comparedRecords;
    allStructurallyComplete &&= perLanguageStructurallyComplete;
    languages[language] = {
      ...perLanguage,
      collection: `wordMeanings.${language}`,
      tokenAlignmentFailuresAgainstEmbeddedSource: tokenAlignmentFailures,
      sourceRightsReviewStatus: metadata.sourceRightsReviewStatus,
      sourceBundleSha256: metadata.sourceBundleSha256,
      metadataErrors: metadata.errors,
      localeMetadata,
      embeddedSourceComparison: sourceComparison,
    };
  }

  const snapshots = inspectCrossLocaleSourceSnapshots(allRecords);
  crossLocaleSourceSnapshots.comparedReferences = snapshots.comparedReferences;
  crossLocaleSourceSnapshots.mismatchingReferences =
    snapshots.mismatchingReferences;
  crossLocaleSourceSnapshots.mismatchCount = snapshots.mismatchCount;
  if (snapshots.mismatchCount > 0) {
    allStructurallyComplete = false;
    for (const language of PHASE8_EXPECTED_LOCALES) {
      languages[language].structurallyComplete = false;
      languages[language].crossLocaleSourceMismatchCount =
        snapshots.mismatchCount;
    }
  }

  return {
    collection: "wordMeanings",
    totalRecords,
    languages,
    structurallyComplete: allStructurallyComplete,
    metadataErrors,
    sourceRightsReviewStatus,
    sourceBundleSha256,
    embeddedSourceComparison,
    sourceComparisons,
    crossLocaleSourceSnapshots,
    sourceComparisonStatus: sourceBundle?.verses?.length
      ? "compared_to_supplied_sanskrit_bundle"
      : "embedded_source_only_not_independently_verified",
  };
}

function inspectDailyQuotes(bundle, sourceBundle) {
  const records = Array.isArray(bundle?.records) ? bundle.records : [];
  const metadata = inspectBundleMetadata(bundle, {
    collection: "dailyQuoteDrafts",
    contentType: "daily_quote_drafts",
    methodField: "generationMethod",
    method: "curated_from_existing_ai_assisted_verse_explanation_drafts",
  });
  const perLanguage = {};
  const unexpectedLanguages = [
    ...new Set(
      records
        .filter((record) => !PHASE8_EXPECTED_LOCALES.includes(record?.language))
        .map((record) => String(record?.language ?? "unset")),
    ),
  ].sort();
  for (const language of PHASE8_EXPECTED_LOCALES) {
    const selected = records.filter((record) => record?.language === language);
    const seenDays = new Set();
    const seenReferences = new Set();
    let invalidOrDuplicateDays = 0;
    let invalidReferences = 0;
    let duplicateReferences = 0;
    let emptyText = 0;
    let wrongScript = 0;
    let unsafeDraftRecords = 0;
    let unexpectedContentOrigin = 0;
    let missingSourceSanskrit = 0;
    let missingSourceIAST = 0;
    let missingSourceReference = 0;
    let mismatchedSourceReference = 0;
    let missingGenerationMetadata = 0;
    for (const record of selected) {
      if (
        !Number.isInteger(record?.dayIndex) ||
        record.dayIndex < 1 ||
        record.dayIndex > 365 ||
        seenDays.has(record.dayIndex)
      ) {
        invalidOrDuplicateDays += 1;
      }
      seenDays.add(record?.dayIndex);
      const reference = referenceKey(record);
      if (!EXPECTED_REFERENCES.has(reference)) invalidReferences += 1;
      if (seenReferences.has(reference)) duplicateReferences += 1;
      seenReferences.add(reference);
      const quote = typeof record?.quote === "string" ? record.quote : "";
      const reflection =
        typeof record?.reflection === "string" ? record.reflection : "";
      if (!quote.trim() || !reflection.trim()) emptyText += 1;
      if (
        !LOCALE_SCRIPT[language]?.test(quote) ||
        !LOCALE_SCRIPT[language]?.test(reflection)
      )
        wrongScript += 1;
      const trace = inspectDraftRecordMetadata(
        record,
        "original_ai_assisted_reflection_derived_from_explanation_draft",
      );
      if (trace.unsafeDraftMetadata) unsafeDraftRecords += 1;
      if (trace.wrongContentOrigin) unexpectedContentOrigin += 1;
      if (trace.missingSanskrit) missingSourceSanskrit += 1;
      if (trace.missingIAST) missingSourceIAST += 1;
      if (trace.missingSourceReference) missingSourceReference += 1;
      if (trace.mismatchedSourceReference) mismatchedSourceReference += 1;
      if (trace.missingGenerationMetadata) missingGenerationMetadata += 1;
    }
    const missingDays = Array.from(
      { length: 365 },
      (_, index) => index + 1,
    ).filter((day) => !seenDays.has(day));
    const sourceComparison = compareEmbeddedSource(selected, sourceBundle);
    perLanguage[language] = {
      records: selected.length,
      uniqueDayIndexes: seenDays.size,
      missingDayIndexes: missingDays,
      invalidOrDuplicateDayIndexes: invalidOrDuplicateDays,
      uniqueVerseReferences: seenReferences.size,
      invalidReferences,
      duplicateVerseReferences: duplicateReferences,
      blankQuoteOrReflection: emptyText,
      recordsWithoutExpectedScript: wrongScript,
      recordsWithUnsafeDraftMetadata: unsafeDraftRecords,
      recordsWithUnexpectedContentOrigin: unexpectedContentOrigin,
      recordsMissingEmbeddedSanskrit: missingSourceSanskrit,
      recordsMissingEmbeddedIAST: missingSourceIAST,
      recordsMissingSourceReference: missingSourceReference,
      recordsWithMismatchedSourceReference: mismatchedSourceReference,
      recordsMissingGenerationMetadata: missingGenerationMetadata,
      embeddedSourceComparison: sourceComparison,
      structurallyComplete:
        selected.length === 365 &&
        seenDays.size === 365 &&
        missingDays.length === 0 &&
        invalidOrDuplicateDays === 0 &&
        invalidReferences === 0 &&
        duplicateReferences === 0 &&
        emptyText === 0 &&
        wrongScript === 0 &&
        unsafeDraftRecords === 0 &&
        unexpectedContentOrigin === 0 &&
        missingSourceSanskrit === 0 &&
        missingSourceIAST === 0 &&
        missingSourceReference === 0 &&
        mismatchedSourceReference === 0 &&
        missingGenerationMetadata === 0 &&
        hasCleanSourceComparison(sourceComparison, selected.length),
    };
  }
  const localeMetadata = metadata.localeMetadata;
  const crossLocaleSourceSnapshots = inspectCrossLocaleSourceSnapshots(records);
  const selectionErrors = [];
  if (bundle?.selection?.days !== 365)
    selectionErrors.push("dailyQuoteDrafts selection.days must be 365.");
  if (bundle?.selection?.uniqueVerseReferences !== 365) {
    selectionErrors.push(
      "dailyQuoteDrafts selection.uniqueVerseReferences must be 365.",
    );
  }
  if (!isNonEmptyString(bundle?.editorialNotice))
    selectionErrors.push("dailyQuoteDrafts editorialNotice is required.");
  return {
    collection: "dailyQuoteDrafts",
    totalRecords: records.length,
    languages: perLanguage,
    sourceRightsReviewStatus: metadata.sourceRightsReviewStatus,
    sourceBundleSha256: metadata.sourceBundleSha256,
    metadataErrors: [...metadata.errors, ...selectionErrors],
    localeMetadata,
    unexpectedLanguages,
    crossLocaleSourceSnapshots,
    structurallyComplete:
      Object.keys(perLanguage).length === PHASE8_EXPECTED_LOCALES.length &&
      Object.values(perLanguage).every(
        (language) => language.structurallyComplete,
      ) &&
      unexpectedLanguages.length === 0 &&
      localeMetadata?.complete === true &&
      metadata.errors.length === 0 &&
      selectionErrors.length === 0 &&
      crossLocaleSourceSnapshots.mismatchCount === 0,
  };
}

function inspectManifest(manifest) {
  const errors = [];
  const total = CANONICAL_VERSE_COUNTS.reduce((sum, count) => sum + count, 0);
  const source = manifest?.source;
  if (manifest?.schemaVersion !== 1)
    errors.push("Pinned source revision manifest schemaVersion must be 1.");
  if (total !== 700)
    errors.push(`Canonical chapter counts total ${total}, not 700.`);
  if (!manifest || !Array.isArray(manifest.canonicalVerseCounts)) {
    errors.push(
      "Pinned source revision manifest is missing canonicalVerseCounts.",
    );
  } else if (
    manifest.canonicalVerseCounts.length !== CANONICAL_VERSE_COUNTS.length ||
    manifest.canonicalVerseCounts.some(
      (count, index) => count !== CANONICAL_VERSE_COUNTS[index],
    )
  ) {
    errors.push(
      "Pinned source revision manifest chapter counts do not match the canonical profile.",
    );
  }
  for (const field of ["title", "license", "attribution"]) {
    if (!isNonEmptyString(source?.[field]))
      errors.push(`Pinned source manifest source.${field} is missing.`);
  }
  if (!Number.isInteger(source?.rootRevision) || source.rootRevision < 1) {
    errors.push(
      "Pinned source manifest rootRevision must be a positive integer.",
    );
  }
  if (!isHttpsUrl(source?.url))
    errors.push("Pinned source manifest source.url must use HTTPS.");
  if (!isHttpsUrl(source?.licenseUrl))
    errors.push("Pinned source manifest source.licenseUrl must use HTTPS.");
  if (isNonEmptyString(source?.url)) {
    try {
      const parsedSourceURL = new URL(source.url);
      const isWikisourcePage =
        (parsedSourceURL.pathname.startsWith("/wiki/") &&
          parsedSourceURL.pathname.length > "/wiki/".length) ||
        (parsedSourceURL.pathname === "/w/index.php" &&
          isNonEmptyString(parsedSourceURL.searchParams.get("title")));
      if (
        parsedSourceURL.hostname !== "sa.wikisource.org" ||
        !isWikisourcePage
      ) {
        errors.push(
          "Pinned source manifest URL must identify a Sanskrit Wikisource page.",
        );
      }
    } catch {
      // The HTTPS validation above already reports malformed URLs.
    }
  }

  const chapters = Array.isArray(manifest?.chapters) ? manifest.chapters : [];
  if (chapters.length !== 18)
    errors.push(
      "Pinned source revision manifest must contain exactly 18 chapter revisions.",
    );
  const chapterNumbers = chapters.map((chapter) => chapter?.chapter);
  const revisions = chapters.map((chapter) => chapter?.revision);
  const pageTitles = chapters.map((chapter) =>
    String(chapter?.page ?? "").trim(),
  );
  if (
    chapterNumbers.length !== 18 ||
    chapterNumbers.some((chapter, index) => chapter !== index + 1)
  ) {
    errors.push(
      "Pinned chapter revisions must be ordered and numbered 1 through 18.",
    );
  }
  if (
    revisions.some((revision) => !Number.isInteger(revision) || revision < 1) ||
    new Set(revisions).size !== chapters.length
  ) {
    errors.push("Pinned chapter revision IDs must be positive and unique.");
  }
  if (
    Number.isInteger(source?.rootRevision) &&
    revisions.includes(source.rootRevision)
  ) {
    errors.push(
      "Pinned root revision ID must not duplicate a chapter revision ID.",
    );
  }
  if (
    pageTitles.some((page) => !page) ||
    new Set(pageTitles).size !== pageTitles.length
  ) {
    errors.push("Pinned chapter page titles must be non-empty and unique.");
  }
  if (chapters.some((chapter) => !isNonEmptyString(chapter?.title))) {
    errors.push(
      "Every pinned chapter revision must include its source chapter title.",
    );
  }

  const chapterRevisionAnchors = chapters.map((chapter) => ({
    chapter: chapter?.chapter ?? null,
    sourcePage: chapter?.page ?? null,
    sourceRevision: chapter?.revision ?? null,
    canonicalReferenceCount:
      CANONICAL_VERSE_COUNTS[(Number(chapter?.chapter) || 0) - 1] ?? 0,
  }));
  const anchorCount = chapterRevisionAnchors.reduce(
    (sum, anchor) => sum + anchor.canonicalReferenceCount,
    0,
  );
  return {
    source: source ?? null,
    errors,
    status:
      errors.length === 0
        ? "valid_pinned_chapter_anchors_pending_verse_concordance_review"
        : "invalid_pinned_manifest",
    chapterRevisionAnchors,
    anchoredReferenceCount: anchorCount,
    sourceToCanonicalMappingsHumanVerified: false,
    chapter13ConcordanceStatus: "pending",
    mappingLimit:
      "Chapter-page revision anchors are metadata only; they do not establish a verse-level source-to-canonical concordance.",
  };
}

function expectedPinnedSourceRevision(manifest) {
  const chapters = Array.isArray(manifest?.chapters) ? manifest.chapters : [];
  if (
    !Number.isInteger(manifest?.source?.rootRevision) ||
    chapters.length !== 18
  )
    return null;
  return `index:${manifest.source.rootRevision};chapters:${chapters
    .map((chapter) => `${chapter.chapter}:${chapter.revision}`)
    .join(";")}`;
}

function computeSourceFingerprintHash(bundle) {
  if (!bundle || !Array.isArray(bundle.verses)) return null;
  const fingerprint = {
    sourceUrl: bundle?.source?.url ?? "",
    sourceLicense: bundle?.source?.license ?? "",
    sourceRevision:
      bundle?.edition?.sourceRevision ?? bundle?.source?.citation ?? "",
    verses: bundle.verses,
  };
  return createHash("sha256").update(JSON.stringify(fingerprint)).digest("hex");
}

function inspectSanskritBundle(bundle, manifest) {
  if (!bundle) {
    return {
      status: "blocked_source_bundle_missing",
      summary: {
        expectedReferences: 700,
        receivedRecords: 0,
        uniqueReferences: 0,
      },
      errors: [
        "No Sanskrit source bundle was supplied; verse completeness, IAST fidelity, and source-to-canonical concordance cannot be verified.",
      ],
      rightsReviewStatus: "pending_or_unrecorded",
      sourceMetadata: null,
      sourceToCanonicalMapping: {
        status: "blocked_source_bundle_missing",
        structurallyCoveredCanonicalCoordinates: 0,
        humanVerified: false,
      },
      publicationReady: false,
    };
  }

  const metadataErrors = [];
  if (bundle.schemaVersion !== 1)
    metadataErrors.push("Sanskrit source bundle schemaVersion must be 1.");
  const sourceFields = [
    "slug",
    "title",
    "url",
    "publisher",
    "citation",
    "license",
    "licenseUrl",
    "attribution",
    "rightsEvidence",
  ];
  for (const field of sourceFields) {
    if (!isNonEmptyString(bundle?.source?.[field]))
      metadataErrors.push(`Sanskrit source bundle source.${field} is missing.`);
  }
  if (isNonEmptyString(bundle?.source?.url) && !isHttpsUrl(bundle.source.url)) {
    metadataErrors.push("Sanskrit source bundle source.url must use HTTPS.");
  }
  if (
    isNonEmptyString(bundle?.source?.licenseUrl) &&
    !isHttpsUrl(bundle.source.licenseUrl)
  ) {
    metadataErrors.push(
      "Sanskrit source bundle source.licenseUrl must use HTTPS.",
    );
  }
  const editionFields = [
    "slug",
    "title",
    "editionStatement",
    "publisher",
    "reference",
    "referenceUrl",
    "sourceRevision",
    "textualBasis",
    "numberingConvention",
    "transliterationScheme",
  ];
  for (const field of editionFields) {
    if (!isNonEmptyString(bundle?.edition?.[field]))
      metadataErrors.push(
        `Sanskrit source bundle edition.${field} is missing.`,
      );
  }
  if (bundle?.edition?.transliterationScheme !== "IAST") {
    metadataErrors.push(
      "Sanskrit source bundle edition.transliterationScheme must be IAST.",
    );
  }
  if (
    isNonEmptyString(bundle?.edition?.referenceUrl) &&
    !isHttpsUrl(bundle.edition.referenceUrl)
  ) {
    metadataErrors.push(
      "Sanskrit source bundle edition.referenceUrl must use HTTPS.",
    );
  }
  if (
    isNonEmptyString(bundle?.edition?.numberingConvention) &&
    (!bundle.edition.numberingConvention.includes("700") ||
      !bundle.edition.numberingConvention.includes("34"))
  ) {
    metadataErrors.push(
      "Sanskrit source bundle edition.numberingConvention must record the 700-reference profile and Chapter 13 count.",
    );
  }
  const expectedSourceRevision = expectedPinnedSourceRevision(manifest);
  if (
    expectedSourceRevision &&
    bundle?.edition?.sourceRevision !== expectedSourceRevision
  ) {
    metadataErrors.push(
      "Sanskrit source bundle edition.sourceRevision does not match the pinned manifest revision sequence.",
    );
  }
  if (
    expectedSourceRevision &&
    bundle?.edition?.reference !== expectedSourceRevision
  ) {
    metadataErrors.push(
      "Sanskrit source bundle edition.reference does not match the pinned manifest revision sequence.",
    );
  }
  const verificationFields = [
    "method",
    "claimedVerifier",
    "claimedVerifiedAt",
    "evidenceReference",
  ];
  for (const field of verificationFields) {
    if (!isNonEmptyString(bundle?.verification?.[field]))
      metadataErrors.push(
        `Sanskrit source bundle verification.${field} is missing.`,
      );
  }
  if (
    isNonEmptyString(bundle?.verification?.claimedVerifiedAt) &&
    !Number.isFinite(Date.parse(bundle.verification.claimedVerifiedAt))
  ) {
    metadataErrors.push(
      "Sanskrit source bundle verification.claimedVerifiedAt is invalid.",
    );
  }

  let audit;
  try {
    audit = auditSanskritBundle(bundle);
  } catch (error) {
    audit = {
      errors: [error instanceof Error ? error.message : String(error)],
      summary: {
        expectedReferences: 700,
        receivedRecords: 0,
        uniqueReferences: 0,
      },
      reviewRows: [],
    };
  }
  const reviewRows = Array.isArray(audit.reviewRows) ? audit.reviewRows : [];
  const recordsMissingDevanagari = reviewRows.filter((row) =>
    row.automatedFlags.includes("MISSING_DEVANAGARI_LETTER"),
  ).length;
  const recordsMissingIAST = reviewRows.filter((row) =>
    row.automatedFlags.includes("MISSING_IAST_LATIN_LETTER"),
  ).length;
  const structuralErrors =
    audit.errors.length > 0 ||
    metadataErrors.length > 0 ||
    recordsMissingDevanagari > 0 ||
    recordsMissingIAST > 0 ||
    audit.summary.uniqueReferences !== 700;
  const status = structuralErrors
    ? "structural_errors"
    : "structurally_audited_pending_human_review";
  return {
    status,
    summary: {
      ...audit.summary,
      recordsMissingDevanagari,
      recordsMissingIAST,
      rowsRequiringHumanReview: reviewRows.filter((row) =>
        Boolean(row.automatedFlags),
      ).length,
    },
    errors: [...metadataErrors, ...audit.errors],
    rightsReviewStatus:
      bundle?.source?.rightsReviewStatus ?? "pending_or_unrecorded",
    sourceMetadata: {
      slug: bundle?.source?.slug ?? null,
      title: bundle?.source?.title ?? null,
      url: bundle?.source?.url ?? null,
      license: bundle?.source?.license ?? null,
      attribution: bundle?.source?.attribution ?? null,
      rightsEvidence: bundle?.source?.rightsEvidence ?? null,
      editionTitle: bundle?.edition?.title ?? null,
      sourceRevision: bundle?.edition?.sourceRevision ?? null,
      claimedVerificationMethod: bundle?.verification?.method ?? null,
      claimedVerifier: bundle?.verification?.claimedVerifier ?? null,
      claimedVerifiedAt: bundle?.verification?.claimedVerifiedAt ?? null,
    },
    sourceToCanonicalMapping: {
      status: "chapter_numbering_assumption_pending_verse_concordance_review",
      structurallyCoveredCanonicalCoordinates: audit.summary.uniqueReferences,
      sourceRevisionMappingMatchesManifest: !metadataErrors.some(
        (error) =>
          error.includes("sourceRevision") ||
          error.includes("edition.reference"),
      ),
      humanVerified: false,
      chapter13ConcordanceStatus: "pending",
    },
    publicationReady: false,
  };
}

function inspectWitnessMetadata(witness) {
  const errors = [];
  for (const field of WITNESS_METADATA_FIELDS) {
    if (!isNonEmptyString(witness?.[field]))
      errors.push(`Independent witness metadata ${field} is missing.`);
  }
  if (!isHttpsUrl(witness?.sourceUrl))
    errors.push("Independent witness sourceUrl must use HTTPS.");
  if (witness?.accessedAt && !Number.isFinite(Date.parse(witness.accessedAt))) {
    errors.push("Independent witness accessedAt must be a valid timestamp.");
  }
  return errors;
}

function inspectIndependentWitness(bundle, sourceBundle) {
  if (!bundle) {
    return {
      status: "not_supplied",
      totalRecords: 0,
      uniqueReferences: 0,
      missingReferenceCount: 700,
      errors: [],
      comparison: null,
      publicationReady: false,
    };
  }
  const records = Array.isArray(bundle.verses) ? bundle.verses : [];
  if (records.length === 0) {
    return {
      status: "empty_template",
      totalRecords: 0,
      uniqueReferences: 0,
      missingReferenceCount: 700,
      errors: [],
      comparison: null,
      publicationReady: false,
    };
  }

  const seen = new Set();
  const duplicates = new Set();
  const invalidReferences = new Set();
  let recordsWithoutText = 0;
  for (const record of records) {
    const key = referenceKey(record);
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
    if (!EXPECTED_REFERENCES.has(key)) invalidReferences.add(key);
    const text = record?.devanagari ?? record?.sanskrit ?? record?.text ?? "";
    if (!isNonEmptyString(text)) recordsWithoutText += 1;
  }
  const missingReferences = [...EXPECTED_REFERENCES].filter(
    (key) => !seen.has(key),
  );
  const metadataErrors = inspectWitnessMetadata(bundle.witness);
  let comparison = null;
  if (sourceBundle) {
    try {
      comparison = compareWitnessBundles(sourceBundle, bundle);
    } catch (error) {
      comparison = {
        status: "blocked_invalid_input",
        summary: { comparedReferences: 0, publicationReady: false },
        errors: [error instanceof Error ? error.message : String(error)],
      };
    }
  }
  const errors = [
    ...metadataErrors,
    ...(duplicates.size
      ? [`Independent witness has ${duplicates.size} duplicate reference(s).`]
      : []),
    ...(invalidReferences.size
      ? [
          `Independent witness has ${invalidReferences.size} out-of-range reference(s).`,
        ]
      : []),
    ...(missingReferences.length
      ? [
          `Independent witness is missing ${missingReferences.length} canonical reference(s).`,
        ]
      : []),
    ...(recordsWithoutText
      ? [
          `Independent witness has ${recordsWithoutText} record(s) without Sanskrit text.`,
        ]
      : []),
    ...(comparison?.errors ?? []),
  ];
  const comparisonStatus =
    comparison?.status ??
    (sourceBundle ? null : "blocked_primary_source_missing");
  const status =
    errors.length > 0
      ? "structural_errors"
      : (comparisonStatus ??
        "witness_structurally_complete_pending_human_comparison");
  return {
    status,
    totalRecords: records.length,
    uniqueReferences: seen.size,
    missingReferenceCount: missingReferences.length,
    duplicateReferences: [...duplicates],
    invalidReferences: [...invalidReferences],
    recordsWithoutText,
    metadataErrors,
    errors,
    comparison: comparison
      ? {
          status: comparison.status,
          summary: comparison.summary,
          errors: comparison.errors,
        }
      : null,
    publicationReady: false,
  };
}

function inspectTimestamps(collections, asOf, sourceBundle) {
  const cutoff = Date.parse(asOf);
  const warnings = collections.flatMap(([name, bundle]) => {
    if (!bundle || typeof bundle !== "object") return [];
    if (typeof bundle.generatedAt !== "string" || !bundle.generatedAt.trim()) {
      return [
        {
          collection: name,
          generatedAt: null,
          issue: "generatedAt is missing",
        },
      ];
    }
    const generatedAt = Date.parse(bundle.generatedAt);
    if (!Number.isFinite(generatedAt)) {
      return [
        {
          collection: name,
          generatedAt: bundle.generatedAt,
          issue: "generatedAt is not a valid timestamp",
        },
      ];
    }
    return generatedAt > cutoff
      ? [
          {
            collection: name,
            generatedAt: bundle.generatedAt,
            issue: "generatedAt is later than the audit clock",
          },
        ]
      : [];
  });
  const claimedVerifiedAt = sourceBundle?.verification?.claimedVerifiedAt;
  if (
    isNonEmptyString(claimedVerifiedAt) &&
    Number.isFinite(Date.parse(claimedVerifiedAt)) &&
    Date.parse(claimedVerifiedAt) > cutoff
  ) {
    warnings.push({
      collection: "sanskritSourceBundle.verification.claimedVerifiedAt",
      generatedAt: claimedVerifiedAt,
      issue: "claimedVerifiedAt is later than the audit clock",
    });
  }
  return warnings;
}

function collectSourceHashClaims(input) {
  return [
    ["translations", input?.translations?.sourceBundleSha256],
    ["simpleExplanations", input?.explanations?.sourceBundleSha256],
    ["dailyQuoteDrafts", input?.dailyQuotes?.sourceBundleSha256],
    ...PHASE8_EXPECTED_LOCALES.map((language) => [
      `wordMeanings.${language}`,
      input?.wordMeanings?.[language]?.sourceBundleSha256,
    ]),
  ].map(([collection, claim]) => ({ collection, claim: claim ?? null }));
}

function inspectSourceBundleHashes(input, sourceBundle) {
  const claims = collectSourceHashClaims(input);
  const validClaims = claims.filter(
    (item) =>
      typeof item.claim === "string" && /^[a-f0-9]{64}$/i.test(item.claim),
  );
  const invalidClaims = claims.filter(
    (item) =>
      typeof item.claim !== "string" || !/^[a-f0-9]{64}$/i.test(item.claim),
  );
  const distinctClaims = [...new Set(validClaims.map((item) => item.claim))];
  const computedSourceBundleSha256 = computeSourceFingerprintHash(sourceBundle);
  const claimedSourceMismatch = computedSourceBundleSha256
    ? validClaims
        .filter((item) => item.claim !== computedSourceBundleSha256)
        .map((item) => item.collection)
    : null;
  return {
    claims,
    distinctClaims,
    claimsConsistent: distinctClaims.length <= 1 && invalidClaims.length === 0,
    invalidClaims: invalidClaims.map((item) => item.collection),
    computedSourceBundleSha256,
    hashesRecomputed: Boolean(computedSourceBundleSha256),
    claimsMismatchingSuppliedSource: claimedSourceMismatch,
    suppliedSourceHashMatchesClaims:
      claimedSourceMismatch == null ? null : claimedSourceMismatch.length === 0,
    verificationNote: sourceBundle
      ? "The source fingerprint is recomputed using the same fields as the draft generators; a match is provenance consistency, not textual or rights approval."
      : "Bundle hash claims cannot be checked against a source because the Sanskrit source bundle is missing.",
  };
}

export function auditPhase8Content(
  input,
  { asOf = new Date().toISOString() } = {},
) {
  if (!Number.isFinite(Date.parse(asOf)))
    throw new TypeError("asOf must be a valid date-time string.");
  const manifest = inspectManifest(input?.revisionManifest ?? null);
  const sourceBundle = input?.sanskritBundle ?? null;
  const sanskrit = inspectSanskritBundle(
    sourceBundle,
    input?.revisionManifest ?? null,
  );
  const independentWitness = inspectIndependentWitness(
    input?.independentWitness ?? null,
    sourceBundle,
  );
  const translations = input?.translations
    ? inspectTranslations(input.translations, sourceBundle)
    : null;
  const explanations = input?.explanations
    ? inspectExplanations(input.explanations, sourceBundle)
    : null;
  const wordMeanings = inspectWordMeanings(
    input?.wordMeanings ?? {},
    sourceBundle,
  );
  const dailyQuotes = input?.dailyQuotes
    ? inspectDailyQuotes(input.dailyQuotes, sourceBundle)
    : null;
  const timestampInputs = [
    ["translations", input?.translations],
    ["simpleExplanations", input?.explanations],
    ["dailyQuoteDrafts", input?.dailyQuotes],
    ...PHASE8_EXPECTED_LOCALES.map((language) => [
      `wordMeanings.${language}`,
      input?.wordMeanings?.[language],
    ]),
  ];
  const timestampWarnings = inspectTimestamps(
    timestampInputs,
    asOf,
    sourceBundle,
  );
  const sourceBundleHashes = inspectSourceBundleHashes(input, sourceBundle);
  const missingBundles = [
    ["translations", input?.translations],
    ["simpleExplanations", input?.explanations],
    ["dailyQuoteDrafts", input?.dailyQuotes],
    ...PHASE8_EXPECTED_LOCALES.map((language) => [
      `wordMeanings.${language}`,
      input?.wordMeanings?.[language],
    ]),
  ]
    .filter(([, bundle]) => !bundle)
    .map(([name]) => name);
  const missingSource = sanskrit.status === "blocked_source_bundle_missing";
  const structuralErrors =
    manifest.errors.length > 0 ||
    missingBundles.length > 0 ||
    Boolean(translations && !translations.structurallyComplete) ||
    Boolean(explanations && !explanations.structurallyComplete) ||
    !wordMeanings.structurallyComplete ||
    Boolean(dailyQuotes && !dailyQuotes.structurallyComplete) ||
    sanskrit.status === "structural_errors" ||
    independentWitness.status === "structural_errors" ||
    !sourceBundleHashes.claimsConsistent ||
    sourceBundleHashes.suppliedSourceHashMatchesClaims === false;
  const knownGaps = PHASE8_KNOWN_GAPS.map((gap) => ({
    ...gap,
    presentInAuditInput:
      wordMeanings.languages[gap.language]?.knownGaps?.includes(
        `${gap.chapter}:${gap.verse}`,
      ) ?? false,
  }));
  return {
    schemaVersion: 1,
    generatedAt: asOf,
    canonicalProfile: {
      id: "bhagavad-gita-700",
      totalReferences: CANONICAL_VERSE_COUNTS.reduce(
        (sum, count) => sum + count,
        0,
      ),
      chapterVerseCounts: [...CANONICAL_VERSE_COUNTS],
      chapter13Convention:
        "34 references; numbering variants are not silently reconciled",
    },
    status: missingSource
      ? "blocked_source_bundle_missing"
      : structuralErrors
        ? "structural_errors_found"
        : "structurally_audited_pending_human_review",
    structuralErrors,
    missingBundles,
    humanReviewRequired: true,
    publicationReady: false,
    manifest,
    sanskrit,
    independentWitness,
    translations,
    explanations,
    wordMeanings,
    dailyQuotes,
    knownGaps,
    timestampWarnings,
    sourceBundleHashes,
    limitations: [
      "Structural validation, target-script checks, revision anchors, and token alignment do not establish semantic translation accuracy or Sanskrit textual fidelity.",
      "The source bundle is absent unless explicitly supplied; when present, revision and verse-coordinate checks still do not establish a human-approved source-to-canonical concordance.",
      "A populated source bundle still requires an independent witness, human verse review, explicit Chapter 13 concordance disposition, and separate rights approval.",
      "Draft records remain excluded from publication and public search; a successful structural audit never grants review or publication status.",
    ],
  };
}
