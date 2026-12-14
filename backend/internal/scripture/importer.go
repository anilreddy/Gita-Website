package scripture

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type StageResult struct {
	ImportID      int64  `json:"importId"`
	BundleSHA256  string `json:"bundleSha256"`
	RecordCount   int    `json:"recordCount"`
	Status        string `json:"status"`
	AlreadyStaged bool   `json:"alreadyStaged"`
	Published     bool   `json:"published"`
}

type ChapterIntegrity struct {
	Chapter  int `json:"chapter"`
	Expected int `json:"expected"`
	Received int `json:"received"`
	Missing  int `json:"missing"`
}

type DatabaseReport struct {
	Status              string             `json:"status"`
	ImportID            *int64             `json:"importId,omitempty"`
	EditionSlug         *string            `json:"editionSlug,omitempty"`
	ImportStatus        string             `json:"importStatus,omitempty"`
	EditionVerified     bool               `json:"editionVerified"`
	ExpectedReferences  int                `json:"expectedReferences"`
	ReceivedRecords     int                `json:"receivedRecords"`
	UniqueReferences    int                `json:"uniqueReferences"`
	PublishedReferences int                `json:"publishedReferences"`
	UnverifiedRecords   int                `json:"unverifiedRecords"`
	RightsApproved      bool               `json:"rightsApproved"`
	MissingReferences   []Reference        `json:"missingReferences"`
	ChapterCoverage     []ChapterIntegrity `json:"chapterCoverage"`
	StartedAt           *time.Time         `json:"startedAt,omitempty"`
}

