package store

import (
	"context"
	"errors"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/store/sqlc"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Postgres struct {
	pool    *pgxpool.Pool
	queries *sqlc.Queries
}

func NewPostgres(pool *pgxpool.Pool) *Postgres {
	return &Postgres{pool: pool, queries: sqlc.New(pool)}
}

func (p *Postgres) Ready(ctx context.Context) error { return p.pool.Ping(ctx) }

func (p *Postgres) ListChapters(ctx context.Context, language string) ([]content.Chapter, error) {
	rows, err := p.queries.ListChapters(ctx, language)
	if err != nil {
		return nil, err
	}
	chapters := make([]content.Chapter, 0, len(rows))
	for _, row := range rows {
		chapters = append(chapters, mapChapter(row))
	}
	return chapters, nil
}

func (p *Postgres) GetChapter(ctx context.Context, number int, language string) (content.Chapter, error) {
	row, err := p.queries.GetChapter(ctx, language, int16(number))
	if errors.Is(err, pgx.ErrNoRows) {
		return content.Chapter{}, content.ErrNotFound
	}
	if err != nil {
		return content.Chapter{}, err
	}
	return mapChapter(row), nil
}

func (p *Postgres) ListVerses(ctx context.Context, chapter int, language string) ([]content.Verse, error) {
	verses, err := p.publishedVerses(ctx, language, chapter, 0)
	if err != nil {
		return nil, err
	}
	return verses, nil
}

func (p *Postgres) GetVerse(ctx context.Context, chapter, verse int, language string) (content.Verse, error) {
	verses, err := p.publishedVerses(ctx, language, chapter, verse)
	if err != nil {
		return content.Verse{}, err
	}
	if len(verses) == 0 {
		return content.Verse{}, content.ErrNotFound
	}
	return verses[0], nil
}

func (p *Postgres) ListWisdomTopics(ctx context.Context, language string) ([]content.WisdomTopic, error) {
	rows, err := p.queries.ListPublishedWisdomReferences(ctx, language)
	if err != nil {
		return nil, err
	}
	topics := make([]content.WisdomTopic, 0, 12)
	positions := make(map[string]int, 12)
	for _, row := range rows {
		position, exists := positions[row.Slug]
		if !exists {
			position = len(topics)
			positions[row.Slug] = position
			topics = append(topics, content.WisdomTopic{Slug: row.Slug, Title: row.Title, Summary: row.Summary, References: make([]content.VerseReference, 0, 3)})
		}
		topics[position].References = append(topics[position].References, content.VerseReference{Chapter: int(row.ChapterNumber), Verse: int(row.VerseNumber)})
	}
	return topics, nil
}

func (p *Postgres) DailyWisdom(ctx context.Context, language string, date time.Time) (content.DailyWisdom, error) {
	var item content.DailyWisdom
	err := p.pool.QueryRow(ctx, `
		SELECT daily.publication_date, daily.chapter_number, daily.verse_number,
		       revision.devanagari_text, translation.translation, translation.source_name,
		       daily.explanation, daily.reflection, daily.language_code
		FROM daily_wisdom AS daily
		JOIN scripture_publications AS publication ON publication.status = 'published'
		JOIN scripture_import_runs AS import_run
		  ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
		 AND import_run.status = 'validated'
		JOIN scripture_import_records AS record
		  ON record.import_id = publication.import_id AND record.edition_id = publication.edition_id
		 AND record.chapter_number = daily.chapter_number AND record.verse_number = daily.verse_number
		JOIN scripture_verse_revisions AS revision
		  ON revision.revision_id = record.revision_id AND revision.verification_status = 'verified'
		JOIN scripture_editions AS edition
		  ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
		JOIN scripture_sources AS text_source
		  ON text_source.source_id = edition.source_id AND text_source.rights_status = 'approved'
		JOIN verse_translations AS translation
		  ON translation.chapter_number = daily.chapter_number AND translation.verse_number = daily.verse_number
		 AND translation.language_code = daily.language_code AND translation.status = 'published'
		 AND translation.verification_status = 'verified' AND translation.reviewed_at IS NOT NULL
		JOIN editorial_content_items AS translation_item
		  ON translation_item.content_id = translation.content_id
		 AND translation_item.content_type = 'verse_translation'
		 AND translation_item.workflow_status = 'published'
		 AND translation_item.canonical_revision_id = revision.revision_id
		JOIN scripture_sources AS translation_source
		  ON translation_source.source_id = translation.source_id AND translation_source.rights_status = 'approved'
		 AND (translation_item.license_reference = translation_source.license_name
		   OR translation_item.license_reference = translation_source.license_url)
		WHERE daily.status = 'published' AND daily.verification_status = 'verified'
		  AND daily.reviewed_at IS NOT NULL AND daily.language_code = $1::text
		  AND daily.publication_date = $2::date
		  AND (daily.source_id IS NULL OR EXISTS (
		    SELECT 1 FROM scripture_sources AS daily_source
		    WHERE daily_source.source_id = daily.source_id AND daily_source.rights_status = 'approved'
		  ))`, language, date).Scan(
		&item.Date, &item.Reference.Chapter, &item.Reference.Verse, &item.Sanskrit,
		&item.Translation, &item.Source, &item.Explanation, &item.Reflection, &item.Language,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.DailyWisdom{}, content.ErrNotFound
	}
	if err != nil {
		return content.DailyWisdom{}, err
	}
	return item, nil
}

