import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { CANONICAL_VERSE_COUNTS } from "./sanskrit-audit.mjs";
import {
  auditPhase8Content,
  PHASE8_EXPECTED_LOCALES,
} from "./phase8-content-audit.mjs";

const AS_OF = "2026-12-14T12:00:00.000Z";
const LANGUAGES = PHASE8_EXPECTED_LOCALES;
const SCRIPT_TEXT = {
  en: {
    translation: "Synthetic translation fixture.",
    explanation: "Synthetic fixture explanation for structural checks only.",
    teaching: "This fixture teaching is for structural tests only.",
    application: "Use this test fixture only for validation.",
    context: "No scripture claim is made by this synthetic test fixture.",
    quote: "Synthetic quote fixture.",
    reflection:
      "This reflection exists only to exercise structural validation.",
    meanings: ["duty field", "at Kurukshetra"],
  },
  hi: {
    translation: "काल्पनिक अनुवाद परीक्षण।",
    explanation: "यह केवल संरचनात्मक जाँच के लिए बनाया गया काल्पनिक परीक्षण विवरण है।",
    teaching: "यह केवल परीक्षण सामग्री है।",
    application: "इसे केवल परीक्षण के लिए उपयोग करें।",
    context: "इस काल्पनिक उदाहरण से कोई शास्त्रीय दावा नहीं किया गया है।",
    quote: "काल्पनिक उद्धरण परीक्षण।",
    reflection: "यह चिंतन केवल संरचनात्मक परीक्षण के लिए बनाया गया है।",
    meanings: ["धर्मभूमि में", "कुरुक्षेत्र में"],
  },
  te: {
    translation: "కల్పిత అనువాద పరీక్ష.",
    explanation: "ఇది నిర్మాణ తనిఖీ కోసం రూపొందించిన కల్పిత పరీక్ష వివరణ మాత్రమే.",
    teaching: "ఇది కేవలం పరీక్షా నమూనా.",
    application: "దీనిని పరీక్ష కోసం మాత్రమే ఉపయోగించండి.",
    context: "ఈ కల్పిత ఉదాహరణ శాస్త్రార్థంపై ఎలాంటి దావా చేయదు.",
    quote: "కల్పిత ఉల్లేఖన పరీక్ష.",
    reflection: "ఈ ప్రతిబింబం నిర్మాణ తనిఖీ కోసం మాత్రమే రూపొందించబడింది.",
    meanings: ["ధర్మక్షేత్రంలో", "కురుక్షేత్రంలో"],
  },
};
const SECTION_LABELS = {
  en: {
    teaching: "Key teaching",
    application: "Practical application",
    context: "Context",
  },
  hi: {
    teaching: "मुख्य शिक्षा",
    application: "व्यावहारिक उपयोग",
    context: "संदर्भ",
  },
  te: { teaching: "ముఖ్య బోధన", application: "ఆచరణలో అన్వయం", context: "సందర్భం" },
};

function expectedSourceRevision(manifest) {
  return `index:${manifest.source.rootRevision};chapters:${manifest.chapters
    .map((chapter) => `${chapter.chapter}:${chapter.revision}`)
    .join(";")}`;
}

function sourceFingerprintHash(bundle) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        sourceUrl: bundle.source?.url ?? "",
        sourceLicense: bundle.source?.license ?? "",
        sourceRevision:
          bundle.edition?.sourceRevision ?? bundle.source?.citation ?? "",
        verses: bundle.verses,
      }),
    )
    .digest("hex");
}

