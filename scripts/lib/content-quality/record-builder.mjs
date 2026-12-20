import { CANONICAL_VERSE_COUNTS } from "../sanskrit-audit.mjs";
import { canonicalSanskritTokens } from "../word-meaning-draft-generator.mjs";
import {
  getDefaultGenerationLanguages,
  QUALITY_LANGUAGES,
} from "./languages.mjs";

export const REQUIRED_VERSE_CONTENT_TYPES = Object.freeze([
  "translation",
  "word_meaning",
  "simple_explanation",
]);

const EXPECTED_REFERENCES = CANONICAL_VERSE_COUNTS.flatMap((count, index) =>
  Array.from({ length: count }, (_, offset) => ({
    chapter: index + 1,
    verse: offset + 1,
  })),
);
const EXPECTED_REFERENCE_KEYS = new Set(
  EXPECTED_REFERENCES.map(({ chapter, verse }) => `${chapter}.${verse}`),
);

function referenceKey(chapter, verse) {
  return `${Number(chapter)}.${Number(verse)}`;
}

function languageReferenceKey(language, chapter, verse) {
  return `${language}:${referenceKey(chapter, verse)}`;
}

function sourceAttribution(bundle) {
  const source = bundle?.source ?? {};
  return {
    editionTitle: source.editionTitle ?? source.title ?? null,
    sourceUrl: source.sourceUrl ?? source.url ?? null,
    sourceRevision: source.sourceRevision ?? null,
    license: source.sourceLicense ?? source.license ?? null,
    attribution: source.sourceAttribution ?? source.attribution ?? null,
    rightsReviewStatus: source.rightsReviewStatus ?? null,
  };
}

function getExpectedContentTypes(languageCode) {
  return (
    QUALITY_LANGUAGES.find(
      ({ code }) => code === languageCode,
    )?.draftContentTypes.filter((type) =>
      REQUIRED_VERSE_CONTENT_TYPES.includes(type),
    ) ?? []
  );
}

function makeVerseRecord(
  language,
  chapter,
  verse,
  canonical,
  sourceBundleAvailable,
) {
  return {
    id: `verse:${language}:${chapter}.${verse}`,
    kind: "verse",
    chapter,
    verse,
    language,
    reference: `${chapter}.${verse}`,
    expectedContentTypes: getExpectedContentTypes(language),
    translation: null,
    wordMeanings: null,
    explanation: null,
    components: {
      translation: null,
      word_meaning: null,
      simple_explanation: null,
    },
    sourceText: canonical?.devanagari ?? null,
    sourceIast: canonical?.roman ?? null,
    sourceTextTrust: canonical?.sourceEvidenceAvailable
      ? "pinned_source_bundle"
      : canonical
        ? "source_bundle_incomplete"
        : "unavailable",
    canonicalSourcePresent: Boolean(canonical),
    sourceEvidenceAvailable: Boolean(canonical?.sourceEvidenceAvailable),
    sourceBundleAvailable,
    sourceReference: `${chapter}.${verse}`,
    sourceAttributions: [],
    sourceClaims: [],
    duplicateComponents: [],
    inputFiles: [],
  };
}

function pushUnique(values, value) {
  if (value && !values.includes(value)) values.push(value);
}

function createRecordIndex(sourceBundle) {
  const sourceByReference = new Map();
  const sourceIssues = [];
  const verses = Array.isArray(sourceBundle?.verses) ? sourceBundle.verses : [];
  for (const [index, verse] of verses.entries()) {
    const chapter = Number(verse?.chapter);
    const verseNumber = Number(verse?.verse);
    const key = referenceKey(chapter, verseNumber);
    if (!Number.isInteger(chapter) || !Number.isInteger(verseNumber)) {
      sourceIssues.push({
        code: "invalid_source_reference",
        reference: key,
        inputIndex: index,
        message: "Source record has a non-integer chapter or verse.",
      });
      continue;
    }
    if (!EXPECTED_REFERENCE_KEYS.has(key)) {
      sourceIssues.push({
        code: "out_of_range_source_reference",
        reference: key,
        inputIndex: index,
        message:
          "Source record is outside the canonical chapter and verse ranges.",
      });
      continue;
    }
    if (sourceByReference.has(key)) {
      sourceIssues.push({
        code: "duplicate_source_reference",
        reference: key,
        inputIndex: index,
        message:
          "Source bundle contains a duplicate canonical verse reference.",
      });
      continue;
    }
    const sourceEvidenceAvailable =
      typeof verse?.devanagari === "string" &&
      verse.devanagari.trim().length > 0 &&
      typeof verse?.roman === "string" &&
      verse.roman.trim().length > 0;
    if (!sourceEvidenceAvailable) {
      sourceIssues.push({
        code: "incomplete_source_text",
        reference: key,
        inputIndex: index,
        message:
          "Source record must include non-empty Devanagari and Roman source text.",
      });
    }
    sourceByReference.set(key, { ...verse, sourceEvidenceAvailable });
  }

  if (sourceBundle && sourceByReference.size !== EXPECTED_REFERENCES.length) {
    const missingCount = EXPECTED_REFERENCES.length - sourceByReference.size;
    sourceIssues.push({
      code: "incomplete_source_bundle",
      expectedReferences: EXPECTED_REFERENCES.length,
      receivedUniqueReferences: sourceByReference.size,
      missingReferences: Math.max(0, missingCount),
      message:
        "The supplied Sanskrit source bundle does not cover all canonical references.",
    });
  }
  return { sourceByReference, sourceIssues };
}

