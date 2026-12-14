package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (p *Postgres) ListLanguageCompleteness(ctx context.Context) ([]content.LanguageCompleteness, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT language_code, english_name, native_name, total_verses, translated_verses,
		       reviewed_verses, approved_verses, published_verses, pending_reviews, rejected_verses,
		       word_meaning_verses, word_meaning_coverage, explanation_verses,
		       explanation_coverage, missing_source_records, licensing_issues, last_updated
		FROM language_content_status ORDER BY language_code`)
	if err != nil {
		return nil, fmt.Errorf("list language completeness: %w", err)
	}
	defer rows.Close()
	items := make([]content.LanguageCompleteness, 0, len(content.Languages))
	for rows.Next() {
		item, err := scanLanguageCompleteness(rows)
		if err != nil {
			return nil, fmt.Errorf("scan language completeness: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate language completeness: %w", err)
	}
	return items, nil
}

func (p *Postgres) GetLanguageCompleteness(ctx context.Context, language string) (content.LanguageCompleteness, error) {
	item, err := scanLanguageCompleteness(p.pool.QueryRow(ctx, `
		SELECT language_code, english_name, native_name, total_verses, translated_verses,
		       reviewed_verses, approved_verses, published_verses, pending_reviews, rejected_verses,
		       word_meaning_verses, word_meaning_coverage, explanation_verses,
		       explanation_coverage, missing_source_records, licensing_issues, last_updated
		FROM language_content_status WHERE language_code = $1`, language))
	if errors.Is(err, pgx.ErrNoRows) {
		return content.LanguageCompleteness{}, content.ErrNotFound
	}
	if err != nil {
		return content.LanguageCompleteness{}, fmt.Errorf("get language completeness: %w", err)
	}
	return item, nil
}

func scanLanguageCompleteness(row pgx.Row) (content.LanguageCompleteness, error) {
	var item content.LanguageCompleteness
	var lastUpdated pgtype.Timestamptz
	err := row.Scan(
		&item.Code, &item.Name, &item.NativeName, &item.TotalVerses,
		&item.TranslatedVerses, &item.ReviewedVerses, &item.ApprovedVerses, &item.PublishedVerses,
		&item.PendingReviews, &item.RejectedVerses, &item.WordMeaningVerses,
		&item.WordMeaningCoverage, &item.ExplanationVerses, &item.ExplanationCoverage,
		&item.MissingSourceRecords, &item.LicensingIssues, &lastUpdated,
	)
	if err != nil {
		return content.LanguageCompleteness{}, err
	}
	if lastUpdated.Valid {
		item.LastUpdated = &lastUpdated.Time
	}
	return item, nil
}

const publishedTranslationSelect = `
SELECT item.content_id::text, item.chapter_number, item.verse_number, item.language_code,
       translation.translation, item.version, COALESCE(item.translator_name, ''),
       item.is_ai_assisted, COALESCE(item.license_reference, ''), source.source_id,
       source.title, source.authors, source.publisher, source.citation, source.source_url,
       source.license_name, source.license_url, source.attribution_text, item.published_at
FROM editorial_content_items AS item
JOIN verse_translations AS translation ON translation.content_id = item.content_id
JOIN scripture_sources AS source
  ON source.source_id = item.source_id AND source.rights_status = 'approved'
 AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
JOIN scripture_verse_revisions AS canonical_revision
  ON canonical_revision.revision_id = item.canonical_revision_id
 AND canonical_revision.chapter_number = item.chapter_number
 AND canonical_revision.verse_number = item.verse_number
 AND canonical_revision.verification_status = 'verified'
JOIN scripture_import_records AS canonical_record
  ON canonical_record.revision_id = canonical_revision.revision_id
 AND canonical_record.chapter_number = item.chapter_number
 AND canonical_record.verse_number = item.verse_number
JOIN scripture_publications AS canonical_publication
  ON canonical_publication.import_id = canonical_record.import_id
 AND canonical_publication.edition_id = canonical_record.edition_id
 AND canonical_publication.status = 'published'
JOIN scripture_import_runs AS canonical_import
  ON canonical_import.import_id = canonical_publication.import_id
 AND canonical_import.edition_id = canonical_publication.edition_id
 AND canonical_import.status = 'validated'
JOIN scripture_editions AS canonical_edition
  ON canonical_edition.edition_id = canonical_publication.edition_id
 AND canonical_edition.verification_status = 'verified'
JOIN scripture_sources AS canonical_source
  ON canonical_source.source_id = canonical_edition.source_id
 AND canonical_source.rights_status = 'approved'
WHERE item.content_type = 'verse_translation'
  AND item.workflow_status = 'published'
  AND translation.status = 'published'
  AND translation.verification_status = 'verified'
  AND translation.reviewed_at IS NOT NULL
`

func (p *Postgres) ListPublishedTranslations(ctx context.Context, chapter, verse int) ([]content.PublishedTranslation, error) {
	rows, err := p.pool.Query(ctx, publishedTranslationSelect+`
		AND item.chapter_number = $1 AND item.verse_number = $2
		ORDER BY item.language_code`, int16(chapter), int16(verse))
	if err != nil {
		return nil, fmt.Errorf("list published translations: %w", err)
	}
	defer rows.Close()
	items := make([]content.PublishedTranslation, 0, len(content.Languages))
	for rows.Next() {
		item, err := scanPublishedTranslation(rows)
		if err != nil {
			return nil, fmt.Errorf("scan published translation: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate published translations: %w", err)
	}
	return items, nil
}

func (p *Postgres) GetPublishedTranslation(ctx context.Context, chapter, verse int, language string) (content.PublishedTranslation, error) {
	item, err := scanPublishedTranslation(p.pool.QueryRow(ctx, publishedTranslationSelect+`
		AND item.chapter_number = $1 AND item.verse_number = $2 AND item.language_code = $3`,
		int16(chapter), int16(verse), language))
	if errors.Is(err, pgx.ErrNoRows) {
		return content.PublishedTranslation{}, content.ErrNotFound
	}
	if err != nil {
		return content.PublishedTranslation{}, fmt.Errorf("get published translation: %w", err)
	}
	return item, nil
}

func scanPublishedTranslation(row pgx.Row) (content.PublishedTranslation, error) {
	var item content.PublishedTranslation
	var source content.ContentSource
	var authors []string
	var licenseURL pgtype.Text
	var publishedAt time.Time
	err := row.Scan(
		&item.ContentID, &item.Chapter, &item.Verse, &item.Language, &item.Text,
		&item.Version, &item.Translator, &item.IsAIAssisted, &item.LicenseReference,
		&source.ID, &source.Name, &authors, &source.Publisher, &source.Citation,
		&source.URL, &source.License, &licenseURL, &source.Attribution, &publishedAt,
	)
	if err != nil {
		return content.PublishedTranslation{}, err
	}
	source.Authors = authors
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	item.Source = source
	item.PublishedAt = publishedAt
	return item, nil
}

const publishedVerseProvenanceJoin = `
JOIN scripture_verse_revisions AS canonical_revision
  ON canonical_revision.revision_id = item.canonical_revision_id
 AND canonical_revision.chapter_number = item.chapter_number
 AND canonical_revision.verse_number = item.verse_number
 AND canonical_revision.verification_status = 'verified'
JOIN scripture_import_records AS canonical_record
  ON canonical_record.revision_id = canonical_revision.revision_id
 AND canonical_record.chapter_number = item.chapter_number
 AND canonical_record.verse_number = item.verse_number
JOIN scripture_publications AS canonical_publication
  ON canonical_publication.import_id = canonical_record.import_id
 AND canonical_publication.edition_id = canonical_record.edition_id
 AND canonical_publication.status = 'published'
JOIN scripture_import_runs AS canonical_import
  ON canonical_import.import_id = canonical_publication.import_id
 AND canonical_import.edition_id = canonical_publication.edition_id
 AND canonical_import.status = 'validated'
JOIN scripture_editions AS canonical_edition
  ON canonical_edition.edition_id = canonical_publication.edition_id
 AND canonical_edition.verification_status = 'verified'
JOIN scripture_sources AS canonical_source
  ON canonical_source.source_id = canonical_edition.source_id
 AND canonical_source.rights_status = 'approved'
`

func (p *Postgres) GetPublishedWordMeanings(ctx context.Context, chapter, verse int, language string) (content.PublishedWordMeaningSet, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT item.content_id::text, item.chapter_number, item.verse_number, item.language_code,
		       item.version, item.is_ai_assisted, meaning.sequence, meaning.word, meaning.transliteration, meaning.meaning,
		       meaning.grammatical_notes, meaning.contextual_notes,
		       source.source_id, source.title, source.authors, source.publisher, source.citation,
		       source.source_url, source.license_name, source.license_url, source.attribution_text,
		       COALESCE(item.editorial_attribution, ''), item.published_at
		FROM editorial_content_items AS item
		JOIN verse_word_meanings AS meaning ON meaning.content_id = item.content_id
		JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
		  AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
		`+publishedVerseProvenanceJoin+`
		WHERE item.content_type = 'word_meanings' AND item.workflow_status = 'published'
		  AND meaning.status = 'published' AND meaning.verification_status = 'verified'
		  AND meaning.reviewed_at IS NOT NULL
		  AND item.chapter_number = $1 AND item.verse_number = $2 AND item.language_code = $3
		ORDER BY meaning.sequence`, int16(chapter), int16(verse), language)
	if err != nil {
		return content.PublishedWordMeaningSet{}, fmt.Errorf("get published word meanings: %w", err)
	}
	defer rows.Close()
	set := content.PublishedWordMeaningSet{Items: make([]content.PublishedWordMeaning, 0)}
	var source content.ContentSource
	var authors []string
	var licenseURL pgtype.Text
	var attribution string
	var publishedAt time.Time
	for rows.Next() {
		var item content.PublishedWordMeaning
		if err := rows.Scan(
			&set.ContentID, &set.Chapter, &set.Verse, &set.Language, &set.Version, &set.IsAIAssisted,
			&item.Order, &item.SanskritWord, &item.Transliteration, &item.LocalizedMeaning,
			&item.GrammaticalNotes, &item.ContextualNotes,
			&source.ID, &source.Name, &authors, &source.Publisher, &source.Citation,
			&source.URL, &source.License, &licenseURL, &source.Attribution,
			&attribution, &publishedAt,
		); err != nil {
			return content.PublishedWordMeaningSet{}, fmt.Errorf("scan published word meaning: %w", err)
		}
		set.Items = append(set.Items, item)
	}
	if err := rows.Err(); err != nil {
		return content.PublishedWordMeaningSet{}, fmt.Errorf("iterate published word meanings: %w", err)
	}
	if len(set.Items) == 0 {
		return content.PublishedWordMeaningSet{}, content.ErrNotFound
	}
	source.Authors = authors
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	set.Source = &source
	set.Attribution = attribution
	set.PublishedAt = publishedAt
	return set, nil
}

