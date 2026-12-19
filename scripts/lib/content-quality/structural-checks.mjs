import { CANONICAL_VERSE_COUNTS } from "../sanskrit-audit.mjs";
import { getLanguage, scriptPatternFor } from "./languages.mjs";
import { getLocalizedFields } from "./record-fields.mjs";

const VERSE_TYPES = new Set([
  "translation",
  "word_meaning",
  "simple_explanation",
]);
const EXPECTED_REFERENCES = new Set(
  CANONICAL_VERSE_COUNTS.flatMap((count, index) =>
    Array.from({ length: count }, (_, offset) => `${index + 1}.${offset + 1}`),
  ),
);

function issue(code, severity, message, field = null, evidence = null) {
  return { code, severity, message, field, evidence };
}

function normalizeText(value) {
  return typeof value === "string" ? value.normalize("NFC").trim() : "";
}

function countTargetLetters(value, language) {
  const pattern = scriptPatternFor(language);
  let count = 0;
  for (const character of value) {
    if (pattern.test(character) && /\p{L}/u.test(character)) count += 1;
  }
  return count;
}

function checkTextField({
  value,
  field,
  language,
  issues,
  minimum = 1,
  maximum = 5000,
  required = true,
}) {
  if (typeof value !== "string" || !value.trim()) {
    if (required) {
      issues.push(
        issue(
          "missing_or_empty_text",
          "error",
          "Required localized text is empty.",
          field,
        ),
      );
    }
    return;
  }
  const text = value.trim();
  if (text.length < minimum || text.length > maximum) {
    issues.push(
      issue(
        "invalid_text_length",
        "error",
        `Localized text must contain ${minimum}–${maximum} characters.`,
        field,
      ),
    );
  }
  if (text.normalize("NFC") !== text) {
    issues.push(
      issue(
        "text_not_nfc",
        "error",
        "Localized text is not Unicode NFC normalized.",
        field,
      ),
    );
  }
  const letters = countTargetLetters(text, language);
  const requiredLetters = language.validation.minimumTargetScriptLetters;
  if (letters < requiredLetters) {
    issues.push(
      issue(
        "wrong_target_script",
        "error",
        `Localized text does not contain the required ${language.script} script letters.`,
        field,
      ),
    );
  }
}

function checkDraftGovernance(component, componentType, issues) {
  if (!component || typeof component !== "object") return;
  if (component.workflowStatus !== "draft") {
    issues.push(
      issue(
        "unsafe_workflow_status",
        "error",
        `${componentType} must remain in draft workflow status.`,
        `${componentType}.workflowStatus`,
      ),
    );
  }
  if (component.reviewStatus !== "pending") {
    issues.push(
      issue(
        "unsafe_review_status",
        "error",
        `${componentType} must remain pending human review.`,
        `${componentType}.reviewStatus`,
      ),
    );
  }
  if (component.isAiAssisted !== true) {
    issues.push(
      issue(
        "missing_ai_assistance_disclosure",
        "error",
        `${componentType} must retain its AI-assistance disclosure.`,
        `${componentType}.isAiAssisted`,
      ),
    );
  }
  if (component.reviewer != null || component.reviewedAt != null) {
    issues.push(
      issue(
        "unsubstantiated_human_review_claim",
        "error",
        `${componentType} contains reviewer metadata that cannot be substantiated by this audit.`,
        `${componentType}.reviewer`,
      ),
    );
  }
}