// StageImport records a complete, validated bundle in one database
// transaction. The importer never approves rights, verifies text, publishes,
// or updates an existing revision. Re-running the same bundle is idempotent.
func StageImport(ctx context.Context, pool *pgxpool.Pool, bundle Bundle, actor string) (StageResult, error) {
	actor = stringsTrim(actor)
	if actor == "" {
		return StageResult{}, errors.New("actor is required")
	}
	if len(actor) > 80 || strings.ContainsAny(actor, "\r\n\x00") {
		return StageResult{}, errors.New("actor must be at most 80 bytes and contain no line breaks or NUL characters")
	}
	report := Validate(bundle)
	if !report.Valid {
		return StageResult{}, fmt.Errorf("bundle validation failed: %d error(s)", len(report.Errors)+len(report.MissingReferences)+len(report.DuplicateReferences)+len(report.InvalidReferences)+len(report.EmptyText)+len(report.NonNFCText)+len(report.MissingDevanagari)+len(report.InvalidDevanagari)+len(report.InvalidRoman))
	}
	bundleHash, err := BundleSHA256(bundle)
	if err != nil {
		return StageResult{}, err
	}
	reportJSON, err := json.Marshal(report)
	if err != nil {
		return StageResult{}, fmt.Errorf("encode validation report: %w", err)
	}
	claimJSON, err := json.Marshal(bundle.Verification)
	if err != nil {
		return StageResult{}, fmt.Errorf("encode verification claim: %w", err)
	}
	type stagedVerse struct {
		Chapter         int    `json:"chapter"`
		Verse           int    `json:"verse"`
		Devanagari      string `json:"devanagari"`
		Roman           string `json:"roman"`
		SourceReference string `json:"source_reference"`
		ContentHash     string `json:"content_hash"`
	}
	stagedVerses := make([]stagedVerse, 0, len(bundle.Verses))
	for _, record := range bundle.Verses {
		stagedVerses = append(stagedVerses, stagedVerse{
			Chapter: record.Chapter, Verse: record.Verse, Devanagari: record.Devanagari,
			Roman: record.Roman, SourceReference: record.SourceReference, ContentHash: VerseSHA256(record),
		})
	}
	verseJSON, err := json.Marshal(stagedVerses)
	if err != nil {
		return StageResult{}, fmt.Errorf("encode verse rows: %w", err)
	}

	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.Serializable})
	if err != nil {
		return StageResult{}, fmt.Errorf("begin scripture import: %w", err)
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(728140622)`); err != nil {
		return StageResult{}, fmt.Errorf("lock scripture imports: %w", err)
	}

	sourceID, err := ensureSource(ctx, tx, bundle.Source, actor)
	if err != nil {
		return StageResult{}, err
	}
	editionID, err := ensureEdition(ctx, tx, sourceID, bundle.Edition, actor)
	if err != nil {
		return StageResult{}, err
	}

	var importID int64
	var status string
	var startedAt time.Time
	err = tx.QueryRow(ctx, `
		INSERT INTO scripture_import_runs (
			edition_id, bundle_sha256, importer_version, status, source_revision,
			record_count, validation_report, verification_claim, created_by, finished_at
		) VALUES ($1, $2, $3, 'validated', $4, $5, $6::jsonb, $7::jsonb, $8, now())
		ON CONFLICT (edition_id, bundle_sha256) DO NOTHING
		RETURNING import_id, status::text, started_at`,
		editionID, bundleHash, ImporterVersion, bundle.Edition.SourceRevision,
		len(bundle.Verses), string(reportJSON), string(claimJSON), actor,
	).Scan(&importID, &status, &startedAt)
	alreadyStaged := false
	if errors.Is(err, pgx.ErrNoRows) {
		alreadyStaged = true
		err = tx.QueryRow(ctx, `
			SELECT import_id, status::text, started_at
			FROM scripture_import_runs WHERE edition_id = $1 AND bundle_sha256 = $2`,
			editionID, bundleHash,
		).Scan(&importID, &status, &startedAt)
	}
	if err != nil {
		return StageResult{}, fmt.Errorf("create scripture import run: %w", err)
	}
	if alreadyStaged {
		if err := tx.Commit(ctx); err != nil {
			return StageResult{}, fmt.Errorf("finish idempotent scripture import: %w", err)
		}
		return StageResult{ImportID: importID, BundleSHA256: bundleHash, RecordCount: len(bundle.Verses), Status: status, AlreadyStaged: true, Published: false}, nil
	}

	rows, err := tx.Query(ctx, `
		WITH incoming AS (
			SELECT item.chapter AS chapter_number,
			       item.verse AS verse_number,
			       item.devanagari AS devanagari_text,
			       item.roman AS roman_text,
			       item.content_hash AS content_sha256
			FROM jsonb_to_recordset($1::jsonb) AS item(chapter INTEGER, verse INTEGER, devanagari TEXT, roman TEXT, source_reference TEXT, content_hash TEXT)
		), inserted AS (
			INSERT INTO scripture_verse_revisions (
				edition_id, chapter_number, verse_number, revision_number,
				devanagari_text, roman_text, content_sha256, created_by
			)
			SELECT $2, incoming.chapter_number, incoming.verse_number,
			       COALESCE((SELECT max(previous.revision_number) FROM scripture_verse_revisions AS previous
			                 WHERE previous.edition_id = $2 AND previous.chapter_number = incoming.chapter_number
			                   AND previous.verse_number = incoming.verse_number), 0) + 1,
			       incoming.devanagari_text, incoming.roman_text, incoming.content_sha256, $3
			FROM incoming
			ON CONFLICT (edition_id, chapter_number, verse_number, content_sha256) DO NOTHING
			RETURNING revision_id, edition_id, chapter_number, verse_number, content_sha256
		)
		SELECT revision_id, edition_id, chapter_number, verse_number, content_sha256 FROM inserted
		UNION ALL
		SELECT revision.revision_id, revision.edition_id, revision.chapter_number, revision.verse_number, revision.content_sha256
		FROM scripture_verse_revisions AS revision
		JOIN incoming ON incoming.chapter_number = revision.chapter_number
		  AND incoming.verse_number = revision.verse_number AND incoming.content_sha256 = revision.content_sha256
		WHERE revision.edition_id = $2
		  AND NOT EXISTS (SELECT 1 FROM inserted WHERE inserted.revision_id = revision.revision_id)
		ORDER BY chapter_number, verse_number`,
		string(verseJSON), editionID, actor,
	)
	if err != nil {
		return StageResult{}, fmt.Errorf("insert scripture verse revisions: %w", err)
	}
	defer rows.Close()

	type revisionKey struct{ chapter, verse int16 }
	revisionIDs := make(map[revisionKey]int64, len(bundle.Verses))
	for rows.Next() {
		var revisionID int64
		var rowEditionID int64
		var chapter, verse int16
		var contentHash string
		if err := rows.Scan(&revisionID, &rowEditionID, &chapter, &verse, &contentHash); err != nil {
			return StageResult{}, fmt.Errorf("read imported revisions: %w", err)
		}
		if rowEditionID != editionID || contentHash == "" {
			return StageResult{}, errors.New("import returned an inconsistent scripture revision")
		}
		revisionIDs[revisionKey{chapter: chapter, verse: verse}] = revisionID
	}
	if err := rows.Err(); err != nil {
		return StageResult{}, fmt.Errorf("iterate imported revisions: %w", err)
	}
	if len(revisionIDs) != len(bundle.Verses) {
		return StageResult{}, fmt.Errorf("revision mapping returned %d of %d references", len(revisionIDs), len(bundle.Verses))
	}

	batch := &pgx.Batch{}
	for _, record := range bundle.Verses {
		key := revisionKey{chapter: int16(record.Chapter), verse: int16(record.Verse)}
		revisionID, exists := revisionIDs[key]
		if !exists {
			return StageResult{}, fmt.Errorf("no immutable revision found for %d:%d", record.Chapter, record.Verse)
		}
		batch.Queue(`
			INSERT INTO scripture_import_records (import_id, edition_id, chapter_number, verse_number, revision_id, source_reference)
			VALUES ($1, $2, $3, $4, $5, $6)`,
			importID, editionID, key.chapter, key.verse, revisionID, nullableString(record.SourceReference),
		)
	}
	batchResults := tx.SendBatch(ctx, batch)
	for range bundle.Verses {
		if _, err := batchResults.Exec(); err != nil {
			_ = batchResults.Close()
			return StageResult{}, fmt.Errorf("map imported reference: %w", err)
		}
	}
	if err := batchResults.Close(); err != nil {
		return StageResult{}, fmt.Errorf("finish reference mapping: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return StageResult{}, fmt.Errorf("commit scripture import: %w", err)
	}
	return StageResult{ImportID: importID, BundleSHA256: bundleHash, RecordCount: len(bundle.Verses), Status: status, AlreadyStaged: false, Published: false}, nil
}

func ensureSource(ctx context.Context, tx pgx.Tx, source SourceMetadata, actor string) (int64, error) {
	var id int64
	err := tx.QueryRow(ctx, `
		INSERT INTO scripture_sources (
			slug, title, source_url, publisher, authors, citation, license_name,
			license_url, attribution_text, rights_evidence, rights_status, created_by
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11)
		ON CONFLICT (slug) DO NOTHING
		RETURNING source_id`,
		source.Slug, source.Title, source.URL, source.Publisher, source.Authors,
		source.Citation, source.License, nullableString(source.LicenseURL), source.Attribution, source.RightsEvidence, actor,
	).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, fmt.Errorf("register scripture source: %w", err)
	}

	var existing SourceMetadata
	var licenseURL *string
	err = tx.QueryRow(ctx, `
		SELECT source_id, slug, title, source_url, publisher, authors, citation,
		       license_name, license_url, attribution_text, rights_evidence
		FROM scripture_sources WHERE slug = $1`, source.Slug,
	).Scan(&id, &existing.Slug, &existing.Title, &existing.URL, &existing.Publisher,
		&existing.Authors, &existing.Citation, &existing.License, &licenseURL,
		&existing.Attribution, &existing.RightsEvidence)
	if err != nil {
		return 0, fmt.Errorf("read registered scripture source: %w", err)
	}
	existing.LicenseURL = valueOrEmpty(licenseURL)
	if !sameSource(existing, source) {
		return 0, fmt.Errorf("source slug %q is already registered with different immutable provenance; use a new slug and review the change", source.Slug)
	}
	return id, nil
}

func ensureEdition(ctx context.Context, tx pgx.Tx, sourceID int64, edition EditionMetadata, actor string) (int64, error) {
	var publicationYear *int16
	if edition.PublicationYear > 0 {
		year := int16(edition.PublicationYear)
		publicationYear = &year
	}
	var id int64
	err := tx.QueryRow(ctx, `
		INSERT INTO scripture_editions (
			source_id, slug, title, edition_statement, publisher, publication_year,
			reference, reference_url, source_revision, textual_basis,
			numbering_convention, transliteration_scheme, created_by
		) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'IAST',$12)
		ON CONFLICT (slug) DO NOTHING
		RETURNING edition_id`,
		sourceID, edition.Slug, edition.Title, edition.EditionStatement, edition.Publisher,
		publicationYear, edition.Reference, nullableString(edition.ReferenceURL), edition.SourceRevision,
		edition.TextualBasis, edition.NumberingConvention, actor,
	).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, fmt.Errorf("register scripture edition: %w", err)
	}

	var existing EditionMetadata
	var existingSourceID int64
	var existingYear *int16
	var referenceURL *string
	err = tx.QueryRow(ctx, `
		SELECT edition_id, source_id, slug, title, edition_statement, publisher,
		       publication_year, reference, reference_url, source_revision,
		       textual_basis, numbering_convention, transliteration_scheme
		FROM scripture_editions WHERE slug = $1`, edition.Slug,
	).Scan(&id, &existingSourceID, &existing.Slug, &existing.Title, &existing.EditionStatement,
		&existing.Publisher, &existingYear, &existing.Reference, &referenceURL, &existing.SourceRevision,
		&existing.TextualBasis, &existing.NumberingConvention, &existing.TransliterationScheme)
	if err != nil {
		return 0, fmt.Errorf("read registered scripture edition: %w", err)
	}
	existing.ReferenceURL = valueOrEmpty(referenceURL)
	if existingYear != nil {
		existing.PublicationYear = int(*existingYear)
	}
	if existingSourceID != sourceID || existing != edition {
		return 0, fmt.Errorf("edition slug %q is already registered with different immutable bibliographic metadata; use a new slug and review the change", edition.Slug)
	}
	return id, nil
}

func nullableString(value string) any {
	if value == "" {
		return nil
	}
	return value
}

func valueOrEmpty(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func stringsTrim(value string) string {
	return strings.TrimSpace(value)
}

func sameSource(left, right SourceMetadata) bool {
	return left.Slug == right.Slug && left.Title == right.Title && left.URL == right.URL &&
		left.Publisher == right.Publisher && slices.Equal(left.Authors, right.Authors) &&
		left.Citation == right.Citation && left.License == right.License &&
		left.LicenseURL == right.LicenseURL && left.Attribution == right.Attribution &&
		left.RightsEvidence == right.RightsEvidence
}
