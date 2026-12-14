-- name: ListChapters :many
SELECT c.number, c.sanskrit_title, c.transliteration,
       CASE WHEN sqlc.arg(language_code)::text = 'en' THEN c.english_title ELSE NULL END AS english_title,
       c.verse_count, cs.summary
FROM chapters c
LEFT JOIN chapter_summaries cs ON cs.chapter_number = c.number
  AND cs.language_code = sqlc.arg(language_code)::text AND cs.status = 'published'
  AND cs.verification_status = 'verified' AND cs.reviewed_at IS NOT NULL
  AND cs.verified_by IS NOT NULL AND cs.verified_at IS NOT NULL
  AND cs.verification_method IS NOT NULL AND cs.verification_evidence IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM editorial_content_items editorial
    JOIN scripture_sources source ON source.source_id = editorial.source_id
      AND source.rights_status = 'approved'
      AND (editorial.license_reference = source.license_name
        OR editorial.license_reference = source.license_url)
    WHERE editorial.content_id = cs.content_id
      AND editorial.content_type = 'chapter_translation'
      AND editorial.workflow_status = 'published'
      AND editorial.source_id = cs.source_id
  )
WHERE c.status = 'published'
ORDER BY c.number;

-- name: GetChapter :one
SELECT c.number, c.sanskrit_title, c.transliteration,
       CASE WHEN sqlc.arg(language_code)::text = 'en' THEN c.english_title ELSE NULL END AS english_title,
       c.verse_count, cs.summary
FROM chapters c
LEFT JOIN chapter_summaries cs ON cs.chapter_number = c.number
  AND cs.language_code = sqlc.arg(language_code)::text AND cs.status = 'published'
  AND cs.verification_status = 'verified' AND cs.reviewed_at IS NOT NULL
  AND cs.verified_by IS NOT NULL AND cs.verified_at IS NOT NULL
  AND cs.verification_method IS NOT NULL AND cs.verification_evidence IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM editorial_content_items editorial
    JOIN scripture_sources source ON source.source_id = editorial.source_id
      AND source.rights_status = 'approved'
      AND (editorial.license_reference = source.license_name
        OR editorial.license_reference = source.license_url)
    WHERE editorial.content_id = cs.content_id
      AND editorial.content_type = 'chapter_translation'
      AND editorial.workflow_status = 'published'
      AND editorial.source_id = cs.source_id
  )
WHERE c.status = 'published' AND c.number = sqlc.arg(chapter_number)::smallint;

-- name: ListPublishedWisdomReferences :many
SELECT t.slug, tt.title, tt.summary, r.chapter_number, r.verse_number
FROM wisdom_topics t
JOIN wisdom_topic_translations tt ON tt.topic_slug = t.slug
  AND tt.language_code = sqlc.arg(language_code)::text AND tt.status = 'published'
JOIN wisdom_references r ON r.topic_slug = t.slug AND r.status = 'published'
JOIN chapters c ON c.number = r.chapter_number AND c.status = 'published'
WHERE t.status = 'published'
ORDER BY t.sort_order, r.sort_order;