function checkVerseRecord(record, language, issues) {
  const reference = `${record.chapter}.${record.verse}`;
  if (!EXPECTED_REFERENCES.has(reference)) {
    issues.push(
      issue(
        "out_of_range_reference",
        "error",
        "Verse reference is outside canonical chapter numbering.",
      ),
    );
  }
  const expected = new Set(record.expectedContentTypes ?? []);
  if (record.expectedContentTypes?.some((type) => !VERSE_TYPES.has(type))) {
    issues.push(
      issue(
        "unknown_expected_content_type",
        "error",
        "A verse record declares an unsupported required content type.",
      ),
    );
  }

  const translationComponent = record.components?.translation;
  if (expected.has("translation") || translationComponent) {
    const component = translationComponent;
    if (!component) {
      issues.push(
        issue(
          "missing_translation",
          "error",
          "Required translation record is missing.",
          "translation",
        ),
      );
    } else {
      checkTextField({
        value: component.text,
        field: "translation.text",
        language,
        issues,
        minimum: 8,
        maximum: 1800,
      });
      checkDraftGovernance(component, "translation", issues);
      if (
        record.canonicalSourcePresent &&
        normalizeText(component.text) === normalizeText(record.sourceText)
      ) {
        issues.push(
          issue(
            "translation_repeats_source",
            "error",
            "Translation text is identical to the supplied Sanskrit source text.",
            "translation.text",
          ),
        );
      }
    }
  }

  const wordMeaningComponent = record.components?.word_meaning;
  if (expected.has("word_meaning") || wordMeaningComponent) {
    const component = wordMeaningComponent;
    if (!component) {
      const knownGap = (language.knownContentGaps ?? []).find(
        (gap) =>
          gap.collection === "wordMeanings" &&
          gap.chapter === record.chapter &&
          gap.verse === record.verse,
      );
      issues.push(
        knownGap
          ? issue("known_content_gap", "error", knownGap.reason, "wordMeanings")
          : issue(
              "missing_word_meanings",
              "error",
              "Required word-meaning record is missing.",
              "wordMeanings",
            ),
      );
    } else {
      const items = Array.isArray(component.items) ? component.items : [];
      if (!items.length) {
        issues.push(
          issue(
            "empty_word_meanings",
            "error",
            "Word-meaning record must contain at least one item.",
            "wordMeanings.items",
          ),
        );
      }
      for (const [index, item] of items.entries()) {
        const path = `wordMeanings.items[${index}]`;
        const meaning = item?.localizedMeaning ?? item?.meaning;
        checkTextField({
          value: meaning,
          field: `${path}.localizedMeaning`,
          language,
          issues,
          minimum: 1,
          maximum: 240,
        });
        if (item?.wordOrder != null && item.wordOrder !== index + 1) {
          issues.push(
            issue(
              "word_meaning_order_gap",
              "error",
              "Word-meaning wordOrder values must be contiguous and increasing.",
              `${path}.wordOrder`,
            ),
          );
        }
        if (
          (item?.sanskritWord == null && item?.word == null) ||
          !String(item?.sanskritWord ?? item?.word).trim()
        ) {
          issues.push(
            issue(
              "missing_source_token_label",
              "error",
              "Word-meaning item has no source-token label.",
              `${path}.sanskritWord`,
            ),
          );
        }
      }
      checkDraftGovernance(component, "word_meaning", issues);
    }
  }

  const explanationComponent = record.components?.simple_explanation;
  if (expected.has("simple_explanation") || explanationComponent) {
    const component = explanationComponent;
    if (!component) {
      issues.push(
        issue(
          "missing_simple_explanation",
          "error",
          "Required simple explanation record is missing.",
          "explanation",
        ),
      );
    } else {
      for (const [field, minimum, maximum] of [
        ["simpleExplanation", 40, 1600],
        ["keyTeaching", 12, 1600],
        ["practicalApplication", 12, 900],
        ["context", 12, 700],
      ]) {
        checkTextField({
          value: component[field],
          field: `explanation.${field}`,
          language,
          issues,
          minimum,
          maximum,
        });
      }
      checkDraftGovernance(component, "simple_explanation", issues);
    }
  }

  const duplicateRecords = (record.duplicateComponents ?? []).filter(
    (item) => !item.mismatch,
  );
  if (duplicateRecords.length) {
    issues.push(
      issue(
        "duplicate_component_record",
        "error",
        "Multiple source records occupy the same language/reference/component key.",
      ),
    );
  }
}

