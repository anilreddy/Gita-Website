import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditTranslationBundle,
  renderTranslationReviewCsv,
  CANONICAL_VERSE_COUNTS,
  EXPECTED_VERSE_COUNT,
  SUPPORTED_TRANSLATION_LANGUAGES
} from './translation-draft-audit.mjs';

function fixture() {
  const languages = SUPPORTED_TRANSLATION_LANGUAGES.map((language) => ({
    ...language,
    translationMethod: 'original_ai_assisted_draft'
  }));
  const records = [];
  for (const { code } of SUPPORTED_TRANSLATION_LANGUAGES) {
    for (let chapter = 1; chapter <= 18; chapter += 1) {
      for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
        records.push({
          chapter,
          verse,
          language: code,
          text: `Test-only draft for ${chapter}.${verse} (${code})`,
          contentOrigin: 'original_ai_assisted_draft',
          workflowStatus: 'draft',
          reviewStatus: 'pending',
          isAiAssisted: true,
          reviewer: null,
          reviewedAt: null
        });
      }
    }
  }
  return {
    schemaVersion: 1,
    translationMethod: 'original_ai_assisted_draft',
    source: {
      editionTitle: 'Test fixture only',
      sourceUrl: 'https://example.invalid/test-fixture',
      sourceRevision: 'test-only',
      sourceLicense: 'test-only; not a publication licence',
      sourceAttribution: 'Test fixture only',
      rightsReviewStatus: 'pending'
    },
    languages,
    records
  };
}

test('validates exactly 700 draft references in each of the six locales', () => {
  const report = auditTranslationBundle(fixture());
  assert.equal(EXPECTED_VERSE_COUNT, 700);
  assert.equal(report.summary.expectedRecords, 4200);
  assert.equal(report.summary.receivedRecords, 4200);
  assert.equal(report.summary.completeLanguages, 6);
  assert.equal(report.summary.structurallyComplete, true);
  assert.equal(report.summary.publicationReady, false);
  assert.equal(report.summary.humanReviewRequired, true);
  assert.deepEqual(report.errors, []);
  assert.equal(report.reviewRows.length, 4200);
});


test('audits a phased bundle containing only English, Telugu and Hindi', () => {
  const bundle = fixture();
  const selected = new Set(['en', 'te', 'hi']);
  bundle.languages = bundle.languages.filter(({ code }) => selected.has(code));
  bundle.records = bundle.records.filter(({ language }) => selected.has(language));
  const report = auditTranslationBundle(bundle);
  assert.equal(report.summary.expectedLanguages, 3);
  assert.deepEqual(report.summary.selectedLanguageCodes, ['en', 'hi', 'te']);
  assert.equal(report.summary.expectedRecords, 2100);
  assert.equal(report.summary.receivedRecords, 2100);
  assert.equal(report.summary.completeLanguages, 3);
  assert.equal(report.summary.structurallyComplete, true);
  assert.deepEqual(report.errors, []);
});

test('rejects missing and duplicate references', () => {
  const bundle = fixture();
  bundle.records.pop();
  bundle.records.push({ ...bundle.records[0] });
  const report = auditTranslationBundle(bundle);
  assert.ok(report.errors.some((error) => error.includes('Duplicate translation record')));
  assert.ok(report.errors.some((error) => error.includes('missing 1 canonical verse')));
  assert.equal(report.summary.structurallyComplete, false);
});

test('rejects unsupported locales, blank text, and non-draft approval claims', () => {
  const bundle = fixture();
  bundle.records[0].text = ' ';
  bundle.records[1].language = 'fr';
  bundle.records[2].reviewStatus = 'approved';
  bundle.records[3].workflowStatus = 'published';
  bundle.records[4].isAiAssisted = false;
  const report = auditTranslationBundle(bundle);
  assert.ok(report.errors.some((error) => error.includes('empty translation text')));
  assert.ok(report.errors.some((error) => error.includes('unsupported')));
  assert.ok(report.errors.some((error) => error.includes('reviewStatus=pending')));
  assert.ok(report.errors.some((error) => error.includes('workflowStatus=draft')));
  assert.ok(report.errors.some((error) => error.includes('isAiAssisted=true')));
  assert.equal(report.summary.publicationReady, false);
});

test('refuses a source marked as rights-blocked', () => {
  const bundle = fixture();
  bundle.source.rightsReviewStatus = 'blocked';
  const report = auditTranslationBundle(bundle);
  assert.ok(report.errors.some((error) => error.includes('Source rights are blocked')));
});

test('CSV escapes commas, quotes and newlines', () => {
  const csv = renderTranslationReviewCsv([{
    chapter: 1, verse: 1, reference: '1.1', language: 'en',
    text: 'meaning, with "quotes"\nand newline',
    contentOrigin: 'original_ai_assisted_draft',
    workflowStatus: 'draft', reviewStatus: 'pending', reviewer: '', reviewedAt: ''
  }]);
  assert.ok(csv.includes('"meaning, with ""quotes""\nand newline"'));
});