function makeFixture() {
  const chapters = CANONICAL_VERSE_COUNTS.map((count, index) => ({
    chapter: index + 1,
    title: `Test chapter ${index + 1}`,
    revision: 2000 + index,
    page: `भगवद्गीता/परीक्षण${index + 1}`,
  }));
  const revisionManifest = {
    schemaVersion: 1,
    source: {
      title: "Sanskrit Wikisource test fixture",
      url: "https://sa.wikisource.org/wiki/भगवद्गीता",
      rootRevision: 1999,
      license: "Fixture only; not a rights decision",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
      attribution: "Test fixture only",
    },
    canonicalVerseCounts: [...CANONICAL_VERSE_COUNTS],
    chapters,
  };
  const sourceRevision = expectedSourceRevision(revisionManifest);
  const verses = [];
  for (let chapter = 1; chapter <= 18; chapter += 1) {
    for (
      let verse = 1;
      verse <= CANONICAL_VERSE_COUNTS[chapter - 1];
      verse += 1
    ) {
      verses.push({
        chapter,
        verse,
        devanagari: "धर्मक्षेत्रे कुरुक्षेत्रे।",
        roman: "dharmakṣetre kurukṣetre",
      });
    }
  }
  const sanskritBundle = {
    schemaVersion: 1,
    source: {
      slug: "test-source",
      title: "Test Sanskrit source",
      url: revisionManifest.source.url,
      publisher: "Test fixture",
      citation: sourceRevision,
      license: "Fixture only; no publication permission implied",
      licenseUrl: revisionManifest.source.licenseUrl,
      attribution: "Test fixture only",
      rightsEvidence: "Synthetic data; not a rights decision",
    },
    edition: {
      slug: "test-edition",
      title: "Test pinned edition",
      editionStatement: "Synthetic fixture only",
      publisher: "Test fixture",
      reference: sourceRevision,
      referenceUrl: revisionManifest.source.url,
      sourceRevision,
      textualBasis: "Synthetic test data only",
      numberingConvention:
        "18 chapters, 700 references; Chapter 13 uses 34 references.",
      transliterationScheme: "IAST",
    },
    verification: {
      method: "Synthetic fixture generation for structural tests only.",
      claimedVerifier: "Automated test fixture; no human review",
      claimedVerifiedAt: AS_OF,
      evidenceReference: "test-only; no source evidence",
    },
    verses,
  };
  const sourceBundleSha256 = sourceFingerprintHash(sanskritBundle);
  const source = {
    editionTitle: "Test pinned edition",
    sourceUrl: revisionManifest.source.url,
    sourceRevision,
    sourceLicense: "Fixture only; no publication permission implied",
    sourceAttribution: "Test fixture only",
    rightsReviewStatus: "pending",
  };
  const bundleTimestamp = "2026-12-14T00:00:00.000Z";
  const allReferences = verses.map(({ chapter, verse }) => ({
    chapter,
    verse,
  }));
  const translationRecords = [];
  const explanationRecords = [];
  const wordMeaningBundles = {};
  const dailyQuoteRecords = [];

  for (const language of LANGUAGES) {
    for (const verse of verses) {
      const ref = `${verse.chapter}.${verse.verse}`;
      const text = SCRIPT_TEXT[language];
      translationRecords.push({
        ...verse,
        chapter: verse.chapter,
        verse: verse.verse,
        language,
        text: text.translation,
        contentOrigin: "original_ai_assisted_draft",
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        reviewer: null,
        reviewedAt: null,
        sourceSanskrit: verse.devanagari,
        sourceIast: verse.roman,
        sourceReference: ref,
        generationModel: "test-model",
        promptVersion: "test-prompt-v1",
        generatedAt: bundleTimestamp,
      });
      const labels = SECTION_LABELS[language];
      explanationRecords.push({
        chapter: verse.chapter,
        verse: verse.verse,
        language,
        simpleExplanation: text.explanation,
        keyTeaching: text.teaching,
        practicalApplication: text.application,
        context: text.context,
        text: [
          text.explanation,
          `${labels.teaching}: ${text.teaching}`,
          `${labels.application}: ${text.application}`,
          `${labels.context}: ${text.context}`,
        ].join("\n\n"),
        interpretationType: "simple_explanation",
        contentOrigin: "original_ai_assisted_simple_explanation",
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        reviewer: null,
        reviewedAt: null,
        sourceSanskrit: verse.devanagari,
        sourceIast: verse.roman,
        sourceReference: ref,
        generationModel: "test-model",
        promptVersion: "test-prompt-v1",
        generatedAt: bundleTimestamp,
      });
    }

    const wordRecords = [];
    for (const verse of verses) {
      if (language === "te" && verse.chapter === 15 && verse.verse === 13)
        continue;
      const text = SCRIPT_TEXT[language];
      wordRecords.push({
        chapter: verse.chapter,
        verse: verse.verse,
        language,
        items: ["धर्मक्षेत्रे", "कुरुक्षेत्रे"].map((sanskritWord, index) => ({
          wordOrder: index + 1,
          sanskritWord,
          transliteration: ["dharmakṣetre", "kurukṣetre"][index],
          localizedMeaning: text.meanings[index],
          grammaticalNotes: "",
          contextualNotes: "",
        })),
        contentOrigin: "original_ai_assisted_sanskrit_gloss",
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        reviewer: null,
        reviewedAt: null,
        sourceSanskrit: verse.devanagari,
        sourceIast: verse.roman,
        sourceReference: `${verse.chapter}.${verse.verse}`,
        generationModel: "test-model",
        promptVersion: "test-prompt-v1",
        generatedAt: bundleTimestamp,
      });
    }
    wordMeaningBundles[language] = {
      schemaVersion: 1,
      contentType: "word_meanings",
      generationMethod: "original_ai_assisted_sanskrit_gloss",
      generatedAt: bundleTimestamp,
      sourceBundleSha256,
      source,
      languages: LANGUAGES.map((code) => ({
        code,
        name: code,
        nativeName: code,
      })),
      records: wordRecords,
    };

    for (let index = 0; index < 365; index += 1) {
      const verse = allReferences[index];
      const sourceVerse = verses[index];
      const text = SCRIPT_TEXT[language];
      dailyQuoteRecords.push({
        dayIndex: index + 1,
        chapter: verse.chapter,
        verse: verse.verse,
        language,
        quote: text.quote,
        reflection: text.reflection,
        verseText: text.translation,
        sourceSanskrit: sourceVerse.devanagari,
        sourceIast: sourceVerse.roman,
        sourceReference: `${verse.chapter}.${verse.verse}`,
        contentOrigin:
          "original_ai_assisted_reflection_derived_from_explanation_draft",
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        quoteType: "reflection",
        generationModel: "test-model",
        promptVersion: "test-prompt-v1",
        reviewer: null,
        reviewedAt: null,
      });
    }
  }

  const languages = LANGUAGES.map((code) => ({
    code,
    name: code,
    nativeName: code,
  }));
  const translations = {
    schemaVersion: 1,
    translationMethod: "original_ai_assisted_draft",
    generatedAt: bundleTimestamp,
    sourceBundleSha256,
    source,
    languages: LANGUAGES.map((code) => ({
      ...languages.find((item) => item.code === code),
      translationMethod: "original_ai_assisted_draft",
    })),
    records: translationRecords,
  };
  const explanations = {
    schemaVersion: 1,
    contentType: "verse_explanations",
    generationMethod: "original_ai_assisted_simple_explanation",
    generatedAt: bundleTimestamp,
    sourceBundleSha256,
    source,
    languages,
    records: explanationRecords,
  };
  const dailyQuotes = {
    schemaVersion: 1,
    contentType: "daily_quote_drafts",
    generationMethod:
      "curated_from_existing_ai_assisted_verse_explanation_drafts",
    generatedAt: bundleTimestamp,
    sourceBundleSha256,
    source,
    languages,
    editorialNotice:
      "Synthetic fixture only; not a scripture quotation or publication statement.",
    selection: { days: 365, uniqueVerseReferences: 365 },
    records: dailyQuoteRecords,
  };
  const independentWitness = {
    schemaVersion: 1,
    witness: {},
    verses: [],
  };
  return {
    revisionManifest,
    sanskritBundle,
    independentWitness,
    translations,
    explanations,
    wordMeanings: wordMeaningBundles,
    dailyQuotes,
  };
}

