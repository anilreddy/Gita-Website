import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { loadWordMeaningsBundle } from './word-meanings-bundle.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// Word meanings live in the split server-only bundle since the
// draft-bundle leak fix (source.json + chunks/chunk-NNN.json); the
// per-locale static files were deleted and the single 7 MB
// drafts.bundle.json is not checked in.
const canonicalBundle = await loadWordMeaningsBundle(
  resolve(root, 'data/word-meanings'),
);
const bundleFor = (locale) => ({
  ...canonicalBundle,
  records: canonicalBundle.records.filter((record) => record.language === locale),
});
const expectedCounts = { en: 700, hi: 700, te: 699 };

for (const [locale, expectedCount] of Object.entries(expectedCounts)) {
  test(`${locale} word-meaning draft bundle is complete and review-gated`, () => {
    const bundle = bundleFor(locale);
    assert.equal(bundle.contentType, 'word_meanings');
    assert.equal(bundle.records.length, expectedCount);
    assert.equal(bundle.source.rightsReviewStatus, 'pending');

    const keys = new Set();
    for (const record of bundle.records) {
      const key = `${record.chapter}:${record.verse}:${record.language}`;
      assert.equal(record.language, locale);
      assert.equal(keys.has(key), false, `duplicate record ${key}`);
      keys.add(key);
      assert.equal(record.workflowStatus, 'draft');
      assert.equal(record.reviewStatus, 'pending');
      assert.equal(record.isAiAssisted, true);
      assert.ok(Array.isArray(record.items) && record.items.length > 0);
      assert.deepEqual(record.items.map((item) => item.wordOrder), record.items.map((_, index) => index + 1));
      for (const item of record.items) {
        assert.equal(typeof item.sanskritWord, 'string');
        assert.ok(item.sanskritWord.length > 0);
        assert.equal(typeof item.localizedMeaning, 'string');
        assert.ok(item.localizedMeaning.trim().length > 0);
      }
    }
  });
}

test('Telugu 15.13 remains explicitly unavailable rather than inventing a gloss', () => {
  const bundle = bundleFor('te');
  assert.equal(bundle.records.some((record) => record.chapter === 15 && record.verse === 13), false);
});
