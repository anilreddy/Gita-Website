export function normalizePageTitle(value) {
  return String(value ?? '').normalize('NFC').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

function seenRevisionId(manifest, revisionId) {
  return (manifest?.chapters ?? []).some((chapter) => Number(chapter.revision) === revisionId);
}

function validateManifest(manifest) {
  const errors = [];
  if (!Array.isArray(manifest?.chapters) || manifest.chapters.length !== 18) {
    errors.push('manifest must contain exactly 18 chapter entries');
  }
  if (!Array.isArray(manifest?.canonicalVerseCounts) || manifest.canonicalVerseCounts.length !== 18) {
    errors.push('manifest must contain 18 canonical verse counts');
  }
  try {
    const sourceUrl = new URL(String(manifest?.source?.url ?? ''));
    if (sourceUrl.protocol !== 'https:' || sourceUrl.hostname !== 'sa.wikisource.org' || !sourceUrl.pathname.startsWith('/wiki/')) {
      errors.push('manifest source URL must be an HTTPS Sanskrit Wikisource page URL');
    }
  } catch {
    errors.push('manifest source URL must be an absolute HTTPS Sanskrit Wikisource page URL');
  }
  const chapters = manifest?.chapters ?? [];
  const seenChapters = new Set();
  const seenRevisions = new Set();
  const seenPages = new Set();
  for (const entry of chapters) {
    if (!Number.isInteger(entry?.chapter) || entry.chapter < 1 || entry.chapter > 18) {
      errors.push('manifest contains an invalid chapter number');
      continue;
    }
    if (seenChapters.has(entry.chapter)) errors.push('manifest contains duplicate chapter ' + entry.chapter);
    seenChapters.add(entry.chapter);
    if (!Number.isInteger(entry.revision) || entry.revision < 1) errors.push('chapter ' + entry.chapter + ' has an invalid revision ID');
    if (seenRevisions.has(entry.revision)) errors.push('manifest contains duplicate revision ID ' + entry.revision);
    seenRevisions.add(entry.revision);
    if (!String(entry.page ?? '').trim()) errors.push('chapter ' + entry.chapter + ' has no expected page title');
    const pageKey = normalizePageTitle(entry.page);
    if (seenPages.has(pageKey)) errors.push('manifest contains duplicate page title ' + pageKey);
    seenPages.add(pageKey);
    const expectedCount = Number(manifest?.canonicalVerseCounts?.[entry.chapter - 1]);
    if (!Number.isInteger(expectedCount) || expectedCount < 1) {
      errors.push('chapter ' + entry.chapter + ' has no valid canonical verse count');
    }
  }
  for (let chapter = 1; chapter <= 18; chapter += 1) {
    if (!seenChapters.has(chapter)) errors.push('manifest is missing chapter ' + chapter);
  }
  return errors;
}

export function buildIntegrityReport(manifest, apiPages, generatedAt = new Date().toISOString()) {
  const errors = validateManifest(manifest);
  const pages = Array.isArray(apiPages) ? apiPages : [];
  const mappings = [];
  for (const entry of manifest?.chapters ?? []) {
    const matches = pages.filter((page) =>
      Array.isArray(page?.revisions) && page.revisions.some((revision) => Number(revision.revid) === entry.revision)
    );
    if (matches.length !== 1) {
      errors.push('chapter ' + entry.chapter + ': revision ' + entry.revision + ' resolved to ' + matches.length + ' pages');
      continue;
    }
    const page = matches[0];
    const revision = page.revisions.find((item) => Number(item.revid) === entry.revision);
    const actualTitle = normalizePageTitle(page.title);
    const expectedTitle = normalizePageTitle(entry.page);
    if (actualTitle !== expectedTitle) {
      errors.push('chapter ' + entry.chapter + ': revision ' + entry.revision +
        ' belongs to "' + actualTitle + '", expected "' + expectedTitle + '"');
    }
    if (!Number.isInteger(Number(page.pageid)) || Number(page.pageid) < 1) {
      errors.push('chapter ' + entry.chapter + ': missing valid page ID');
    }
    if (!revision.timestamp || Number.isNaN(Date.parse(revision.timestamp))) {
      errors.push('chapter ' + entry.chapter + ': revision timestamp is missing or invalid');
    }
    if (!/^[a-f0-9]{40}$/i.test(String(revision.sha1 ?? ''))) {
      errors.push('chapter ' + entry.chapter + ': revision SHA-1 is missing or invalid');
    }
    const contentModel = revision.contentmodel ?? revision.slots?.main?.contentmodel ?? null;
    if (contentModel !== 'wikitext') {
      errors.push('chapter ' + entry.chapter + ': expected wikitext content model, received ' + String(contentModel));
    }
    mappings.push({
      chapter: entry.chapter,
      expectedPageTitle: entry.page,
      actualPageTitle: page.title,
      pageId: Number(page.pageid),
      revisionId: Number(revision.revid),
      revisionTimestamp: revision.timestamp ?? null,
      revisionSha1: revision.sha1 ?? null,
      contentModel,
      revisionUrl: 'https://sa.wikisource.org/w/index.php?oldid=' + entry.revision,
      canonicalVerseCount: Number(manifest.canonicalVerseCounts[entry.chapter - 1])
    });
  }
  mappings.sort((a, b) => a.chapter - b.chapter);
  const expectedRootTitle = decodeURIComponent(new URL(manifest.source.url).pathname.split('/wiki/')[1] ?? '').replace(/_/g, ' ');
  const rootRevision = Number(manifest?.source?.rootRevision);
  if (seenRevisionId(manifest, rootRevision)) errors.push('root revision ID must not duplicate a chapter revision ID');
  const rootMatches = pages.filter((page) =>
    Array.isArray(page?.revisions) && page.revisions.some((revision) => Number(revision.revid) === rootRevision)
  );
  let root = null;
  if (!Number.isInteger(rootRevision) || rootRevision < 1) {
    errors.push('manifest root revision ID is invalid');
  } else if (rootMatches.length !== 1) {
    errors.push('root revision ' + rootRevision + ' resolved to ' + rootMatches.length + ' pages');
  } else {
    const page = rootMatches[0];
    const revision = page.revisions.find((item) => Number(item.revid) === rootRevision);
    if (normalizePageTitle(page.title) !== normalizePageTitle(expectedRootTitle)) {
      errors.push('root revision ' + rootRevision + ' belongs to "' + page.title + '", expected "' + expectedRootTitle + '"');
    }
    root = {
      expectedPageTitle: expectedRootTitle,
      actualPageTitle: page.title,
      pageId: Number(page.pageid),
      revisionId: Number(revision.revid),
      revisionTimestamp: revision.timestamp ?? null,
      revisionSha1: revision.sha1 ?? null,
      revisionUrl: 'https://sa.wikisource.org/w/index.php?oldid=' + rootRevision
    };
    if (!revision.timestamp || Number.isNaN(Date.parse(revision.timestamp))) errors.push('root revision timestamp is missing or invalid');
    if (!/^[a-f0-9]{40}$/i.test(String(revision.sha1 ?? ''))) errors.push('root revision SHA-1 is missing or invalid');
  }
  return {
    schemaVersion: 1,
    generatedAt,
    source: manifest?.source ?? null,
    status: errors.length === 0 ? 'source_revision_mappings_verified' : 'blocked_source_integrity_errors',
    summary: {
      expectedChapterMappings: 18,
      verifiedChapterMappings: mappings.filter((item) => normalizePageTitle(item.expectedPageTitle) === normalizePageTitle(item.actualPageTitle)).length,
      rootRevisionVerified: Boolean(root && normalizePageTitle(root.expectedPageTitle) === normalizePageTitle(root.actualPageTitle)),
      publicationReady: false,
      textualAccuracyVerified: false,
      rightsApproved: false
    },
    root,
    chapters: mappings,
    errors,
    limitations: [
      'This report verifies revision-to-page identity and captures revision metadata only.',
      'It does not verify Sanskrit textual accuracy, IAST quality, editorial lineage, or independent witness agreement.',
      'A successful metadata check does not grant redistribution rights or approve publication.',
      'The pinned revision IDs are immutable identifiers; current page revisions may have changed since they were pinned.'
    ]
  };
}
