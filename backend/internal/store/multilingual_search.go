package store

import (
	"context"
	"fmt"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func (p *Postgres) SearchPublishedContent(ctx context.Context, language, query string) ([]content.SearchResult, error) {
	query = strings.TrimSpace(query)
	if query == "" {
		return []content.SearchResult{}, nil
	}
	pattern := "%" + escapeSearchPattern(query) + "%"
	rows, err := p.pool.Query(ctx, `
		SELECT DISTINCT ON (result_type, reference)
		       result_type, title, description, reference, href, language_code,
		       title_language, description_language, translator, author, source_name, license_name
		FROM (
			SELECT 'word_meaning'::text AS result_type, meaning.meaning AS title,
			       meaning.word AS description,
			       (item.chapter_number::text || ':' || item.verse_number::text) AS reference,
			       ('/' || item.language_code || '/gita/chapter-' || item.chapter_number::text ||
			        '/verse-' || item.verse_number::text) AS href,
			       item.language_code, item.language_code AS title_language, 'sa'::text AS description_language,
			       ''::text AS translator, ''::text AS author, source.title AS source_name, source.license_name
			FROM editorial_content_items AS item
			JOIN verse_word_meanings AS meaning ON meaning.content_id = item.content_id
			JOIN scripture_sources AS source
			  ON source.source_id = item.source_id AND source.rights_status = 'approved'
			 AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
			`+publishedVerseProvenanceJoin+`
			WHERE item.content_type = 'word_meanings' AND item.workflow_status = 'published'
			  AND meaning.status = 'published' AND meaning.verification_status = 'verified'
			  AND meaning.reviewed_at IS NOT NULL AND item.language_code = $1
			  AND (meaning.meaning ILIKE $2 OR meaning.word ILIKE $2)

			UNION ALL

			SELECT 'verse_explanation'::text,
			       CASE WHEN char_length(commentary.body) > 180
			         THEN left(commentary.body, 179) || '…' ELSE commentary.body END,
			       commentary.author_name,
			       (item.chapter_number::text || ':' || item.verse_number::text),
			       ('/' || item.language_code || '/gita/chapter-' || item.chapter_number::text ||
			        '/verse-' || item.verse_number::text),
			       item.language_code, item.language_code, item.language_code, ''::text,
			       commentary.author_name, source.title, source.license_name
			FROM editorial_content_items AS item
			JOIN commentaries AS commentary ON commentary.content_id = item.content_id
			JOIN scripture_sources AS source
			  ON source.source_id = item.source_id AND source.rights_status = 'approved'
			 AND (item.license_reference = source.license_name OR item.license_reference = source.license_url)
			`+publishedVerseProvenanceJoin+`
			WHERE item.content_type = 'verse_explanation' AND item.workflow_status = 'published'
			  AND commentary.status = 'published' AND commentary.verification_status = 'verified'
			  AND commentary.reviewed_at IS NOT NULL AND item.language_code = $1
			  AND commentary.body ILIKE $2
		) AS published_editorial_content
		ORDER BY result_type, reference, title LIMIT 100`, language, pattern)
	if err != nil {
		return nil, fmt.Errorf("search published editorial content: %w", err)
	}
	defer rows.Close()
	results := make([]content.SearchResult, 0)
	for rows.Next() {
		var result content.SearchResult
		if err := rows.Scan(&result.Type, &result.Title, &result.Description,
			&result.Reference, &result.Href, &result.Language,
			&result.TitleLanguage, &result.DescriptionLanguage, &result.Translator,
			&result.Author, &result.Source, &result.License); err != nil {
			return nil, fmt.Errorf("scan published editorial search result: %w", err)
		}
		results = append(results, result)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate published editorial search results: %w", err)
	}
	return results, nil
}
