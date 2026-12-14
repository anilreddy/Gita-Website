import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIntegrityReport } from './wikisource-integrity.mjs';

const counts = [47,72,43,42,29,47,30,28,34,42,55,20,34,27,20,24,28,78];
function fixture() {
  const chapters = counts.map((count, index) => ({
    chapter: index + 1,
    title: 'Chapter ' + (index + 1),
    revision: 1000 + index,
    page: 'भगवद्गीता/अध्याय' + (index + 1)
  }));
  const manifest = {
    source: { title: 'Gita index', url: 'https://sa.wikisource.org/wiki/भगवद्गीता', rootRevision: 999 },
    canonicalVerseCounts: counts,
    chapters
  };
  const pages = [{
    pageid: 1,
    title: 'भगवद्गीता',
    revisions: [{ revid: 999, timestamp: '2026-01-01T00:00:00Z', sha1: 'a'.repeat(40), contentmodel: 'wikitext' }]
  }, ...chapters.map((chapter, index) => ({
    pageid: index + 10,
    title: chapter.page,
    revisions: [{
      revid: chapter.revision,
      timestamp: '2026-01-02T00:00:00Z',
      sha1: (index.toString(16).padStart(1, '0') + 'b'.repeat(39)).slice(-40),
      slots: { main: { contentmodel: 'wikitext' } }
    }]
  }))];
  return { manifest, pages };
}

test('verifies all 18 pinned chapter revisions and root index metadata', () => {
  const { manifest, pages } = fixture();
  const report = buildIntegrityReport(manifest, pages, '2026-12-14T00:00:00Z');
  assert.equal(report.status, 'source_revision_mappings_verified');
  assert.equal(report.summary.verifiedChapterMappings, 18);
  assert.equal(report.summary.rootRevisionVerified, true);
  assert.equal(report.summary.publicationReady, false);
  assert.equal(report.chapters[12].canonicalVerseCount, 34);
  assert.equal(report.errors.length, 0);
});

test('blocks a revision that resolves to the wrong page title', () => {
  const { manifest, pages } = fixture();
  pages[5].title = 'भगवद्गीता/अन्यपृष्ठ';
  const report = buildIntegrityReport(manifest, pages);
  assert.equal(report.status, 'blocked_source_integrity_errors');
  assert.ok(report.errors.some((error) => error.includes('belongs to')));
});

test('blocks missing revision fingerprints and timestamps', () => {
  const { manifest, pages } = fixture();
  delete pages[2].revisions[0].sha1;
  delete pages[3].revisions[0].timestamp;
  const report = buildIntegrityReport(manifest, pages);
  assert.ok(report.errors.some((error) => error.includes('SHA-1')));
  assert.ok(report.errors.some((error) => error.includes('timestamp')));
});

test('blocks missing, duplicate, or incomplete manifest chapter mappings', () => {
  const { manifest, pages } = fixture();
  manifest.chapters[1].revision = manifest.chapters[0].revision;
  const report = buildIntegrityReport(manifest, pages);
  assert.ok(report.errors.some((error) => error.includes('duplicate revision ID')));
});
