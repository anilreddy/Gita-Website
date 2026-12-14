DROP TABLE IF EXISTS content_review_audit;
DROP TABLE IF EXISTS daily_wisdom;
DROP TABLE IF EXISTS wisdom_references;
DROP TABLE IF EXISTS wisdom_topic_translations;
DROP TABLE IF EXISTS wisdom_topics;
DROP TABLE IF EXISTS commentaries;
DROP TABLE IF EXISTS verse_word_meanings;
DROP TABLE IF EXISTS verse_translations;
DROP TABLE IF EXISTS verses;
DROP TABLE IF EXISTS chapter_summaries;
DROP TABLE IF EXISTS chapters;
DROP TABLE IF EXISTS languages;
DROP TYPE IF EXISTS publication_status;

DROP FUNCTION IF EXISTS validate_wisdom_reference_number();
DROP FUNCTION IF EXISTS validate_chapter_verse_number();
