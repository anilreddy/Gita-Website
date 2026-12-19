import assert from "node:assert/strict";
import test from "node:test";
import {
  LANGUAGE_BY_CODE,
  QUALITY_LANGUAGES,
  getDefaultGenerationLanguages,
  getKnownContentGaps,
  getPhase8AuditLanguages,
  resolveLanguageCodes,
  scriptPatternFor,
} from "./languages.mjs";

test("the central language registry covers every repository locale exactly once", () => {
  const codes = QUALITY_LANGUAGES.map(({ code }) => code);
  assert.deepEqual(codes, ["en", "te", "hi", "kn", "ta", "ml"]);
  assert.equal(new Set(codes).size, codes.length);
  for (const language of QUALITY_LANGUAGES) {
    assert.ok(language.name);
    assert.ok(language.nativeName);
    assert.ok(language.modelEnvSuffix);
    assert.equal(language.validation.requiredScript, language.script);
    assert.ok(language.grammarCriteria.length > 20);
    assert.ok(language.evaluationCriteria.translation.length > 20);
    assert.ok(language.evaluationCriteria.nativeLanguage.length > 20);
    assert.ok(language.evaluationCriteria.semantic.length > 20);
    assert.ok(language.evaluationCriteria.adversarial.length > 20);
    assert.ok(Array.isArray(language.terminologyReviewTerms));
    assert.ok(Array.isArray(language.preferredTerms));
    assert.ok(Array.isArray(language.avoidedTerms));
    assert.equal(language.providerSuitability, "not_benchmarked");
    assert.ok(scriptPatternFor(language).test(language.nativeName));
  }
});

test("language selections use registry defaults, preserve explicit order, and reject duplicates or unknown locales", () => {
  assert.deepEqual(getDefaultGenerationLanguages(), ["en", "te", "hi"]);
  assert.deepEqual(resolveLanguageCodes("default"), ["en", "te", "hi"]);
  assert.deepEqual(resolveLanguageCodes("all"), [
    "en",
    "te",
    "hi",
    "kn",
    "ta",
    "ml",
  ]);
  assert.deepEqual(resolveLanguageCodes("ta,en,kn"), ["ta", "en", "kn"]);
  assert.throws(() => resolveLanguageCodes("en,en"), /duplicates/);
  assert.throws(() => resolveLanguageCodes("xx"), /Unsupported language code/);
  assert.throws(() => resolveLanguageCodes(" , "), /at least one/);
  assert.equal(LANGUAGE_BY_CODE.get("te")?.name, "Telugu");
});

test("phase 8 locales and explicitly unresolved content gaps derive from the same registry", () => {
  assert.deepEqual(getPhase8AuditLanguages(), ["en", "te", "hi"]);
  assert.deepEqual(getKnownContentGaps(), [
    {
      collection: "wordMeanings",
      chapter: 15,
      verse: 13,
      reason:
        "Intentionally withheld; do not invent a replacement Telugu gloss without evidence.",
      language: "te",
    },
  ]);
});

test("Unicode script patterns are reusable, non-global, and language-specific", () => {
  for (const [code, sample] of [
    ["en", "English"],
    ["te", "తెలుగు"],
    ["hi", "हिन्दी"],
    ["kn", "ಕನ್ನಡ"],
    ["ta", "தமிழ்"],
    ["ml", "മലയാളം"],
  ]) {
    const pattern = scriptPatternFor(LANGUAGE_BY_CODE.get(code));
    assert.equal(pattern.global, false);
    assert.equal(pattern.test(sample), true);
    assert.equal(pattern.test(sample), true);
  }
  assert.throws(() => scriptPatternFor(""), /script/);
});