func (p *Postgres) Search(ctx context.Context, language, query string) ([]content.SearchResult, error) {
	baseResults, err := p.searchPublishedContent(ctx, language, query)
	if err != nil {
		return nil, err
	}
	editorialResults, err := p.SearchPublishedContent(ctx, language, query)
	if err != nil {
		return nil, err
	}
	return append(baseResults, editorialResults...), nil
}

func (p *Postgres) ContentManifest(ctx context.Context) (content.Manifest, error) {
	publishedVerses, err := p.PublishedScriptureVerseCount(ctx)
	if err != nil {
		return content.Manifest{}, err
	}
	byLanguage := make(map[string]int64, len(content.Languages))
	for _, language := range content.Languages {
		byLanguage[language.Code] = 0
	}
	rows, err := p.pool.Query(ctx, `
		SELECT translation.language_code, count(*)::bigint
		FROM verse_translations AS translation
		JOIN scripture_sources AS source ON source.source_id = translation.source_id AND source.rights_status = 'approved'
		JOIN scripture_publications AS publication ON publication.status = 'published'
		JOIN scripture_import_runs AS import_run ON import_run.import_id = publication.import_id
		  AND import_run.edition_id = publication.edition_id AND import_run.status = 'validated'
		JOIN scripture_import_records AS import_record ON import_record.import_id = publication.import_id
		  AND import_record.edition_id = publication.edition_id
		  AND import_record.chapter_number = translation.chapter_number AND import_record.verse_number = translation.verse_number
		JOIN scripture_verse_revisions AS revision ON revision.revision_id = import_record.revision_id
		  AND revision.verification_status = 'verified'
		JOIN editorial_content_items AS editorial ON editorial.content_id = translation.content_id
		  AND editorial.content_type = 'verse_translation' AND editorial.workflow_status = 'published'
		  AND editorial.canonical_revision_id = revision.revision_id
		  AND (editorial.license_reference = source.license_name OR editorial.license_reference = source.license_url)
		JOIN scripture_editions AS edition ON edition.edition_id = publication.edition_id
		  AND edition.verification_status = 'verified'
		JOIN scripture_sources AS edition_source ON edition_source.source_id = edition.source_id
		  AND edition_source.rights_status = 'approved'
		WHERE translation.status = 'published' AND translation.verification_status = 'verified'
		  AND translation.reviewed_at IS NOT NULL
		GROUP BY translation.language_code ORDER BY translation.language_code`)
	if err != nil {
		return content.Manifest{}, err
	}
	for rows.Next() {
		var language string
		var count int64
		if err := rows.Scan(&language, &count); err != nil {
			rows.Close()
			return content.Manifest{}, err
		}
		byLanguage[language] = count
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return content.Manifest{}, err
	}
	rows.Close()

	manifest := content.Manifest{SchemaVersion: 2, PublishedVerses: publishedVerses, PublishedTranslations: byLanguage}
	if edition, err := p.GetPublishedScriptureEdition(ctx); err == nil {
		manifest.ScriptureEdition = &edition
	} else if !errors.Is(err, content.ErrNotFound) {
		return content.Manifest{}, err
	}
	manifest.Downloadable = publishedVerses == 700 && manifest.ScriptureEdition != nil
	return manifest, nil
}

func mapChapter(row sqlc.ChapterRow) content.Chapter {
	return content.Chapter{Number: int(row.Number), SanskritTitle: row.SanskritTitle, Transliteration: row.Transliteration,
		EnglishTitle: row.EnglishTitle, VerseCount: int(row.VerseCount), Summary: row.Summary}
}
