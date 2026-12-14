package store

import (
	"context"
	"fmt"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func escapeSearchPattern(query string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(query)
}

func (p *Postgres) searchPublishedContent(ctx context.Context, language, query string) ([]content.SearchResult, error) {
	query = escapeSearchPattern(query)
	rows, err := p.pool.Query(ctx, `
		SELECT * FROM (
		  SELECT 'chapter'::text AS result_type, chapter.number::text AS result_key,
		         CASE WHEN $1::text = 'en' THEN chapter.english_title ELSE chapter.sanskrit_title END AS title,
		         COALESCE(summary.summary, '')::text AS description, ''::text AS reference,
		         ('/' || $1::text || '/gita/chapter-' || chapter.number::text)::text AS href
		  FROM chapters AS chapter
		  LEFT JOIN chapter_summaries AS summary ON summary.chapter_number = chapter.number
		    AND summary.language_code = $1::text AND summary.status = 'published'
		    AND summary.verification_status = 'verified' AND summary.reviewed_at IS NOT NULL
		    AND summary.verified_by IS NOT NULL AND summary.verified_at IS NOT NULL
		    AND summary.verification_method IS NOT NULL AND summary.verification_evidence IS NOT NULL
		    AND EXISTS (
		      SELECT 1
		      FROM editorial_content_items AS editorial
		      JOIN scripture_sources AS summary_source ON summary_source.source_id = editorial.source_id
		        AND summary_source.rights_status = 'approved'
		        AND (editorial.license_reference = summary_source.license_name
		          OR editorial.license_reference = summary_source.license_url)
		      WHERE editorial.content_id = summary.content_id
		        AND editorial.content_type = 'chapter_translation'
		        AND editorial.workflow_status = 'published'
		        AND editorial.source_id = summary.source_id
		    )
		  WHERE chapter.status = 'published' AND (
		    chapter.sanskrit_title ILIKE '%' || $2::text || '%'
		    OR chapter.transliteration ILIKE '%' || $2::text || '%'
		    OR ($1::text = 'en' AND chapter.english_title ILIKE '%' || $2::text || '%')
		    OR summary.summary ILIKE '%' || $2::text || '%'
		  )
		  UNION ALL
		  SELECT 'verse'::text, (revision.chapter_number::text || ':' || revision.verse_number::text)::text,
		         (revision.chapter_number::text || ':' || revision.verse_number::text)::text,
		         COALESCE(translation.translation, revision.devanagari_text)::text,
		         (revision.chapter_number::text || ':' || revision.verse_number::text)::text,
		         ('/' || $1::text || '/gita/chapter-' || revision.chapter_number::text || '/verse-' || revision.verse_number::text)::text
		  FROM scripture_publications AS publication
		  JOIN scripture_import_runs AS import_run
		    ON import_run.import_id = publication.import_id AND import_run.edition_id = publication.edition_id
		   AND import_run.status = 'validated'
		  JOIN scripture_import_records AS import_record
		    ON import_record.import_id = publication.import_id AND import_record.edition_id = publication.edition_id
		  JOIN scripture_verse_revisions AS revision ON revision.revision_id = import_record.revision_id
		  JOIN scripture_editions AS edition
		    ON edition.edition_id = publication.edition_id AND edition.verification_status = 'verified'
		  JOIN scripture_sources AS source
		    ON source.source_id = edition.source_id AND source.rights_status = 'approved'
		  LEFT JOIN LATERAL (
		    SELECT translation.translation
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
		      AND translation.status = 'published' AND translation.verification_status = 'verified'
		      AND translation.reviewed_at IS NOT NULL
		    LIMIT 1
		  ) AS translation ON TRUE
		  WHERE publication.status = 'published' AND revision.verification_status = 'verified' AND (
		    revision.devanagari_text ILIKE '%' || $2::text || '%'
		    OR revision.roman_text ILIKE '%' || $2::text || '%'
		    OR translation.translation ILIKE '%' || $2::text || '%'
		  )
		  UNION ALL
		  SELECT 'topic'::text, topic.slug, topic_translation.title,
		         COALESCE(topic_translation.summary, '')::text, ''::text,
		         ('/' || $1::text || '/wisdom/' || topic.slug)::text
		  FROM wisdom_topics AS topic
		  JOIN wisdom_topic_translations AS topic_translation
		    ON topic_translation.topic_slug = topic.slug
		   AND topic_translation.language_code = $1::text
		   AND topic_translation.status = 'published'
		  WHERE topic.status = 'published' AND (
		    topic_translation.title ILIKE '%' || $2::text || '%'
		    OR topic_translation.summary ILIKE '%' || $2::text || '%'
		  )
		) AS published_results
		ORDER BY result_type, result_key
		LIMIT 50`, language, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	results := make([]content.SearchResult, 0)
	for rows.Next() {
		var item content.SearchResult
		var resultKey string
		if err := rows.Scan(&item.Type, &resultKey, &item.Title, &item.Description, &item.Reference, &item.Href); err != nil {
			return nil, fmt.Errorf("scan published search result: %w", err)
		}
		results = append(results, item)
	}
	return results, rows.Err()
}