function checkExtraRecord(record, language, issues) {
  if (record.kind === "daily_quote") {
    const key = `${record.chapter}.${record.verse}`;
    if (
      !Number.isInteger(record.chapter) ||
      !Number.isInteger(record.verse) ||
      !EXPECTED_REFERENCES.has(key)
    ) {
      issues.push(
        issue(
          "invalid_daily_quote_reference",
          "error",
          "Daily quote record has an invalid chapter/verse reference.",
        ),
      );
    }
    for (const field of ["quote", "reflection"]) {
      checkTextField({
        value: record[field],
        field,
        language,
        issues,
        minimum: 1,
        maximum: field === "quote" ? 1200 : 2500,
      });
    }
    if (
      record.quoteType !== "editorial_reflection_not_a_direct_scripture_quote"
    ) {
      issues.push(
        issue(
          "quote_type_not_disclosed",
          "review",
          "Daily quote content must be explicitly labelled as editorial reflection, not a direct scripture quotation.",
          "quoteType",
        ),
      );
    }
    checkDraftGovernance(record.rawRecord, "daily_quote", issues);
    if (record.sourceReference && record.sourceReference !== key) {
      issues.push(
        issue(
          "source_reference_claim_mismatch",
          "error",
          "Daily quote sourceReference does not match its stored chapter and verse fields.",
          "sourceReference",
        ),
      );
    }
    return;
  }

  if (record.kind === "wisdom_draft") {
    for (const field of ["title", "summary", "body", "reflection"]) {
      checkTextField({
        value: record[field],
        field,
        language,
        issues,
        minimum: field === "body" ? 40 : 1,
        maximum: field === "body" ? 12_000 : 4000,
      });
    }
    if (
      record.workflowStatus !== "provisional" ||
      record.reviewStatus !== "pending" ||
      record.isAiAssisted !== true
    ) {
      issues.push(
        issue(
          "unsafe_wisdom_draft_metadata",
          "error",
          "Wisdom drafts must remain provisional, pending review, and AI-assisted.",
        ),
      );
    }
    if (
      record.sourceReference != null ||
      record.referenceEvidence !== "not_verse_mapped"
    ) {
      issues.push(
        issue(
          "unsupported_wisdom_verse_mapping",
          "review",
          "Wisdom draft content must remain unmapped unless independent evidence is supplied.",
        ),
      );
    }
    return;
  }

  issues.push(
    issue(
      "unsupported_record_kind",
      "error",
      "Record kind is not supported by the structural verifier.",
    ),
  );
}

function summarizeStatus(issues) {
  if (issues.some(({ severity }) => severity === "error")) return "FAIL";
  if (issues.some(({ severity }) => severity === "review")) return "REVIEW";
  return "PASS";
}

export function validateRecordStructure(record) {
  const issues = [];
  const language = getLanguage(record?.language);
  if (!language) {
    issues.push(
      issue(
        "unsupported_language",
        "error",
        "Record language is not present in the central registry.",
      ),
    );
    return { status: "FAIL", issues };
  }
  if (record?.kind === "invalid_input") {
    issues.push(
      issue(
        "invalid_input_record",
        "error",
        `Input record failed ingestion checks: ${(record.ingestionErrors ?? []).join(", ")}.`,
      ),
    );
  } else if (record?.kind === "verse") {
    checkVerseRecord(record, language, issues);
  } else {
    checkExtraRecord(record, language, issues);
  }
  return { status: summarizeStatus(issues), issues };
}

function compareSourceClaim(claim, canonical, issues) {
  const reference = `${canonical.chapter}.${canonical.verse}`;
  if (
    claim.sourceReference != null &&
    String(claim.sourceReference) !== reference
  ) {
    issues.push(
      issue(
        "source_reference_claim_mismatch",
        "error",
        "Component sourceReference does not match the canonical record key.",
        `${claim.componentType}.sourceReference`,
      ),
    );
  }
  if (
    typeof claim.sourceSanskrit === "string" &&
    claim.sourceSanskrit.normalize("NFC").trim() !==
      String(canonical.devanagari ?? "")
        .normalize("NFC")
        .trim()
  ) {
    issues.push(
      issue(
        "source_text_mismatch",
        "error",
        "Embedded Sanskrit source text differs from the supplied canonical source bundle.",
        `${claim.componentType}.sourceSanskrit`,
      ),
    );
  }
  if (
    typeof claim.sourceIast === "string" &&
    claim.sourceIast.normalize("NFC").trim() !==
      String(canonical.roman ?? "")
        .normalize("NFC")
        .trim()
  ) {
    issues.push(
      issue(
        "source_iast_mismatch",
        "error",
        "Embedded IAST differs from the supplied canonical source bundle.",
        `${claim.componentType}.sourceIast`,
      ),
    );
  }
}

