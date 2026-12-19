import assert from "node:assert/strict";
import test from "node:test";
import { buildQualityDataset } from "./record-builder.mjs";
import { getProviderRecord } from "./record-fields.mjs";
import {
  runSourceIntegrityCheck,
  validateRecordStructure,
} from "./structural-checks.mjs";

const source = {
  chapter: 1,
  verse: 1,
  devanagari: "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः",
  roman: "dharmakṣetre kurukṣetre samavetā yuyutsavaḥ",
};
const translation = (overrides = {}) => ({
  chapter: 1,
  verse: 1,
  language: "en",
  text: "At Kurukshetra, the gathered parties prepared to meet the moment.",
  sourceSanskrit: source.devanagari,
  sourceIast: source.roman,
  sourceReference: "1.1",
  workflowStatus: "draft",
  reviewStatus: "pending",
  isAiAssisted: true,
  reviewer: null,
  reviewedAt: null,
  ...overrides,
});

const minimalTranslationBundle = (records = [translation()]) => ({
  source: {
    editionTitle: "Test",
    sourceUrl: "https://example.test/source",
    rightsReviewStatus: "pending",
  },
  languages: [{ code: "en" }],
  records,
});

test("record builder derives enabled locales from the registry without manufacturing source text", () => {
  const dataset = buildQualityDataset({
    translations: minimalTranslationBundle(),
  });
  assert.equal(dataset.verseRecords.length, 2100);
  assert.equal(dataset.languageCoverage.en.totalReferences, 700);
  assert.equal(dataset.languageCoverage.te.totalReferences, 700);
  assert.equal(dataset.languageCoverage.hi.totalReferences, 700);
  assert.equal(dataset.languageCoverage.kn.totalReferences, 0);
  assert.equal(dataset.languageCoverage.kn.verificationEnabled, false);
  const english = dataset.verseRecords.find(
    (item) => item.id === "verse:en:1.1",
  );
  assert.equal(english.components.translation.text, translation().text);
  assert.equal(english.canonicalSourcePresent, false);
  assert.equal(english.sourceTextTrust, "embedded_unverified");
  assert.equal(
    english.referenceEvidence,
    "canonical_numbering_only_source_unverified",
  );
  assert.equal(english.sourceText, source.devanagari);
});

test("input languages and unexpected records are checked without accepting unknown language codes", () => {
  const dataset = buildQualityDataset({
    translations: {
      ...minimalTranslationBundle([
        translation(),
        translation({ chapter: 99, verse: 2 }),
        translation({ chapter: 1, verse: 2, language: "xx" }),
      ]),
      languages: [{ code: "en" }, { code: "xx" }],
    },
  });
  assert.equal(
    dataset.invalidRecords.some((record) =>
      record.ingestionErrors.includes("out_of_range_reference"),
    ),
    true,
  );
  assert.equal(
    dataset.invalidRecords.some((record) =>
      record.ingestionErrors.includes("unsupported_language"),
    ),
    true,
  );
  assert.equal(
    dataset.invalidRecords.some((record) =>
      record.ingestionErrors.includes("unsupported_dataset_language"),
    ),
    true,
  );
});

test("source bundles are joined only by canonical reference and incomplete bundles are recorded", () => {
  const dataset = buildQualityDataset({
    sourceBundle: { verses: [source] },
    translations: minimalTranslationBundle(),
  });
  const english = dataset.verseRecords.find(
    (item) => item.id === "verse:en:1.1",
  );
  const other = dataset.verseRecords.find((item) => item.id === "verse:en:1.2");
  assert.equal(english.canonicalSourcePresent, true);
  assert.equal(english.sourceEvidenceAvailable, true);
  assert.equal(english.sourceTextTrust, "pinned_source_bundle");
  assert.equal(other.canonicalSourcePresent, false);
  assert.ok(
    dataset.sourceIndexIssues.some(
      (item) => item.code === "incomplete_source_bundle",
    ),
  );
  const result = runSourceIntegrityCheck(english, dataset);
  assert.equal(result.status, "PASS");
  assert.equal(result.evidenceStatus, "joined_to_supplied_source_bundle");
});

