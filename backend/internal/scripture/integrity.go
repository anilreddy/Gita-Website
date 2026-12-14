package scripture

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrImportNotFound = errors.New("scripture import not found")

func DatabaseIntegrity(ctx context.Context, pool *pgxpool.Pool, requestedImportID int64) (DatabaseReport, error) {
	report := DatabaseReport{
		Status:             "no_import",
		ExpectedReferences: 700,
		MissingReferences:  make([]Reference, 0, 700),
		ChapterCoverage:    make([]ChapterIntegrity, 0, 18),
	}

	var importID, editionID int64
	var status, editionSlug, editionStatus, rightsStatus string
	var recordCount int
	var startedAt time.Time
	query := `
		SELECT run.import_id, run.edition_id, run.status::text, run.record_count,
		       run.started_at, edition.slug, edition.verification_status::text, source.rights_status::text
		FROM scripture_import_runs AS run
		JOIN scripture_editions AS edition ON edition.edition_id = run.edition_id
		JOIN scripture_sources AS source ON source.source_id = edition.source_id`
	var err error
	if requestedImportID > 0 {
		err = pool.QueryRow(ctx, query+` WHERE run.import_id = $1`, requestedImportID).
			Scan(&importID, &editionID, &status, &recordCount, &startedAt, &editionSlug, &editionStatus, &rightsStatus)
	} else {
		err = pool.QueryRow(ctx, query+` ORDER BY run.started_at DESC, run.import_id DESC LIMIT 1`).
			Scan(&importID, &editionID, &status, &recordCount, &startedAt, &editionSlug, &editionStatus, &rightsStatus)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		for chapter := 1; chapter <= 18; chapter++ {
			expected := CanonicalVerseCounts[chapter]
			report.ChapterCoverage = append(report.ChapterCoverage, ChapterIntegrity{Chapter: chapter, Expected: expected, Missing: expected})
			for verse := 1; verse <= expected; verse++ {
				report.MissingReferences = append(report.MissingReferences, Reference{Chapter: chapter, Verse: verse})
			}
		}
		if requestedImportID > 0 {
			return report, fmt.Errorf("%w: %d", ErrImportNotFound, requestedImportID)
		}
		if err := pool.QueryRow(ctx, `SELECT count(*)::integer FROM scripture_import_records AS record JOIN scripture_publications AS publication ON publication.import_id = record.import_id AND publication.edition_id = record.edition_id WHERE publication.status = 'published'`).Scan(&report.PublishedReferences); err != nil {
			return DatabaseReport{}, fmt.Errorf("count published scripture references: %w", err)
		}
		return report, nil
	}
	if err != nil {
		return DatabaseReport{}, fmt.Errorf("read scripture import: %w", err)
	}

	report.ImportID = &importID
	report.EditionSlug = &editionSlug
	report.ImportStatus = status
	report.EditionVerified = editionStatus == "verified"
	report.ReceivedRecords = recordCount
	report.StartedAt = &startedAt
	report.RightsApproved = rightsStatus == "approved"

	if err := pool.QueryRow(ctx, `
		SELECT count(*)::integer, count(DISTINCT (chapter_number, verse_number))::integer
		FROM scripture_import_records WHERE import_id = $1 AND edition_id = $2`, importID, editionID,
	).Scan(&report.ReceivedRecords, &report.UniqueReferences); err != nil {
		return DatabaseReport{}, fmt.Errorf("count scripture import records: %w", err)
	}
	if err := pool.QueryRow(ctx, `
		SELECT count(*)::integer FROM scripture_import_records AS record
		JOIN scripture_verse_revisions AS revision ON revision.revision_id = record.revision_id
		WHERE record.import_id = $1 AND record.edition_id = $2 AND revision.verification_status <> 'verified'`, importID, editionID,
	).Scan(&report.UnverifiedRecords); err != nil {
		return DatabaseReport{}, fmt.Errorf("count unverified scripture revisions: %w", err)
	}
	if err := pool.QueryRow(ctx, `
		SELECT count(*)::integer FROM scripture_import_records AS record
		JOIN scripture_publications AS publication ON publication.import_id = record.import_id AND publication.edition_id = record.edition_id
		WHERE publication.status = 'published' AND record.import_id = $1 AND record.edition_id = $2`,
		importID, editionID,
	).Scan(&report.PublishedReferences); err != nil {
		return DatabaseReport{}, fmt.Errorf("count published scripture references: %w", err)
	}

	coverageRows, err := pool.Query(ctx, `
		SELECT chapter.number, chapter.verse_count, count(record.verse_number)::integer,
		       (chapter.verse_count - count(record.verse_number))::integer
		FROM chapters AS chapter
		LEFT JOIN scripture_import_records AS record
		  ON record.import_id = $1 AND record.edition_id = $2 AND record.chapter_number = chapter.number
		GROUP BY chapter.number, chapter.verse_count ORDER BY chapter.number`, importID, editionID)
	if err != nil {
		return DatabaseReport{}, fmt.Errorf("read scripture chapter coverage: %w", err)
	}
	for coverageRows.Next() {
		var chapter ChapterIntegrity
		if err := coverageRows.Scan(&chapter.Chapter, &chapter.Expected, &chapter.Received, &chapter.Missing); err != nil {
			coverageRows.Close()
			return DatabaseReport{}, fmt.Errorf("scan scripture chapter coverage: %w", err)
		}
		report.ChapterCoverage = append(report.ChapterCoverage, chapter)
	}
	if err := coverageRows.Err(); err != nil {
		coverageRows.Close()
		return DatabaseReport{}, fmt.Errorf("iterate scripture chapter coverage: %w", err)
	}
	coverageRows.Close()

	missingRows, err := pool.Query(ctx, `
		SELECT chapter.number, reference.verse_number::integer
		FROM chapters AS chapter
		CROSS JOIN LATERAL generate_series(1, chapter.verse_count) AS reference(verse_number)
		LEFT JOIN scripture_import_records AS record
		  ON record.import_id = $1 AND record.edition_id = $2
		 AND record.chapter_number = chapter.number AND record.verse_number = reference.verse_number
		WHERE record.import_id IS NULL
		ORDER BY chapter.number, reference.verse_number`, importID, editionID)
	if err != nil {
		return DatabaseReport{}, fmt.Errorf("find missing scripture references: %w", err)
	}
	for missingRows.Next() {
		var ref Reference
		if err := missingRows.Scan(&ref.Chapter, &ref.Verse); err != nil {
			missingRows.Close()
			return DatabaseReport{}, fmt.Errorf("scan missing scripture reference: %w", err)
		}
		report.MissingReferences = append(report.MissingReferences, ref)
	}
	if err := missingRows.Err(); err != nil {
		missingRows.Close()
		return DatabaseReport{}, fmt.Errorf("iterate missing scripture references: %w", err)
	}
	missingRows.Close()

	report.Status = "blocked"
	if status == "rejected" {
		report.Status = "rejected"
	} else if status == "validated" && recordCount == 700 && report.ReceivedRecords == 700 &&
		report.UniqueReferences == 700 && len(report.MissingReferences) == 0 && report.UnverifiedRecords == 0 &&
		report.RightsApproved && report.EditionVerified && report.PublishedReferences == 700 {
		report.Status = "published"
	} else if status == "validated" && recordCount == 700 && report.ReceivedRecords == 700 &&
		report.UniqueReferences == 700 && len(report.MissingReferences) == 0 {
		report.Status = "ready_for_review"
	} else if report.ReceivedRecords != recordCount {
		report.Status = "incomplete_import"
	}
	return report, nil
}