function addComponent({
  dataset,
  componentType,
  inputFile,
  language,
  expectedLanguages,
  recordsByKey,
  invalidRecords,
}) {
  const records = Array.isArray(dataset?.records) ? dataset.records : [];
  const attribution = sourceAttribution(dataset);
  for (const [index, item] of records.entries()) {
    const recordLanguage = String(item?.language ?? language ?? "");
    const chapter = Number(item?.chapter);
    const verse = Number(item?.verse);
    const reference = referenceKey(chapter, verse);
    const errors = [];
    if (!QUALITY_LANGUAGES.some((entry) => entry.code === recordLanguage)) {
      errors.push("unsupported_language");
    }
    if (!Number.isInteger(chapter) || !Number.isInteger(verse)) {
      errors.push("invalid_reference");
    } else if (
      chapter < 1 ||
      chapter > CANONICAL_VERSE_COUNTS.length ||
      verse < 1 ||
      verse > CANONICAL_VERSE_COUNTS[chapter - 1]
    ) {
      errors.push("out_of_range_reference");
    }
    if (errors.length) {
      invalidRecords.push({
        id: `invalid:${componentType}:${index}`,
        kind: "invalid_input",
        componentType,
        chapter: Number.isInteger(chapter) ? chapter : null,
        verse: Number.isInteger(verse) ? verse : null,
        language: recordLanguage || null,
        reference,
        inputFile,
        inputIndex: index,
        ingestionErrors: errors,
        sourceAttribution: attribution,
      });
      continue;
    }

    const key = languageReferenceKey(recordLanguage, chapter, verse);
    const base = recordsByKey.get(key);
    if (!base) {
      invalidRecords.push({
        id: `unexpected:${componentType}:${recordLanguage}:${reference}:${index}`,
        kind: "invalid_input",
        componentType,
        chapter,
        verse,
        language: recordLanguage,
        reference,
        inputFile,
        inputIndex: index,
        ingestionErrors: ["unexpected_language_reference"],
        sourceAttribution: attribution,
      });
      continue;
    }

    if (base.components[componentType] !== null) {
      base.duplicateComponents.push({
        componentType,
        inputFile,
        inputIndex: index,
      });
    } else {
      base.components[componentType] = item;
    }
    pushUnique(base.inputFiles, inputFile);
    if (
      !base.sourceAttributions.some(
        (value) => JSON.stringify(value) === JSON.stringify(attribution),
      )
    ) {
      base.sourceAttributions.push(attribution);
    }
    base.sourceClaims.push({
      componentType,
      inputFile,
      inputIndex: index,
      sourceReference: item?.sourceReference ?? null,
      sourceSanskrit: item?.sourceSanskrit ?? null,
      sourceIast: item?.sourceIast ?? null,
    });

    if (
      !base.sourceText &&
      typeof item?.sourceSanskrit === "string" &&
      item.sourceSanskrit.trim()
    ) {
      base.sourceText = item.sourceSanskrit;
    }
    if (
      !base.sourceIast &&
      typeof item?.sourceIast === "string" &&
      item.sourceIast.trim()
    ) {
      base.sourceIast = item.sourceIast;
    }
    if (
      item?.sourceReference != null &&
      item.sourceReference !== base.sourceReference
    ) {
      base.duplicateComponents.push({
        componentType,
        inputFile,
        inputIndex: index,
        mismatch: "source_reference",
        claimedSourceReference: String(item.sourceReference),
      });
    }
    if (componentType === "translation" && base.translation === null)
      base.translation = item;
    if (componentType === "word_meaning" && base.wordMeanings === null)
      base.wordMeanings = item;
    if (componentType === "simple_explanation" && base.explanation === null)
      base.explanation = item;
  }

  for (const languageCode of expectedLanguages) {
    if (!QUALITY_LANGUAGES.some((entry) => entry.code === languageCode)) {
      invalidRecords.push({
        id: `invalid-dataset-language:${componentType}:${languageCode}`,
        kind: "invalid_input",
        componentType,
        language: languageCode,
        ingestionErrors: ["unsupported_dataset_language"],
        sourceAttribution: attribution,
      });
    }
  }
}

