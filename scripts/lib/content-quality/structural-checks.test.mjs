import assert from "node:assert/strict";
import test from "node:test";
import {
  getDeterministicDatasetIssues,
  hasTargetScriptText,
  runSourceIntegrityCheck,
  validateRecordStructure,
} from "./structural-checks.mjs";

function translationRecord(overrides = {}) {
  const translation = {
    text: "The steady path begins with attentive, thoughtful action.",
    workflowStatus: "draft",
    reviewStatus: "pending",
    isAiAssisted: true,
    reviewer: null,
    reviewedAt: null,
  };
  return {
    id: "verse:en:1.1",
    kind: "verse",
    language: "en",
    chapter: 1,
    verse: 1,
    reference: "1.1",
    expectedContentTypes: ["translation"],
    translation,
    wordMeanings: null,
    explanation: null,
    components: {
      translation,
      word_meaning: null,
      simple_explanation: null,
    },
    canonicalSourcePresent: false,
    sourceEvidenceAvailable: false,
    sourceText: null,
    sourceIast: null,
    sourceClaims: [],
    duplicateComponents: [],
    ...overrides,
  };
}

test("structural checks catch wrong script, non-NFC text, bad workflow metadata, and out-of-range references", () => {
  const wrongScript = validateRecordStructure(
    translationRecord({
      translation: {
        ...translationRecord().translation,
        text: "यह पाठ हिंदी में लिखा गया है और अंग्रेज़ी अनुवाद नहीं है।",
      },
      components: {
        translation: {
          ...translationRecord().translation,
          text: "यह पाठ हिंदी में लिखा गया है और अंग्रेज़ी अनुवाद नहीं है।",
        },
        word_meaning: null,
        simple_explanation: null,
      },
    }),
  );
  assert.ok(
    wrongScript.issues.some((item) => item.code === "wrong_target_script"),
  );

  const decomposed =
    "The cafe\u0301 offers a patient, reflective way to study.";
  const nonNfc = validateRecordStructure(
    translationRecord({
      translation: { ...translationRecord().translation, text: decomposed },
      components: {
        translation: { ...translationRecord().translation, text: decomposed },
        word_meaning: null,
        simple_explanation: null,
      },
    }),
  );
  assert.ok(nonNfc.issues.some((item) => item.code === "text_not_nfc"));

  const unsafe = translationRecord({
    chapter: 19,
    verse: 1,
    reference: "19.1",
    translation: {
      ...translationRecord().translation,
      workflowStatus: "published",
      reviewStatus: "approved",
      isAiAssisted: false,
      reviewer: "unverified reviewer",
      reviewedAt: "2026-12-14T00:00:00.000Z",
    },
  });
  unsafe.components.translation = unsafe.translation;
  const invalid = validateRecordStructure(unsafe);
  assert.ok(
    invalid.issues.some((item) => item.code === "out_of_range_reference"),
  );
  assert.ok(
    invalid.issues.some((item) => item.code === "unsafe_workflow_status"),
  );
  assert.ok(
    invalid.issues.some((item) => item.code === "unsafe_review_status"),
  );
  assert.ok(
    invalid.issues.some(
      (item) => item.code === "missing_ai_assistance_disclosure",
    ),
  );
  assert.ok(
    invalid.issues.some(
      (item) => item.code === "unsubstantiated_human_review_claim",
    ),
  );
  assert.equal(invalid.status, "FAIL");
});

test("present components are validated even when the registry does not list them as expected", () => {
  const record = translationRecord();
  const unexpectedWordMeaning = {
    workflowStatus: "draft",
    reviewStatus: "pending",
    isAiAssisted: true,
    reviewer: null,
    reviewedAt: null,
    items: [{ wordOrder: 1, sanskritWord: "dharma", localizedMeaning: "धर्म" }],
  };
  record.wordMeanings = unexpectedWordMeaning;
  record.components.word_meaning = unexpectedWordMeaning;
  const result = validateRecordStructure(record);
  assert.ok(result.issues.some((item) => item.code === "wrong_target_script"));
  assert.equal(hasTargetScriptText("dharma", "en"), true);
  assert.equal(hasTargetScriptText("धर्म", "en"), false);
  assert.equal(hasTargetScriptText("धर्म", "hi"), true);
});

test("missing source bundles yield REVIEW, source mismatches fail, and wisdom records do not claim verse concordance", () => {
  const missingSource = translationRecord();
  const missing = runSourceIntegrityCheck(missingSource, {
    sourceBundleAvailable: false,
  });
  assert.equal(missing.status, "REVIEW");
  assert.equal(missing.evidenceStatus, "source_bundle_missing");
  assert.ok(
    missing.issues.some((item) => item.code === "source_bundle_unavailable"),
  );

  const mismatched = translationRecord({
    canonicalSourcePresent: true,
    sourceEvidenceAvailable: true,
    sourceText: "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः",
    sourceIast: "dharmakṣetre kurukṣetre samavetā yuyutsavaḥ",
    sourceClaims: [
      {
        componentType: "translation",
        sourceReference: "1.2",
        sourceSanskrit: "अन्यः पाठः",
        sourceIast: "anyaḥ pāṭhaḥ",
      },
    ],
  });
  const failed = runSourceIntegrityCheck(mismatched, {
    sourceBundleAvailable: true,
  });
  assert.equal(failed.status, "FAIL");
  assert.ok(
    failed.issues.some(
      (item) => item.code === "source_reference_claim_mismatch",
    ),
  );
  assert.ok(failed.issues.some((item) => item.code === "source_text_mismatch"));

  const wisdom = {
    id: "wisdom_draft:en:test",
    kind: "wisdom_draft",
    language: "en",
    title: "A careful reflection",
    summary: "A short summary about considering context before acting.",
    body: "This original reflection encourages careful reading and does not claim to reproduce any verse.",
    reflection: "Pause and consider what evidence supports a decision.",
    workflowStatus: "provisional",
    reviewStatus: "pending",
    isAiAssisted: true,
    sourceReference: null,
    referenceEvidence: "not_verse_mapped",
  };
  assert.equal(validateRecordStructure(wisdom).status, "PASS");
  const wisdomSource = runSourceIntegrityCheck(wisdom, {
    sourceBundleAvailable: false,
  });
  assert.equal(wisdomSource.status, "PASS");
  assert.equal(wisdomSource.applicable, false);
  assert.equal(wisdomSource.evidenceStatus, "not_verse_mapped");
});

test("dataset-level source and 365-day coverage issues remain explicit deterministic failures/reviews", () => {
  const issues = getDeterministicDatasetIssues({
    sourceBundleAvailable: false,
    verseRecords: [{ id: "verse:en:1.1" }],
    extraRecords: [],
    sourceIndexIssues: [
      { code: "duplicate_source_reference", message: "duplicate fixture row" },
    ],
    dailyQuoteCoverage: {
      en: {
        receivedRecords: 364,
        invalidDayIndexes: 0,
        duplicateDayIndexes: 0,
        missingDayIndexes: [365],
      },
    },
  });
  assert.ok(
    issues.some(
      (item) =>
        item.code === "source_bundle_unavailable" &&
        item.affectedRecordCount === 1,
    ),
  );
  assert.ok(issues.some((item) => item.code === "duplicate_source_reference"));
  assert.ok(
    issues.some((item) => item.code === "daily_quote_coverage_incomplete"),
  );
});