export function runSourceIntegrityCheck(record, dataset) {
  const issues = [];
  if (record?.kind === "invalid_input") {
    issues.push(
      issue(
        "invalid_input_record",
        "error",
        "Input record could not be joined to an allowed language/reference key.",
      ),
    );
    return { status: "FAIL", issues };
  }
  if (record?.kind === "wisdom_draft") {
    return {
      status: "PASS",
      applicable: false,
      issues,
      evidenceStatus: "not_verse_mapped",
    };
  }
  if (record?.kind !== "verse" && record?.kind !== "daily_quote") {
    issues.push(
      issue(
        "unsupported_record_kind",
        "error",
        "Source integrity does not support this record kind.",
      ),
    );
    return { status: "FAIL", issues };
  }

  const sourceClaims = record.sourceClaims ?? [];
  const expectedReference = String(record.reference ?? "");
  for (const claim of sourceClaims) {
    if (
      claim.sourceReference != null &&
      String(claim.sourceReference) !== expectedReference
    ) {
      issues.push(
        issue(
          "source_reference_claim_mismatch",
          "error",
          "Component sourceReference does not match the stored chapter/verse key.",
          `${claim.componentType}.sourceReference`,
        ),
      );
    }
  }
  for (const field of ["sourceSanskrit", "sourceIast"]) {
    const values = [
      ...new Set(
        sourceClaims
          .map((claim) => claim[field])
          .filter((value) => typeof value === "string" && value.trim())
          .map((value) => value.normalize("NFC").trim()),
      ),
    ];
    if (values.length > 1) {
      issues.push(
        issue(
          field === "sourceSanskrit"
            ? "cross_component_source_mismatch"
            : "cross_component_iast_mismatch",
          "error",
          `Embedded ${field === "sourceSanskrit" ? "Sanskrit" : "IAST"} claims differ between input components.`,
        ),
      );
    }
  }

  const hasSourceBundle = Boolean(dataset?.sourceBundleAvailable);
  if (!hasSourceBundle) {
    issues.push(
      issue(
        "source_bundle_unavailable",
        "review",
        "Pinned Sanskrit source evidence is not available; no source-integrity claim can be made.",
      ),
    );
    return {
      status: summarizeStatus(issues),
      issues,
      evidenceStatus: record.referenceEvidence ?? "source_bundle_missing",
    };
  }

  if (
    record.canonicalSourcePresent &&
    record.sourceEvidenceAvailable === false
  ) {
    issues.push(
      issue(
        "canonical_source_text_incomplete",
        "error",
        "The supplied canonical source record is incomplete and cannot support source verification.",
      ),
    );
    return {
      status: "FAIL",
      issues,
      evidenceStatus: "source_bundle_incomplete",
    };
  }

  if (record.kind === "daily_quote") {
    if (!record.canonicalSourcePresent) {
      issues.push(
        issue(
          "source_reference_unverified",
          "error",
          "Daily quote reference is absent from the supplied canonical source bundle.",
          "sourceReference",
        ),
      );
      return {
        status: "FAIL",
        issues,
        evidenceStatus: "missing_canonical_reference",
      };
    }
    const raw = record.rawRecord ?? {};
    compareSourceClaim(
      {
        componentType: "daily_quote",
        sourceReference: raw.sourceReference,
        sourceSanskrit: raw.sourceSanskrit,
        sourceIast: raw.sourceIast,
      },
      {
        chapter: record.chapter,
        verse: record.verse,
        devanagari: record.sourceText,
        roman: record.sourceIast,
      },
      issues,
    );
    return {
      status: summarizeStatus(issues),
      issues,
      evidenceStatus: "joined_to_supplied_source_bundle",
    };
  }

  if (!record.canonicalSourcePresent) {
    issues.push(
      issue(
        "canonical_source_record_missing",
        "error",
        "Canonical verse reference is missing from the supplied source bundle.",
      ),
    );
    return {
      status: "FAIL",
      issues,
      evidenceStatus: "missing_canonical_reference",
    };
  }
  const canonical = {
    chapter: record.chapter,
    verse: record.verse,
    devanagari: record.sourceText,
    roman: record.sourceIast,
  };
  if (!normalizeText(canonical.devanagari) || !normalizeText(canonical.roman)) {
    issues.push(
      issue(
        "canonical_source_text_incomplete",
        "error",
        "Canonical source record is missing Devanagari or IAST text.",
      ),
    );
  }
  if (
    normalizeText(canonical.devanagari).normalize("NFC") !==
      normalizeText(canonical.devanagari) ||
    normalizeText(canonical.roman).normalize("NFC") !==
      normalizeText(canonical.roman)
  ) {
    issues.push(
      issue(
        "canonical_source_not_nfc",
        "error",
        "Canonical source record is not Unicode NFC normalized.",
      ),
    );
  }
  for (const claim of record.sourceClaims ?? []) {
    compareSourceClaim(claim, canonical, issues);
  }
  for (const duplicate of record.duplicateComponents ?? []) {
    if (duplicate.mismatch) {
      issues.push(
        issue(
          "cross_component_source_mismatch",
          "error",
          `Source metadata differs across component records (${duplicate.mismatch}).`,
          duplicate.componentType,
        ),
      );
    }
  }
  return {
    status: summarizeStatus(issues),
    issues,
    evidenceStatus: "joined_to_supplied_source_bundle",
  };
}