func (p *Postgres) GetPublishedExplanation(ctx context.Context, chapter, verse int, language string) (content.PublishedExplanation, error) {
	var item content.PublishedExplanation
	var source content.ContentSource
	var authors []string
	var licenseURL pgtype.Text
	var publishedAt time.Time
	err := p.pool.QueryRow(ctx, `
		SELECT item.content_id::text, item.chapter_number, item.verse_number, item.language_code,
		       commentary.body, commentary.interpretation_type::text, item.version,
		       commentary.author_name, item.is_ai_assisted,
		       source.source_id, source.title, source.authors, source.publisher, source.citation,
		       source.source_url, source.license_name, source.license_url, source.attribution_text,
		       COALESCE(item.editorial_attribution, ''), item.published_at
		FROM editorial_content_items AS item
		JOIN commentaries AS commentary ON commentary.content_id = item.content_id
		JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
		  AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
		`+publishedVerseProvenanceJoin+`
		WHERE item.content_type = 'verse_explanation' AND item.workflow_status = 'published'
		  AND commentary.status = 'published' AND commentary.verification_status = 'verified'
		  AND commentary.reviewed_at IS NOT NULL
		  AND item.chapter_number = $1 AND item.verse_number = $2 AND item.language_code = $3
		ORDER BY item.version DESC LIMIT 1`, int16(chapter), int16(verse), language).Scan(
		&item.ContentID, &item.Chapter, &item.Verse, &item.Language, &item.Text,
		&item.InterpretationType, &item.Version, &item.Author, &item.IsAIAssisted,
		&source.ID, &source.Name, &authors, &source.Publisher, &source.Citation,
		&source.URL, &source.License, &licenseURL, &source.Attribution,
		&item.Attribution, &publishedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.PublishedExplanation{}, content.ErrNotFound
	}
	if err != nil {
		return content.PublishedExplanation{}, fmt.Errorf("get published explanation: %w", err)
	}
	source.Authors = authors
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	item.Source = &source
	item.PublishedAt = publishedAt
	return item, nil
}

