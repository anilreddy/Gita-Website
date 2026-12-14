-- name: ListChapters :many
SELECT c.number, c.sanskrit_title, c.transliteration,
       CASE WHEN sqlc.arg(language_code)::text = 'en' THEN c.english_title ELSE NULL END AS english_title,
       c.verse_count, cs.summary
FROM chapters c
LEFT JOIN chapter_summaries cs ON cs.chapter_number = c.number
  AND cs.language_code = sqlc.arg(language_code)::text AND cs.status = 'published'
WHERE c.status = 'published'
ORDER BY c.number;

-- name: GetChapter :one
SELECT c.number, c.sanskrit_title, c.transliteration,
       CASE WHEN sqlc.arg(language_code)::text = 'en' THEN c.english_title ELSE NULL END AS english_title,
       c.verse_count, cs.summary
FROM chapters c
LEFT JOIN chapter_summaries cs ON cs.chapter_number = c.number
  AND cs.language_code = sqlc.arg(language_code)::text AND cs.status = 'published'
WHERE c.status = 'published' AND c.number = sqlc.arg(chapter_number)::smallint;

-- name: ListPublishedVerses :many
SELECT v.chapter_number, v.verse_number, v.sanskrit_text, v.transliteration,
       vt.translation, vt.source_name
FROM verses v
LEFT JOIN verse_translations vt ON vt.chapter_number = v.chapter_number
  AND vt.verse_number = v.verse_number AND vt.language_code = sqlc.arg(language_code)::text
  AND vt.status = 'published'
WHERE v.status = 'published' AND v.chapter_number = sqlc.arg(chapter_number)::smallint
ORDER BY v.verse_number;

-- name: GetPublishedVerse :one
SELECT v.chapter_number, v.verse_number, v.sanskrit_text, v.transliteration,
       vt.translation, vt.source_name
FROM verses v
LEFT JOIN verse_translations vt ON vt.chapter_number = v.chapter_number
  AND vt.verse_number = v.verse_number AND vt.language_code = sqlc.arg(language_code)::text
  AND vt.status = 'published'
WHERE v.status = 'published' AND v.chapter_number = sqlc.arg(chapter_number)::smallint
  AND v.verse_number = sqlc.arg(verse_number)::smallint;

-- name: ListPublishedWisdomReferences :many
SELECT t.slug, tt.title, tt.summary, r.chapter_number, r.verse_number
FROM wisdom_topics t
JOIN wisdom_topic_translations tt ON tt.topic_slug = t.slug
  AND tt.language_code = sqlc.arg(language_code)::text AND tt.status = 'published'
JOIN wisdom_references r ON r.topic_slug = t.slug AND r.status = 'published'
JOIN chapters c ON c.number = r.chapter_number AND c.status = 'published'
WHERE t.status = 'published'
ORDER BY t.sort_order, r.sort_order;

-- name: GetDailyWisdom :one
SELECT d.publication_date, d.chapter_number, d.verse_number, v.sanskrit_text, v.transliteration,
       vt.translation, vt.source_name, d.explanation, d.reflection, d.language_code
FROM daily_wisdom d
JOIN verses v ON v.chapter_number = d.chapter_number AND v.verse_number = d.verse_number AND v.status = 'published'
JOIN verse_translations vt ON vt.chapter_number = d.chapter_number AND vt.verse_number = d.verse_number
  AND vt.language_code = d.language_code AND vt.status = 'published'
WHERE d.status = 'published' AND d.language_code = sqlc.arg(language_code)::text
  AND d.publication_date = sqlc.arg(publication_date)::date;

-- name: SearchPublishedContent :many
SELECT * FROM (
  SELECT 'chapter'::text AS result_type, c.number::text AS result_key,
         CASE WHEN sqlc.arg(language_code)::text = 'en' THEN c.english_title ELSE c.sanskrit_title END AS title,
         COALESCE(cs.summary, '')::text AS description,
         ''::text AS reference,
         ('/' || sqlc.arg(language_code)::text || '/gita/chapter-' || c.number::text)::text AS href
  FROM chapters c
  LEFT JOIN chapter_summaries cs ON cs.chapter_number = c.number
    AND cs.language_code = sqlc.arg(language_code)::text AND cs.status = 'published'
  WHERE c.status = 'published' AND (
    c.sanskrit_title ILIKE '%' || sqlc.arg(query)::text || '%'
    OR c.transliteration ILIKE '%' || sqlc.arg(query)::text || '%'
    OR (sqlc.arg(language_code)::text = 'en' AND c.english_title ILIKE '%' || sqlc.arg(query)::text || '%')
    OR cs.summary ILIKE '%' || sqlc.arg(query)::text || '%'
  )
  UNION ALL
  SELECT 'verse'::text, (v.chapter_number::text || ':' || v.verse_number::text)::text,
         (v.chapter_number::text || ':' || v.verse_number::text)::text,
         COALESCE(vt.translation, v.sanskrit_text)::text,
         (v.chapter_number::text || ':' || v.verse_number::text)::text,
         ('/' || sqlc.arg(language_code)::text || '/gita/chapter-' || v.chapter_number::text || '/verse-' || v.verse_number::text)::text
  FROM verses v
  LEFT JOIN verse_translations vt ON vt.chapter_number = v.chapter_number AND vt.verse_number = v.verse_number
    AND vt.language_code = sqlc.arg(language_code)::text AND vt.status = 'published'
  WHERE v.status = 'published' AND (
    v.sanskrit_text ILIKE '%' || sqlc.arg(query)::text || '%'
    OR v.transliteration ILIKE '%' || sqlc.arg(query)::text || '%'
    OR vt.translation ILIKE '%' || sqlc.arg(query)::text || '%'
  )
  UNION ALL
  SELECT 'topic'::text, t.slug, tt.title, COALESCE(tt.summary, '')::text, ''::text,
         ('/' || sqlc.arg(language_code)::text || '/wisdom/' || t.slug)::text
  FROM wisdom_topics t
  JOIN wisdom_topic_translations tt ON tt.topic_slug = t.slug
    AND tt.language_code = sqlc.arg(language_code)::text AND tt.status = 'published'
  WHERE t.status = 'published' AND (tt.title ILIKE '%' || sqlc.arg(query)::text || '%' OR tt.summary ILIKE '%' || sqlc.arg(query)::text || '%')
) AS published_results
ORDER BY result_type, result_key
LIMIT 50;

-- name: CountPublishedVerses :one
SELECT count(*)::bigint FROM verses WHERE status = 'published';

-- name: CountPublishedTranslations :many
SELECT language_code, count(*)::bigint AS translation_count
FROM verse_translations WHERE status = 'published'
GROUP BY language_code ORDER BY language_code;
