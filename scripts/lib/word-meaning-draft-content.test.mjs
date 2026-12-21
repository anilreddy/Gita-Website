import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { loadWordMeaningsBundle } from './word-meanings-bundle.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const canonicalBundle = await loadWordMeaningsBundle(
  resolve(root, 'data/word-meanings/drafts.bundle.json'),
);
const bundleFor = (locale) => ({
  ...canonicalBundle,
  records: canonicalBundle.records.filter((record) => record.language === locale),
});
const expectedCounts = { en: 700, hi: 700, te: 700 };

for (const [locale, expectedCount] of Object.entries(expectedCounts)) {
  test(`${locale} checked-in word-meaning records are valid and review-gated`, () => {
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
      const wordOrders = record.items.map((item) => item.wordOrder);
      assert.ok(wordOrders.every((order, index) => Number.isInteger(order) && order > 0 && (index === 0 || order > wordOrders[index - 1])), `wordOrder must be positive and strictly increasing for ${key}`);
      for (const item of record.items) {
        assert.equal(typeof item.sanskritWord, 'string');
        assert.ok(item.sanskritWord.length > 0);
        assert.equal(typeof item.localizedMeaning, 'string');
        assert.ok(item.localizedMeaning.trim().length > 0);
      }
    }
  });
}

test('Telugu 15.13 includes the corrected भूत्वा gloss and remains review-gated', () => {
  const bundle = bundleFor('te');
  const record = bundle.records.find((entry) => entry.chapter === 15 && entry.verse === 13);
  assert.ok(record, 'Telugu 15.13 must be present in the complete bundle');
  const item = record.items.find((entry) => entry.sanskritWord === 'भूत्वा');
  assert.ok(item, 'भूत्वा must be present');
  assert.equal(item.transliteration, 'bhūtvā');
  assert.equal(item.localizedMeaning, 'అయి; రూపంలో ఉండి');
  assert.equal(record.workflowStatus, 'draft');
  assert.equal(record.reviewStatus, 'pending');
});