export function buildQualityDataset({
  sourceBundle = null,
  translations = null,
  explanations = null,
  wordMeanings = {},
  dailyQuotes = null,
  wisdomDrafts = [],
  inputFiles = {},
} = {}) {
  const { sourceByReference, sourceIssues } = createRecordIndex(sourceBundle);
  const declaredLanguages = new Set([
    ...(translations?.languages ?? []).map((language) => language?.code),
    ...(explanations?.languages ?? []).map((language) => language?.code),
    ...Object.keys(wordMeanings ?? {}),
    ...(Array.isArray(dailyQuotes?.records)
      ? dailyQuotes.records.map((record) => record?.language)
      : []),
  ]);
  const auditedLanguages = QUALITY_LANGUAGES.filter(
    (language) =>
      language.draftContentTypes.length > 0 ||
      declaredLanguages.has(language.code),
  );
  const recordsByKey = new Map();
  for (const language of auditedLanguages) {
    for (const reference of EXPECTED_REFERENCES) {
      const source = sourceByReference.get(
        referenceKey(reference.chapter, reference.verse),
      );
      const record = makeVerseRecord(
        language.code,
        reference.chapter,
        reference.verse,
        source,
        Boolean(sourceBundle),
      );
      recordsByKey.set(
        languageReferenceKey(language.code, reference.chapter, reference.verse),
        record,
      );
    }
  }

  const invalidRecords = [];
  addComponent({
    dataset: translations,
    componentType: "translation",
    inputFile: inputFiles.translations ?? "translations",
    expectedLanguages: (translations?.languages ?? []).map((item) => item.code),
    recordsByKey,
    invalidRecords,
  });
  addComponent({
    dataset: explanations,
    componentType: "simple_explanation",
    inputFile: inputFiles.explanations ?? "explanations",
    expectedLanguages: (explanations?.languages ?? []).map((item) => item.code),
    recordsByKey,
    invalidRecords,
  });
  for (const [language, bundle] of Object.entries(wordMeanings ?? {})) {
    addComponent({
      dataset: bundle,
      componentType: "word_meaning",
      language,
      inputFile:
        inputFiles.wordMeanings?.[language] ?? `wordMeanings.${language}`,
      expectedLanguages: [language],
      recordsByKey,
      invalidRecords,
    });
  }

  const verseRecords = [...recordsByKey.values()];
  for (const record of verseRecords) {
    const items = record.wordMeanings?.items;
    if (Array.isArray(items) && record.sourceText) {
      try {
        record.canonicalTokens = canonicalSanskritTokens(record.sourceText);
      } catch {
        record.canonicalTokens = [];
      }
    } else {
      record.canonicalTokens = [];
    }
    record.sourceTextTrust = record.sourceEvidenceAvailable
      ? "pinned_source_bundle"
      : record.canonicalSourcePresent
        ? "source_bundle_incomplete"
        : record.sourceText
          ? "embedded_unverified"
          : "unavailable";
    record.referenceEvidence = record.sourceEvidenceAvailable
      ? "joined_to_supplied_source_bundle"
      : record.canonicalSourcePresent
        ? "canonical_source_record_incomplete"
        : "canonical_numbering_only_source_unverified";
  }

  const extras = [];
  const dailyRecords = Array.isArray(dailyQuotes?.records)
    ? dailyQuotes.records
    : [];
  const dailyAttribution = sourceAttribution(dailyQuotes);
  for (const [index, item] of dailyRecords.entries()) {
    const language = String(item?.language ?? "");
    const chapter = Number.isInteger(Number(item?.chapter))
      ? Number(item.chapter)
      : null;
    const verse = Number.isInteger(Number(item?.verse))
      ? Number(item.verse)
      : null;
    const reference = chapter && verse ? referenceKey(chapter, verse) : null;
    const canonical = reference ? sourceByReference.get(reference) : null;
    extras.push({
      id: `daily_quote:${language}:${String(item?.dayIndex ?? index + 1).padStart(3, "0")}:${index}`,
      kind: "daily_quote",
      language,
      chapter,
      verse,
      reference,
      dayIndex: item?.dayIndex ?? null,
      quote: item?.quote ?? "",
      reflection: item?.reflection ?? "",
      verseText: item?.verseText ?? "",
      sourceText: canonical?.devanagari ?? item?.sourceSanskrit ?? null,
      sourceIast: canonical?.roman ?? item?.sourceIast ?? null,
      canonicalSourcePresent: Boolean(canonical),
      sourceTextTrust: canonical?.sourceEvidenceAvailable
        ? "pinned_source_bundle"
        : canonical
          ? "source_bundle_incomplete"
          : item?.sourceSanskrit
            ? "embedded_unverified"
            : "unavailable",
      sourceEvidenceAvailable: Boolean(canonical?.sourceEvidenceAvailable),
      sourceReference: item?.sourceReference ?? null,
      referenceEvidence: canonical?.sourceEvidenceAvailable
        ? "joined_to_supplied_source_bundle"
        : canonical
          ? "canonical_source_record_incomplete"
          : "record_reference_claim_unverified",
      expectedContentTypes: ["quote", "reflection"],
      quoteType: item?.quoteType ?? null,
      contentOrigin: item?.contentOrigin ?? null,
      workflowStatus: item?.workflowStatus ?? null,
      reviewStatus: item?.reviewStatus ?? null,
      isAiAssisted: item?.isAiAssisted ?? null,
      generationModel: item?.generationModel ?? null,
      promptVersion: item?.promptVersion ?? null,
      sourceAttribution: dailyAttribution,
      inputFiles: [inputFiles.dailyQuotes ?? "dailyQuotes"],
      rawRecord: item,
    });
  }

  const defaultWisdomLanguage = QUALITY_LANGUAGES.find((language) =>
    language.draftContentTypes.includes("wisdom_draft"),
  )?.code;
  for (const [index, draft] of (Array.isArray(wisdomDrafts)
    ? wisdomDrafts
    : []
  ).entries()) {
    extras.push({
      id: `wisdom_draft:${draft?.language ?? defaultWisdomLanguage ?? "unknown"}:${draft?.slug ?? index}`,
      kind: "wisdom_draft",
      language: draft?.language ?? defaultWisdomLanguage ?? "",
      slug: draft?.slug ?? null,
      title: draft?.title ?? "",
      summary: draft?.summary ?? "",
      body: draft?.body ?? "",
      reflection: draft?.reflection ?? "",
      sourceText: null,
      sourceIast: null,
      sourceReference: null,
      referenceEvidence: "not_verse_mapped",
      canonicalSourcePresent: false,
      expectedContentTypes: ["title", "summary", "body", "reflection"],
      workflowStatus: draft?.status ?? "provisional",
      reviewStatus: "pending",
      isAiAssisted: draft?.isAiAssisted ?? true,
      generationModel: null,
      promptVersion: null,
      sourceAttribution: null,
      inputFiles: [inputFiles.wisdomDrafts ?? "wisdomDrafts"],
      rawRecord: draft,
    });
  }

  const dailyQuoteCoverage = Object.fromEntries(
    [
      ...new Set(
        extras
          .filter((record) => record.kind === "daily_quote")
          .map((record) => record.language),
      ),
    ]
      .sort()
      .map((language) => {
        const selected = extras.filter(
          (record) =>
            record.kind === "daily_quote" && record.language === language,
        );
        const validDays = selected
          .map((record) => record.dayIndex)
          .filter((day) => Number.isInteger(day) && day >= 1 && day <= 365);
        const seenDays = new Set(validDays);
        return [
          language,
          {
            receivedRecords: selected.length,
            uniqueDayIndexes: seenDays.size,
            invalidDayIndexes: selected.length - validDays.length,
            duplicateDayIndexes: validDays.length - seenDays.size,
            missingDayIndexes: Array.from(
              { length: 365 },
              (_, index) => index + 1,
            ).filter((day) => !seenDays.has(day)),
          },
        ];
      }),
  );

  const languageCoverage = Object.fromEntries(
    QUALITY_LANGUAGES.map((language) => {
      const selected = verseRecords.filter(
        (record) => record.language === language.code,
      );
      const componentCounts = Object.fromEntries(
        REQUIRED_VERSE_CONTENT_TYPES.map((componentType) => [
          componentType,
          selected.filter((record) => record.components[componentType] != null)
            .length,
        ]),
      );
      return [
        language.code,
        {
          totalReferences: selected.length,
          verificationEnabled: language.draftContentTypes.length > 0,
          expectedContentTypes: getExpectedContentTypes(language.code),
          componentCounts,
        },
      ];
    }),
  );

  return {
    records: [...verseRecords, ...extras, ...invalidRecords],
    verseRecords,
    extraRecords: extras,
    invalidRecords,
    sourceBundleAvailable: Boolean(sourceBundle),
    sourceBundleRecordCount: Array.isArray(sourceBundle?.verses)
      ? sourceBundle.verses.length
      : 0,
    sourceIndexIssues: sourceIssues,
    languageCoverage,
    dailyQuoteCoverage,
    contentAttribution: {
      translations: sourceAttribution(translations),
      explanations: sourceAttribution(explanations),
      wordMeanings: Object.fromEntries(
        Object.entries(wordMeanings ?? {}).map(([language, bundle]) => [
          language,
          sourceAttribution(bundle),
        ]),
      ),
      dailyQuotes: dailyAttribution,
    },
    defaultGenerationLanguages: getDefaultGenerationLanguages(),
  };
}
