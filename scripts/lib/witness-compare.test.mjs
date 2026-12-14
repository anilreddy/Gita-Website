import test from 'node:test';
import assert from 'node:assert/strict';
import { compareWitnessBundles, renderComparisonCsv, CANONICAL_VERSE_COUNTS } from './witness-compare.mjs';

function bundle() {
  const verses = [];
  for (let chapter = 1; chapter <= 18; chapter += 1) {
    for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
      verses.push({ chapter, verse, devanagari: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः' });
    }
  }
  return { edition: { slug: 'primary' }, verses };
}
function witnessFrom(primary) {
  return { witness: { slug: 'test-witness', title: 'Test witness', sourceUrl: 'https://example.org/witness', editionStatement: 'Fixture only', publisher: 'Fixture publisher', sourceRevision: 'fixture-revision', textualBasis: 'Synthetic test data', numberingConvention: 'Website canonical 700 references', licenseOrPermission: 'Test fixture only', rightsEvidence: 'Not a real witness; tests only', accessedAt: '2026-12-14T00:00:00Z' }, verses: primary.verses.map((row) => ({ ...row })) };
}

test('compares all 700 references and leaves every disposition pending', () => {
  const primary = bundle();
  const witness = witnessFrom(primary);
  const report = compareWitnessBundles(primary, witness);
  assert.equal(report.status, 'comparison_generated_pending_human_review');
  assert.equal(report.summary.comparedReferences, 700);
  assert.equal(report.summary.exact_match, 700);
  assert.equal(report.summary.humanDispositionsCompleted, 0);
  assert.equal(report.summary.publicationReady, false);
  assert.ok(report.comparisons.every((row) => row.reviewerDisposition === 'pending'));
});

test('distinguishes punctuation, orthographic, and textual differences', () => {
  const primary = bundle();
  const witness = witnessFrom(primary);
  witness.verses[0].devanagari = 'धर्मक्षेत्रे, कुरुक्षेत्रे समवेता युयुत्सवः';
  primary.verses[1].devanagari = 'कं';
  witness.verses[1].devanagari = 'कँ';
  witness.verses[2].devanagari = 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता योद्धारः';
  const report = compareWitnessBundles(primary, witness);
  assert.equal(report.comparisons[0].classification, 'punctuation_or_spacing_only');
  assert.equal(report.comparisons[1].classification, 'orthographic_variant_review');
  assert.equal(report.comparisons[2].classification, 'textual_difference_review');
});

test('blocks incomplete or duplicate witness references', () => {
  const primary = bundle();
  const witness = witnessFrom(primary);
  witness.verses.pop();
  witness.verses.push({ ...witness.verses[0] });
  const report = compareWitnessBundles(primary, witness);
  assert.equal(report.status, 'blocked_invalid_input');
  assert.ok(report.errors.some((error) => error.includes('duplicate reference')));
  assert.equal(report.comparisons.length, 0);
});

test('CSV escapes text fields', () => {
  const csv = renderComparisonCsv([{
    chapter: 1, verse: 1, reference: '1.1', classification: 'textual_difference_review',
    primaryText: 'पाठ, "एक"', witnessText: 'पाठ', primaryTextSHA256: 'a', witnessTextSHA256: 'b',
    reviewerDisposition: 'pending', reviewer: '', reviewedAt: '', notes: 'line one\nline two'
  }]);
  assert.ok(csv.includes('"पाठ, ""एक"""'));
  assert.ok(csv.includes('"line one\nline two"'));
});
