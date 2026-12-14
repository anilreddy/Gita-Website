package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

const publishedScriptureSelect = `
SELECT revision.chapter_number, revision.verse_number, revision.devanagari_text, revision.roman_text,
       translation.translation, translation.source_name,
       edition.slug, edition.title, edition.edition_statement, edition.publisher,
       edition.publication_year, edition.reference, edition.reference_url,
       edition.source_revision, edition.textual_basis, edition.numbering_convention,
       edition.transliteration_scheme,
       source.title, source.source_url, source.publisher, source.authors, source.citation,
       source.license_name, source.license_url, source.attribution_text,
       revision.verification_method, revision.verified_by, revision.verified_at,
       import_record.source_reference
FROM scripture_publications AS publication
JOIN scripture_import_runs AS import_run
  ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
JOIN scripture_import_records AS import_record
  ON import_record.import_id = import_run.import_id AND import_record.edition_id = import_run.edition_id
JOIN scripture_verse_revisions AS revision
  ON revision.revision_id = import_record.revision_id
JOIN scripture_editions AS edition
  ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
JOIN scripture_sources AS source
  ON source.source_id = edition.source_id AND source.rights_status = 'approved'
LEFT JOIN LATERAL (
  SELECT translation.translation, translation.source_name
  FROM verse_translations AS translation
  JOIN editorial_content_items AS editorial
    ON editorial.content_id = translation.content_id
   AND editorial.content_type = 'verse_translation'
   AND editorial.workflow_status = 'published'
   AND editorial.canonical_revision_id = revision.revision_id
  JOIN scripture_sources AS translation_source
    ON translation_source.source_id = translation.source_id
   AND translation_source.rights_status = 'approved'
   AND (editorial.license_reference = translation_source.license_name
     OR editorial.license_reference = translation_source.license_url)
  WHERE translation.chapter_number = revision.chapter_number
    AND translation.verse_number = revision.verse_number
    AND translation.language_code = $1::text
    AND translation.status = 'published'
    AND translation.verification_status = 'verified'
    AND translation.reviewed_at IS NOT NULL
  LIMIT 1
) AS translation ON TRUE
WHERE publication.status = 'published'
  AND import_run.status = 'validated'
  AND revision.verification_status = 'verified'
  AND ($2::smallint = 0 OR revision.chapter_number = $2::smallint)
  AND ($3::smallint = 0 OR revision.verse_number = $3::smallint)
ORDER BY revision.chapter_number, revision.verse_number
`

func (p *Postgres) publishedVerses(ctx context.Context, language string, chapter, verse int) ([]content.Verse, error) {
	rows, err := p.pool.Query(ctx, publishedScriptureSelect, language, int16(chapter), int16(verse))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	verses := make([]content.Verse, 0)
	for rows.Next() {
		verse, err := scanPublishedVerse(rows)
		if err != nil {
			return nil, err
		}
		verse.Language = language
		verses = append(verses, verse)
	}
	return verses, rows.Err()
}

func scanPublishedVerse(row pgx.Row) (content.Verse, error) {
	var verse content.Verse
	var transliteration string
	var translation, translationSource pgtype.Text
	var edition content.ScriptureEdition
	var publicationYear pgtype.Int2
	var editionReferenceURL pgtype.Text
	var source content.ScriptureSource
	var licenseURL pgtype.Text
	var verificationMethod, verifiedBy string
	var verifiedAt pgtype.Timestamptz
	var sourceReference pgtype.Text

	err := row.Scan(
		&verse.Chapter, &verse.Verse, &verse.Sanskrit, &transliteration,
		&translation, &translationSource,
		&edition.Slug, &edition.Title, &edition.EditionStatement, &edition.Publisher,
		&publicationYear, &edition.Reference, &editionReferenceURL,
		&edition.SourceRevision, &edition.TextualBasis, &edition.NumberingConvention,
		&edition.TransliterationScheme,
		&source.Title, &source.URL, &source.Publisher, &source.Authors, &source.Citation,
		&source.License, &licenseURL, &source.Attribution,
		&verificationMethod, &verifiedBy, &verifiedAt,
		&sourceReference,
	)
	if err != nil {
		return content.Verse{}, err
	}
	verse.Transliteration = &transliteration
	if translation.Valid {
		verse.Translation = &translation.String
	}
	if translationSource.Valid {
		verse.Source = &translationSource.String
	}
	if publicationYear.Valid {
		year := int(publicationYear.Int16)
		edition.PublicationYear = &year
	}
	if editionReferenceURL.Valid {
		edition.ReferenceURL = &editionReferenceURL.String
	}
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	edition.Source = source
	if sourceReference.Valid {
		verse.Provenance = &content.VerseProvenance{
			Edition: edition, SourceReference: &sourceReference.String,
			VerificationMethod: verificationMethod, VerifiedBy: verifiedBy, VerifiedAt: verifiedAt.Time,
		}
	} else {
		verse.Provenance = &content.VerseProvenance{
			Edition: edition,
			VerificationMethod: verificationMethod, VerifiedBy: verifiedBy, VerifiedAt: verifiedAt.Time,
		}
	}
	return verse, nil
}