export function getDeterministicDatasetIssues(dataset) {
  const issues = [];
  if (!dataset?.sourceBundleAvailable) {
    issues.push({
      recordId: null,
      agent: "source_integrity",
      code: "source_bundle_unavailable",
      severity: "review",
      affectedRecordCount:
        (dataset.verseRecords?.length ?? 0) +
        (dataset.extraRecords?.filter((record) => record.kind === "daily_quote")
          .length ?? 0),
      message:
        "The pinned Sanskrit source bundle is absent; source-text concordance remains unverified.",
    });
  }
  for (const problem of dataset?.sourceIndexIssues ?? []) {
    const severity =
      problem.code.startsWith("incomplete_") ||
      problem.code.startsWith("invalid_") ||
      problem.code.startsWith("duplicate_") ||
      problem.code.startsWith("out_of_range_")
        ? "error"
        : "review";
    issues.push({
      recordId: null,
      agent: "source_integrity",
      code: problem.code,
      severity,
      message: problem.message,
      reference: problem.reference ?? null,
    });
  }
  for (const [language, coverage] of Object.entries(
    dataset?.dailyQuoteCoverage ?? {},
  )) {
    if (
      coverage.invalidDayIndexes ||
      coverage.duplicateDayIndexes ||
      coverage.missingDayIndexes?.length ||
      coverage.receivedRecords !== 365
    ) {
      issues.push({
        recordId: null,
        agent: "deterministic_structure",
        language,
        code: "daily_quote_coverage_incomplete",
        severity: "error",
        affectedRecordCount: Math.max(
          coverage.receivedRecords,
          coverage.missingDayIndexes?.length ?? 0,
        ),
        message:
          "Daily quote draft bundle must contain one unique, valid day index for each day 1–365.",
      });
    }
  }
  return issues;
}

export function hasTargetScriptText(value, languageCode) {
  const language = getLanguage(languageCode);
  return Boolean(
    language &&
    typeof value === "string" &&
    countTargetLetters(value, language) >=
      language.validation.minimumTargetScriptLetters,
  );
}

export function getRecordStructuralSummary(record) {
  const result = validateRecordStructure(record);
  return {
    status: result.status,
    issues: result.issues,
    fieldCount: getLocalizedFields(record).length,
  };
}