test("audits the 700-reference profile without promoting drafts or masking the known Telugu gap", () => {
  const report = auditPhase8Content(makeFixture(), { asOf: AS_OF });
  assert.equal(report.status, "structurally_audited_pending_human_review");
  assert.equal(report.structuralErrors, false);
  assert.equal(report.publicationReady, false);
  assert.equal(report.humanReviewRequired, true);
  assert.equal(report.canonicalProfile.totalReferences, 700);
  assert.equal(report.manifest.anchoredReferenceCount, 700);
  assert.equal(report.manifest.sourceToCanonicalMappingsHumanVerified, false);
  assert.equal(report.sanskrit.summary.uniqueReferences, 700);
  assert.equal(report.sanskrit.publicationReady, false);
  assert.equal(report.independentWitness.status, "empty_template");
  assert.equal(report.translations.structurallyComplete, true);
  assert.equal(report.translations.languages.en.records, 700);
  assert.equal(report.explanations.structurallyComplete, true);
  assert.equal(report.wordMeanings.languages.en.records, 700);
  assert.equal(report.wordMeanings.languages.te.records, 699);
  assert.deepEqual(report.wordMeanings.languages.te.knownGaps, ["15:13"]);
  assert.equal(report.knownGaps[0].presentInAuditInput, true);
  assert.equal(report.dailyQuotes.structurallyComplete, true);
  assert.equal(report.sourceBundleHashes.hashesRecomputed, true);
  assert.equal(report.sourceBundleHashes.suppliedSourceHashMatchesClaims, true);
});