test("an incomplete pinned source row is never represented to agents as usable canonical evidence", () => {
  const incompleteSource = { ...source, roman: "" };
  const dataset = buildQualityDataset({
    sourceBundle: { verses: [incompleteSource] },
  });
  const record = dataset.verseRecords.find(
    (item) => item.id === "verse:en:1.1",
  );
  assert.equal(record.canonicalSourcePresent, true);
  assert.equal(record.sourceEvidenceAvailable, false);
  assert.equal(record.sourceTextTrust, "source_bundle_incomplete");
  assert.equal(getProviderRecord(record).source.evidenceStatus, "unavailable");
  const result = runSourceIntegrityCheck(record, dataset);
  assert.equal(result.status, "FAIL");
  assert.equal(result.evidenceStatus, "source_bundle_incomplete");
  assert.ok(
    result.issues.some(
      (item) => item.code === "canonical_source_text_incomplete",
    ),
  );
  assert.ok(
    dataset.sourceIndexIssues.some(
      (item) => item.code === "incomplete_source_text",
    ),
  );
});

test("daily quote references stay unverified without pinned source evidence and are not treated as direct verse text", () => {
  const dailyQuotes = {
    records: [
      {
        dayIndex: 1,
        chapter: 1,
        verse: 1,
        language: "en",
        quote: "A reflective statement, not a scripture quotation.",
        reflection:
          "A careful reflection about how context can shape a choice.",
        sourceSanskrit: source.devanagari,
        sourceIast: source.roman,
        sourceReference: "1.1",
        quoteType: "editorial_reflection_not_a_direct_scripture_quote",
        contentOrigin:
          "original_ai_assisted_reflection_derived_from_explanation_draft",
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
      },
    ],
  };
  const dataset = buildQualityDataset({ dailyQuotes });
  const quote = dataset.extraRecords.find(
    (item) => item.kind === "daily_quote",
  );
  assert.equal(quote.referenceEvidence, "record_reference_claim_unverified");
  assert.equal(quote.canonicalSourcePresent, false);
  assert.equal(quote.verseText, "");
  assert.equal(runSourceIntegrityCheck(quote, dataset).status, "REVIEW");
  assert.ok(dataset.dailyQuoteCoverage.en.missingDayIndexes.length > 0);
});

test("a missing Telugu 15.13 word meaning stays a deterministic known gap, not a generated gloss", () => {
  const dataset = buildQualityDataset({
    translations: {
      source: {},
      languages: [{ code: "te" }],
      records: [translation({ language: "te", chapter: 15, verse: 13 })],
    },
  });
  const record = dataset.verseRecords.find(
    (item) => item.id === "verse:te:15.13",
  );
  assert.equal(record.components.word_meaning, null);
  const structural = validateRecordStructure(record);
  const gap = structural.issues.find(
    (item) => item.code === "known_content_gap",
  );
  assert.equal(gap.severity, "error");
  assert.match(gap.message, /do not invent a replacement Telugu gloss/);
});

test("cross-component source claims can be compared without presenting them as canonical evidence", () => {
  const dataset = buildQualityDataset({
    translations: minimalTranslationBundle(),
    explanations: {
      records: [
        {
          chapter: 1,
          verse: 1,
          language: "en",
          simpleExplanation:
            "A sufficiently complete English explanation describes this source verse.",
          keyTeaching: "The setting matters for interpretation.",
          practicalApplication:
            "Pause to understand the context before acting.",
          context:
            "The narrative opens with a question about the assembled parties.",
          sourceSanskrit: "DIFFERENT EMBEDDED SOURCE",
          sourceIast: source.roman,
          sourceReference: "1.1",
          workflowStatus: "draft",
          reviewStatus: "pending",
          isAiAssisted: true,
          reviewer: null,
          reviewedAt: null,
        },
      ],
    },
  });
  const record = dataset.verseRecords.find(
    (item) => item.id === "verse:en:1.1",
  );
  assert.equal(record.sourceTextTrust, "embedded_unverified");
  const check = runSourceIntegrityCheck(record, dataset);
  assert.equal(check.status, "FAIL");
  assert.ok(
    check.issues.some(
      (item) => item.code === "cross_component_source_mismatch",
    ),
  );
  assert.ok(
    check.issues.some((item) => item.code === "source_bundle_unavailable"),
  );
});