func decodeStringArray(raw []byte, target *[]string) error {
	if len(raw) == 0 {
		*target = []string{}
		return nil
	}
	return json.Unmarshal(raw, target)
}

func (p *Postgres) GetPublishedChapterTranslation(ctx context.Context, chapter int, language string) (content.PublishedChapterTranslation, error) {
	var item content.PublishedChapterTranslation
	var source content.ContentSource
	var authors []string
	var licenseURL pgtype.Text
	var conceptsJSON, objectivesJSON []byte
	var publishedAt time.Time
	err := p.pool.QueryRow(ctx, `
		SELECT item.content_id::text, summary.chapter_number, summary.language_code,
		       COALESCE(summary.title, ''), summary.summary, COALESCE(summary.introduction, ''),
		       summary.key_concepts, summary.learning_objectives, item.version, item.is_ai_assisted,
		       source.source_id, source.title, source.authors, source.publisher, source.citation,
		       source.source_url, source.license_name, source.license_url, source.attribution_text,
	       COALESCE(item.editorial_attribution, ''), item.published_at
		FROM editorial_content_items AS item
		JOIN chapter_summaries AS summary ON summary.content_id = item.content_id
		JOIN chapters AS chapter ON chapter.number = summary.chapter_number AND chapter.status = 'published'
		JOIN scripture_sources AS source ON source.source_id = item.source_id AND source.rights_status = 'approved'
		  AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
		WHERE item.content_type = 'chapter_translation' AND item.workflow_status = 'published'
		  AND summary.status = 'published' AND summary.verification_status = 'verified'
		  AND summary.reviewed_at IS NOT NULL
		  AND summary.chapter_number = $1 AND summary.language_code = $2
		ORDER BY item.version DESC LIMIT 1`, int16(chapter), language).Scan(
		&item.ContentID, &item.Chapter, &item.Language, &item.Title, &item.Summary, &item.Introduction,
		&conceptsJSON, &objectivesJSON, &item.Version, &item.IsAIAssisted,
		&source.ID, &source.Name, &authors, &source.Publisher, &source.Citation,
		&source.URL, &source.License, &licenseURL, &source.Attribution,
		&item.Attribution, &publishedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.PublishedChapterTranslation{}, content.ErrNotFound
	}
	if err != nil {
		return content.PublishedChapterTranslation{}, fmt.Errorf("get published chapter translation: %w", err)
	}
	if err := decodeStringArray(conceptsJSON, &item.KeyConcepts); err != nil {
		return content.PublishedChapterTranslation{}, fmt.Errorf("decode chapter concepts: %w", err)
	}
	if err := decodeStringArray(objectivesJSON, &item.LearningObjectives); err != nil {
		return content.PublishedChapterTranslation{}, fmt.Errorf("decode chapter objectives: %w", err)
	}
	source.Authors = authors
	if licenseURL.Valid {
		source.LicenseURL = &licenseURL.String
	}
	item.Source = &source
	item.PublishedAt = publishedAt
	return item, nil
}