test("accepts pinned Sanskrit Wikisource page URLs and rejects other URLs", () => {
  const accepted = makeFixture();
  accepted.revisionManifest.source.url =
    "https://sa.wikisource.org/w/index.php?title=Bhagavad_Gita&oldid=1999";
  const acceptedReport = auditPhase8Content(accepted, { asOf: AS_OF });
  assert.ok(
    !acceptedReport.manifest.errors.some((error) =>
      error.includes("Sanskrit Wikisource page"),
    ),
  );

  const rejected = makeFixture();
  rejected.revisionManifest.source.url =
    "https://example.org/wiki/Bhagavad_Gita";
  const rejectedReport = auditPhase8Content(rejected, { asOf: AS_OF });
  assert.ok(
    rejectedReport.manifest.errors.some((error) =>
      error.includes("Sanskrit Wikisource page"),
    ),
  );
});

test("blocks a missing Sanskrit bundle while retaining structural draft results", () => {
  const input = makeFixture();
  input.sanskritBundle = null;
  const report = auditPhase8Content(input, { asOf: AS_OF });
  assert.equal(report.status, "blocked_source_bundle_missing");
  assert.equal(report.structuralErrors, false);
  assert.equal(report.publicationReady, false);
  assert.equal(report.sanskrit.status, "blocked_source_bundle_missing");
  assert.equal(report.translations.structurallyComplete, true);
  assert.equal(report.sourceBundleHashes.hashesRecomputed, false);
  assert.equal(report.sourceBundleHashes.suppliedSourceHashMatchesClaims, null);
});

test("flags altered draft workflow, source coordinates, source snapshots, and Chapter 13 metadata", () => {
  const input = makeFixture();
  const english = input.translations.records.find(
    (record) => record.language === "en",
  );
  english.workflowStatus = "published";
  english.sourceReference = "1.2";
  const hindi = input.translations.records.find(
    (record) => record.language === "hi",
  );
  hindi.sourceSanskrit = "अलग पाठ";
  input.sanskritBundle.edition.numberingConvention =
    "A 701-reference profile with no stated Chapter 13 treatment.";

  const report = auditPhase8Content(input, { asOf: AS_OF });
  assert.equal(report.status, "structural_errors_found");
  assert.equal(report.publicationReady, false);
  assert.ok(
    report.translations.languages.en.recordsWithUnsafeDraftMetadata > 0,
  );
  assert.ok(
    report.translations.languages.en.recordsWithMismatchedSourceReference > 0,
  );
  assert.ok(report.translations.crossLocaleSourceSnapshots.mismatchCount > 0);
  assert.ok(
    report.sanskrit.errors.some((error) =>
      error.includes("numberingConvention"),
    ),
  );
});

