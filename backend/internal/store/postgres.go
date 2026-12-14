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
	rows, err := p.queries.ListPublishedVerses(ctx, language, int16(chapter))
	if err != nil {
		return nil, err
	}
	verses := make([]content.Verse, 0, len(rows))
	for _, row := range rows {
		verses = append(verses, mapVerse(row, language))
	}
	return verses, nil
}

func (p *Postgres) GetVerse(ctx context.Context, chapter, verse int, language string) (content.Verse, error) {
	row, err := p.queries.GetPublishedVerse(ctx, language, int16(chapter), int16(verse))
	if errors.Is(err, pgx.ErrNoRows) {
		return content.Verse{}, content.ErrNotFound
	}
	if err != nil {
		return content.Verse{}, err
	}
	return mapVerse(row, language), nil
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
	row, err := p.queries.GetDailyWisdom(ctx, language, date)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.DailyWisdom{}, content.ErrNotFound
	}
	if err != nil {
		return content.DailyWisdom{}, err
	}
	return content.DailyWisdom{
		Date:      row.PublicationDate,
		Reference: content.VerseReference{Chapter: int(row.ChapterNumber), Verse: int(row.VerseNumber)},
		Sanskrit:  row.SanskritText, Translation: row.Translation, Source: row.SourceName,
		Explanation: row.Explanation, Reflection: row.Reflection, Language: row.LanguageCode,
	}, nil
}

func (p *Postgres) Search(ctx context.Context, language, query string) ([]content.SearchResult, error) {
	rows, err := p.queries.SearchPublishedContent(ctx, language, query)
	if err != nil {
		return nil, err
	}
	results := make([]content.SearchResult, 0, len(rows))
	for _, row := range rows {
		results = append(results, content.SearchResult{Type: row.ResultType, Title: row.Title, Description: row.Description, Reference: row.Reference, Href: row.Href})
	}
	return results, nil
}

func (p *Postgres) ContentManifest(ctx context.Context) (content.Manifest, error) {
	publishedVerses, err := p.queries.CountPublishedVerses(ctx)
	if err != nil {
		return content.Manifest{}, err
	}
	counts, err := p.queries.CountPublishedTranslations(ctx)
	if err != nil {
		return content.Manifest{}, err
	}
	byLanguage := make(map[string]int64, len(content.Languages))
	for _, language := range content.Languages {
		byLanguage[language.Code] = 0
	}
	for _, item := range counts {
		byLanguage[item.LanguageCode] = item.TranslationCount
	}
	return content.Manifest{SchemaVersion: 1, PublishedVerses: publishedVerses, PublishedTranslations: byLanguage, Downloadable: false}, nil
}

func mapChapter(row sqlc.ChapterRow) content.Chapter {
	return content.Chapter{Number: int(row.Number), SanskritTitle: row.SanskritTitle, Transliteration: row.Transliteration,
		EnglishTitle: row.EnglishTitle, VerseCount: int(row.VerseCount), Summary: row.Summary}
}

func mapVerse(row sqlc.VerseRow, language string) content.Verse {
	return content.Verse{Chapter: int(row.ChapterNumber), Verse: int(row.VerseNumber), Sanskrit: row.SanskritText,
		Transliteration: row.Transliteration, Translation: row.Translation, Language: language, Source: row.SourceName}
}
