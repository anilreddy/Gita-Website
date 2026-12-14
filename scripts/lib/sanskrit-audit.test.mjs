import test from 'node:test';
import assert from 'node:assert/strict';
import { auditBundle, renderReviewCsv, CANONICAL_VERSE_COUNTS } from './sanskrit-audit.mjs';

function fixture() {
  const verses = [];
  for (let chapter = 1; chapter <= 18; chapter += 1) {
    for (let verse = 1; verse <= CANONICAL_VERSE_COUNTS[chapter - 1]; verse += 1) {
      verses.push({
        chapter,
        verse,
        devanagari: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः',
        roman: 'dharmakṣetre kurukṣetre samavetā yuyutsavaḥ'
      });
    }
  }
  return { source: { slug: 'test' }, edition: { slug: 'test' }, verses };
}

test('creates a 700-reference review register and leaves editorial approvals pending', () => {
  const report = auditBundle(fixture());
  assert.equal(report.summary.receivedRecords, 700);
  assert.equal(report.summary.uniqueReferences, 700);
  assert.equal(report.summary.chaptersWithExactCoverage, 18);
  assert.equal(report.summary.editorialApprovalsGranted, 0);
  assert.equal(report.summary.publicationReady, false);
  assert.equal(report.reviewRows.length, 700);
  assert.ok(report.reviewRows.every((row) => row.textReviewStatus === 'pending'));
  assert.ok(report.reviewRows.every((row) => row.iastReviewStatus === 'pending'));
  assert.ok(report.reviewRows.filter((row) => row.chapter === 13)
    .every((row) => row.chapter13ConcordanceStatus === 'pending'));
});

test('flags missing IAST and duplicate references without approving content', () => {
  const bundle = fixture();
  bundle.verses[0].roman = '';
  bundle.verses.push({ ...bundle.verses[0] });
  const report = auditBundle(bundle);
  assert.ok(report.errors.some((error) => error.includes('duplicate reference')));
  assert.ok(report.reviewRows[0].automatedFlags.includes('MISSING_IAST_LATIN_LETTER'));
  assert.equal(report.summary.publicationReady, false);
});

test('CSV escapes commas, quotes and newlines', () => {
  const csv = renderReviewCsv([{
    chapter: 1, verse: 1, reference: '1.1', devanagari: 'श्लोक, "पाठ"',
    iast: 'śloka', automatedFlags: '', independentWitness: '', witnessReference: '',
    variantDisposition: '', reviewer: '', reviewedAt: '', reviewerNotes: 'line one\nline two',
    textReviewStatus: 'pending', iastReviewStatus: 'pending', rightsReviewStatus: 'pending',
    chapter13ConcordanceStatus: 'not_applicable'
  }]);
  assert.ok(csv.includes('"श्लोक, ""पाठ"""'));
  assert.ok(csv.includes('"line one\nline two"'));
});

test('flags source preambles and leading speaker labels retained in verse text', () => {
  const bundle = fixture();
  bundle.verses[0].devanagari = 'ॐ श्रीपरमात्मने नमः अथ प्रथमोऽध्यायः धृतराष्ट्र उवाच धर्मक्षेत्रे कुरुक्षेत्रे';
  bundle.verses[0].roman = 'oṃ śrīparamātmane namaḥ dhṛtarāṣṭra uvāca dharmakṣetre';
  const report = auditBundle(bundle);
  assert.ok(report.reviewRows[0].automatedFlags.includes('SOURCE_PREAMBLE_RESIDUE'));
  assert.ok(report.reviewRows[0].automatedFlags.includes('SPEAKER_LABEL_RESIDUE'));
});