test("reports incomplete independent-witness material as pending/blocked, never as verified", () => {
  const input = makeFixture();
  input.independentWitness = {
    schemaVersion: 1,
    witness: {
      slug: "test-witness",
      title: "Synthetic test witness",
      publisher: "Fixture only",
      editionStatement: "Not a real edition",
      sourceUrl: "https://example.invalid/witness",
      sourceRevision: "fixture-only",
      textualBasis: "Synthetic test data",
      numberingConvention: "Fixture coordinates only",
      licenseOrPermission: "No publication permission implied",
      rightsEvidence: "Fixture only",
      accessedAt: AS_OF,
    },
    verses: [input.sanskritBundle.verses[0]],
  };
  const report = auditPhase8Content(input, { asOf: AS_OF });
  assert.equal(report.independentWitness.status, "structural_errors");
  assert.equal(
    report.independentWitness.comparison.summary.comparedReferences,
    0,
  );
  assert.ok(report.independentWitness.missingReferenceCount > 0);
  assert.equal(report.structuralErrors, true);
  assert.equal(report.publicationReady, false);
});

test("detects inconsistent source hashes and invalid audit clocks", () => {
  const input = makeFixture();
  input.translations.sourceBundleSha256 = "b".repeat(64);
  const report = auditPhase8Content(input, { asOf: AS_OF });
  assert.equal(report.status, "structural_errors_found");
  assert.equal(
    report.sourceBundleHashes.suppliedSourceHashMatchesClaims,
    false,
  );
  assert.ok(
    report.sourceBundleHashes.claimsMismatchingSuppliedSource.includes(
      "translations",
    ),
  );
  assert.throws(
    () => auditPhase8Content(makeFixture(), { asOf: "not-a-date" }),
    /asOf must be a valid date-time/,
  );
});

test("flags duplicate daily-quote selections and reports future timestamps separately", () => {
  const input = makeFixture();
  const englishQuotes = input.dailyQuotes.records.filter(
    (record) => record.language === "en",
  );
  englishQuotes[1].dayIndex = englishQuotes[0].dayIndex;
  englishQuotes[1].chapter = englishQuotes[0].chapter;
  englishQuotes[1].verse = englishQuotes[0].verse;
  englishQuotes[1].sourceReference = `${englishQuotes[1].chapter}.${englishQuotes[1].verse}`;
  englishQuotes[1].quote = SCRIPT_TEXT.hi.quote;
  input.dailyQuotes.generatedAt = "2026-12-18T07:39:03.750Z";
  input.sanskritBundle.verification.claimedVerifiedAt =
    "2026-12-20T00:00:00.000Z";

  const report = auditPhase8Content(input, { asOf: AS_OF });
  assert.equal(report.dailyQuotes.languages.en.invalidOrDuplicateDayIndexes, 1);
  assert.equal(report.dailyQuotes.languages.en.duplicateVerseReferences, 1);
  assert.equal(report.dailyQuotes.languages.en.recordsWithoutExpectedScript, 1);
  assert.ok(
    report.timestampWarnings.some(
      (warning) => warning.collection === "dailyQuoteDrafts",
    ),
  );
  assert.ok(
    report.timestampWarnings.some(
      (warning) =>
        warning.collection ===
        "sanskritSourceBundle.verification.claimedVerifiedAt",
    ),
  );
  assert.equal(report.status, "structural_errors_found");
});

test("reports absent required bundles instead of returning a passing partial audit", () => {
  const report = auditPhase8Content(
    { revisionManifest: makeFixture().revisionManifest },
    { asOf: AS_OF },
  );
  assert.equal(report.status, "blocked_source_bundle_missing");
  assert.ok(report.structuralErrors);
  assert.ok(report.missingBundles.includes("translations"));
  assert.ok(report.missingBundles.includes("wordMeanings.te"));
  assert.equal(report.publicationReady, false);
});