func (p *Postgres) GetPublishedScriptureEdition(ctx context.Context) (content.ScriptureEdition, error) {
	var edition content.ScriptureEdition
	var source content.ScriptureSource
	var publicationYear pgtype.Int2
	var referenceURL, licenseURL pgtype.Text
	err := p.pool.QueryRow(ctx, `
		SELECT edition.slug, edition.title, edition.edition_statement, edition.publisher,
		       edition.publication_year, edition.reference, edition.reference_url,
		       edition.source_revision, edition.textual_basis, edition.numbering_convention,
		       edition.transliteration_scheme,
		       source.title, source.source_url, source.publisher, source.authors,
		       source.citation, source.license_name, source.license_url, source.attribution_text
		FROM scripture_publications AS publication
		JOIN scripture_import_runs AS import_run
		  ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
		 AND import_run.status = 'validated'
		JOIN scripture_editions AS edition
		  ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
		JOIN scripture_sources AS source
		  ON source.source_id = edition.source_id AND source.rights_status = 'approved'
		WHERE publication.status = 'published'
		LIMIT 1`,
	).Scan(
		&edition.Slug, &edition.Title, &edition.EditionStatement, &edition.Publisher,
		&publicationYear, &edition.Reference, &referenceURL,
		&edition.SourceRevision, &edition.TextualBasis, &edition.NumberingConvention,
		&edition.TransliterationScheme,
		&source.Title, &source.URL, &source.Publisher, &source.Authors,
		&source.Citation, &source.License, &licenseURL, &source.Attribution,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.ScriptureEdition{}, content.ErrNotFound
	}
	if err != nil {
		return content.ScriptureEdition{}, err
	}
	if publicationYear.Valid {
		year := int(publicationYear.Int16)
		edition.PublicationYear = &year
	}
	if referenceURL.Valid {
		edition.ReferenceURL = &referenceURL.String
	}
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	edition.Source = source
	return edition, nil
}

func (p *Postgres) ListPublishedScripture(ctx context.Context) ([]content.Verse, error) {
	verses, err := p.publishedVerses(ctx, "", 0, 0)
	if err != nil {
		return nil, fmt.Errorf("list published scripture: %w", err)
	}
	return verses, nil
}

func (p *Postgres) PublishedScriptureVerseCount(ctx context.Context) (int64, error) {
	var count int64
	err := p.pool.QueryRow(ctx, `
		SELECT count(*)::bigint
		FROM scripture_publications AS publication
		JOIN scripture_import_runs AS import_run
		  ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
		 AND import_run.status = 'validated'
		JOIN scripture_import_records AS import_record
		  ON import_record.import_id = publication.import_id AND import_record.edition_id = publication.edition_id
		JOIN scripture_verse_revisions AS revision ON revision.revision_id = import_record.revision_id
		JOIN scripture_editions AS edition ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
		JOIN scripture_sources AS source ON source.source_id = edition.source_id AND source.rights_status = 'approved'
		WHERE publication.status = 'published' AND revision.verification_status = 'verified'`).Scan(&count)
	return count, err
}
