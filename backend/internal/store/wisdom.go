package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5/pgtype"
)

const publishedWisdomTopicsQuery = `
WITH eligible_topics AS (
  SELECT topic.slug, topic.category_slug, topic.title_en, topic.sort_order,
         published.content_id, published.title AS published_title,
         published.summary, published.body, published.safety_note,
         published.interpretation_type, published.author_name,
         published.editorial_attribution, published.is_ai_assisted,
         published.source_json, published.scriptural_reviewer_name,
         published.scriptural_reviewed_at
  FROM wisdom_topics AS topic
  LEFT JOIN LATERAL (
    SELECT topic_content.content_id, topic_content.title, topic_content.summary,
           topic_content.body, topic_content.safety_note, topic_content.interpretation_type,
           item.author_name, item.editorial_attribution, item.is_ai_assisted,
           jsonb_build_object(
             'id', editorial_source.source_id,
             'name', editorial_source.title,
             'authors', editorial_source.authors,
             'publisher', editorial_source.publisher,
             'citation', editorial_source.citation,
             'url', editorial_source.source_url,
             'license', editorial_source.license_name,
             'licenseUrl', editorial_source.license_url,
             'attribution', editorial_source.attribution_text
           ) AS source_json,
           reviewer.display_name AS scriptural_reviewer_name,
           scriptural_review.reviewed_at AS scriptural_reviewed_at
    FROM wisdom_topic_content AS topic_content
    JOIN editorial_content_items AS item
      ON item.content_id = topic_content.content_id
     AND item.content_type = 'wisdom_topic'
     AND item.wisdom_topic_slug = topic_content.topic_slug
     AND item.language_code = topic_content.language_code
     AND item.version = topic_content.version
     AND item.workflow_status = 'published'
    JOIN scripture_sources AS editorial_source
      ON editorial_source.source_id = item.source_id
     AND editorial_source.rights_status = 'approved'
     AND (item.license_reference = editorial_source.license_name
       OR item.license_reference = editorial_source.license_url)
     AND editorial_source_kind_matches(item.content_type, editorial_source.source_kind)
    JOIN translation_reviews AS scriptural_review
      ON scriptural_review.content_id = item.content_id
     AND scriptural_review.review_round = item.review_round
     AND scriptural_review.review_type = 'scriptural'
     AND scriptural_review.decision = 'approved'
     AND scriptural_review.reviewer_is_human
    JOIN editorial_users AS reviewer
      ON reviewer.user_id = scriptural_review.reviewer_user_id
     AND reviewer.active AND reviewer.is_human
    WHERE topic_content.topic_slug = topic.slug
      AND topic_content.language_code = $1::text
      AND topic_content.status = 'published'
      AND topic_content.verification_status = 'verified'
      AND topic_content.reviewed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM wisdom_topic_content_references AS mapping
        JOIN scripture_verse_revisions AS revision
          ON revision.revision_id = mapping.canonical_revision_id
         AND revision.chapter_number = mapping.chapter_number
         AND revision.verse_number = mapping.verse_number
         AND revision.verification_status = 'verified'
        JOIN scripture_import_records AS record
          ON record.revision_id = revision.revision_id
         AND record.edition_id = revision.edition_id
         AND record.chapter_number = mapping.chapter_number
         AND record.verse_number = mapping.verse_number
        JOIN scripture_publications AS publication
          ON publication.import_id = record.import_id
         AND publication.edition_id = record.edition_id
         AND publication.status = 'published'
        JOIN scripture_editions AS edition
          ON edition.edition_id = publication.edition_id
         AND edition.verification_status = 'verified'
        JOIN scripture_import_runs AS import_run
          ON import_run.import_id = publication.import_id
         AND import_run.edition_id = publication.edition_id
         AND import_run.source_revision = edition.source_revision
         AND import_run.status = 'validated'
        JOIN scripture_sources AS canonical_source
          ON canonical_source.source_id = edition.source_id
         AND canonical_source.rights_status = 'approved'
        WHERE mapping.content_id = topic_content.content_id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM wisdom_topic_content_references AS mapping
        WHERE mapping.content_id = topic_content.content_id
          AND NOT EXISTS (
            SELECT 1
            FROM scripture_verse_revisions AS revision
            JOIN scripture_import_records AS record
              ON record.revision_id = revision.revision_id
             AND record.edition_id = revision.edition_id
             AND record.chapter_number = mapping.chapter_number
             AND record.verse_number = mapping.verse_number
            JOIN scripture_publications AS publication
              ON publication.import_id = record.import_id
             AND publication.edition_id = record.edition_id
             AND publication.status = 'published'
            JOIN scripture_editions AS edition
              ON edition.edition_id = publication.edition_id
             AND edition.verification_status = 'verified'
            JOIN scripture_import_runs AS import_run
              ON import_run.import_id = publication.import_id
             AND import_run.edition_id = publication.edition_id
             AND import_run.source_revision = edition.source_revision
             AND import_run.status = 'validated'
            JOIN scripture_sources AS canonical_source
              ON canonical_source.source_id = edition.source_id
             AND canonical_source.rights_status = 'approved'
            WHERE revision.revision_id = mapping.canonical_revision_id
              AND revision.chapter_number = mapping.chapter_number
              AND revision.verse_number = mapping.verse_number
              AND revision.verification_status = 'verified'
          )
      )
    ORDER BY topic_content.version DESC
    LIMIT 1
  ) AS published ON TRUE
  WHERE topic.status = 'published'
)
SELECT topic.slug, topic.category_slug,
       CASE WHEN topic.content_id IS NOT NULL THEN topic.published_title
            WHEN $1::text = 'en' THEN topic.title_en END AS title,
       CASE WHEN topic.content_id IS NOT NULL THEN $1::text
            WHEN $1::text = 'en' THEN 'en' END AS title_language,
       topic.summary, topic.body, topic.safety_note,
       topic.interpretation_type::text,
       topic.author_name,
       COALESCE(NULLIF(topic.editorial_attribution, ''),
                source.attribution) AS attribution,
       topic.source_json,
       COALESCE(topic.is_ai_assisted, FALSE) AS is_ai_assisted,
       $1::text AS language_code,
       topic.content_id IS NOT NULL AS content_published,
       reference.chapter_number, reference.verse_number, reference.canonical_revision_id,
       reference.mapping_rationale, reference.source_reference,
       reference.edition_slug, reference.edition_title, reference.edition_reference,
       reference.edition_url, reference.edition_source_revision,
       reference.source_title, reference.source_citation, reference.source_url,
       reference.source_publisher, reference.source_license, reference.source_license_url,
       reference.source_attribution, reference.canonical_content_sha256,
       reference.verse_verified_by, reference.verse_verified_at,
       reference.verse_verification_method, reference.verse_verification_evidence,
       topic.scriptural_reviewer_name, topic.scriptural_reviewed_at
FROM eligible_topics AS topic
LEFT JOIN LATERAL (
  SELECT editorial_source.attribution_text AS attribution
  FROM wisdom_topic_content AS topic_content
  JOIN editorial_content_items AS item ON item.content_id = topic_content.content_id
  JOIN scripture_sources AS editorial_source ON editorial_source.source_id = item.source_id
  WHERE topic_content.content_id = topic.content_id
  LIMIT 1
) AS source ON TRUE
LEFT JOIN LATERAL (
  SELECT mapping.sequence, mapping.chapter_number, mapping.verse_number,
         revision.revision_id AS canonical_revision_id,
         mapping.mapping_rationale,
         COALESCE(mapping.source_reference, record.source_reference) AS source_reference,
         edition.slug AS edition_slug, edition.title AS edition_title,
         edition.reference AS edition_reference, edition.reference_url AS edition_url,
         edition.source_revision AS edition_source_revision,
         canonical_source.title AS source_title,
         canonical_source.citation AS source_citation,
         canonical_source.source_url AS source_url,
         canonical_source.publisher AS source_publisher,
         canonical_source.license_name AS source_license,
         canonical_source.license_url AS source_license_url,
         canonical_source.attribution_text AS source_attribution,
         rtrim(revision.content_sha256::text) AS canonical_content_sha256,
         revision.verified_by AS verse_verified_by,
         revision.verified_at AS verse_verified_at,
         revision.verification_method AS verse_verification_method,
         revision.verification_evidence AS verse_verification_evidence
  FROM wisdom_topic_content_references AS mapping
  JOIN scripture_verse_revisions AS revision
    ON revision.revision_id = mapping.canonical_revision_id
   AND revision.chapter_number = mapping.chapter_number
   AND revision.verse_number = mapping.verse_number
   AND revision.verification_status = 'verified'
  JOIN scripture_import_records AS record
    ON record.revision_id = revision.revision_id
   AND record.edition_id = revision.edition_id
   AND record.chapter_number = mapping.chapter_number
   AND record.verse_number = mapping.verse_number
  JOIN scripture_publications AS publication
    ON publication.import_id = record.import_id
   AND publication.edition_id = record.edition_id
   AND publication.status = 'published'
  JOIN scripture_editions AS edition
    ON edition.edition_id = publication.edition_id
   AND edition.verification_status = 'verified'
  JOIN scripture_import_runs AS import_run
    ON import_run.import_id = publication.import_id
   AND import_run.edition_id = publication.edition_id
   AND import_run.source_revision = edition.source_revision
   AND import_run.status = 'validated'
  JOIN scripture_sources AS canonical_source
    ON canonical_source.source_id = edition.source_id
   AND canonical_source.rights_status = 'approved'
  WHERE mapping.content_id = topic.content_id
  ORDER BY mapping.sequence
) AS reference ON TRUE
ORDER BY topic.sort_order, reference.sequence`

func (p *Postgres) ListWisdomTopics(ctx context.Context, language string) ([]content.WisdomTopic, error) {
	if !content.IsLanguage(language) {
		return nil, errors.New("unsupported language")
	}
	rows, err := p.pool.Query(ctx, publishedWisdomTopicsQuery, language)
	if err != nil {
		return nil, fmt.Errorf("list published wisdom topics: %w", err)
	}
	defer rows.Close()

	topics := make([]content.WisdomTopic, 0, 24)
	positions := make(map[string]int, 24)
	for rows.Next() {
		var slug, categorySlug, languageCode string
		var title, titleLanguage, interpretationType, author, attribution pgtype.Text
		var summary, body, safetyNote pgtype.Text
		var sourceJSON []byte
		var isAIAssisted, contentPublished bool
		var chapterNumber, verseNumber pgtype.Int2
		var canonicalRevisionID pgtype.Int8
		var mappingRationale, sourceReference pgtype.Text
		var editionSlug, editionTitle, editionReference, editionURL, editionSourceRevision pgtype.Text
		var sourceTitle, sourceCitation, sourceURL, sourcePublisher, sourceLicense pgtype.Text
		var sourceLicenseURL, sourceAttribution, canonicalContentSHA256 pgtype.Text
		var scriptureVerifiedBy, scriptureVerificationMethod, scriptureVerificationEvidence pgtype.Text
		var scriptureVerifiedAt, mappingReviewedAt pgtype.Timestamptz
		var mappingReviewedBy pgtype.Text
		if err := rows.Scan(
			&slug, &categorySlug, &title, &titleLanguage,
			&summary, &body, &safetyNote, &interpretationType,
			&author, &attribution, &sourceJSON, &isAIAssisted,
			&languageCode, &contentPublished, &chapterNumber, &verseNumber,
			&canonicalRevisionID, &mappingRationale, &sourceReference,
			&editionSlug, &editionTitle, &editionReference, &editionURL, &editionSourceRevision,
			&sourceTitle, &sourceCitation, &sourceURL, &sourcePublisher, &sourceLicense,
			&sourceLicenseURL, &sourceAttribution, &canonicalContentSHA256,
			&scriptureVerifiedBy, &scriptureVerifiedAt, &scriptureVerificationMethod,
			&scriptureVerificationEvidence, &mappingReviewedBy, &mappingReviewedAt,
		); err != nil {
			return nil, fmt.Errorf("scan wisdom topic: %w", err)
		}

		position, exists := positions[slug]
		if !exists {
			position = len(topics)
			positions[slug] = position
			topic := content.WisdomTopic{
				Slug: slug, CategorySlug: categorySlug, Language: languageCode,
				ContentPublished: contentPublished, References: make([]content.WisdomReference, 0, 3),
			}
			if title.Valid {
				topic.Title = title.String
			}
			if titleLanguage.Valid {
				topic.TitleLanguage = titleLanguage.String
			}
			if summary.Valid {
				value := summary.String
				topic.Summary = &value
			}
			if body.Valid {
				value := body.String
				topic.Body = &value
			}
			if safetyNote.Valid {
				value := safetyNote.String
				topic.SafetyNote = &value
			}
			if interpretationType.Valid {
				value := interpretationType.String
				topic.InterpretationType = &value
			}
			if author.Valid {
				topic.Author = author.String
			}
			if attribution.Valid {
				topic.Attribution = attribution.String
			}
			topic.IsAIAssisted = isAIAssisted
			if len(sourceJSON) > 0 {
				var source content.ContentSource
				if err := json.Unmarshal(sourceJSON, &source); err != nil {
					return nil, fmt.Errorf("decode published wisdom source: %w", err)
				}
				topic.Source = &source
			}
			topics = append(topics, topic)
		}
		if !chapterNumber.Valid || !verseNumber.Valid {
			continue
		}
		reference := content.WisdomReference{
			Chapter: int(chapterNumber.Int16), Verse: int(verseNumber.Int16),
			CanonicalRevisionID: canonicalRevisionID.Int64,
			MappingReviewedAt:   mappingReviewedAt.Time,
			ScriptureVerifiedAt: scriptureVerifiedAt.Time,
		}
		if canonicalContentSHA256.Valid {
			reference.CanonicalContentSHA256 = strings.TrimSpace(canonicalContentSHA256.String)
		}
		if mappingRationale.Valid {
			reference.MappingRationale = mappingRationale.String
		}
		if sourceReference.Valid {
			value := sourceReference.String
			reference.SourceReference = &value
		}
		if editionSlug.Valid {
			reference.EditionSlug = editionSlug.String
		}
		if editionTitle.Valid {
			reference.EditionTitle = editionTitle.String
		}
		if editionReference.Valid {
			reference.EditionReference = editionReference.String
		}
		if editionURL.Valid {
			reference.EditionURL = editionURL.String
		}
		if editionSourceRevision.Valid {
			reference.EditionSourceRevision = editionSourceRevision.String
		}
		if sourceTitle.Valid {
			reference.SourceTitle = sourceTitle.String
		}
		if sourceCitation.Valid {
			reference.SourceCitation = sourceCitation.String
		}
		if sourceURL.Valid {
			reference.SourceURL = sourceURL.String
		}
		if sourcePublisher.Valid {
			reference.SourcePublisher = sourcePublisher.String
		}
		if sourceLicense.Valid {
			reference.SourceLicense = sourceLicense.String
		}
		if sourceLicenseURL.Valid {
			value := sourceLicenseURL.String
			reference.SourceLicenseURL = &value
		}
		if sourceAttribution.Valid {
			reference.SourceAttribution = sourceAttribution.String
		}
		if scriptureVerifiedBy.Valid {
			reference.ScriptureVerifiedBy = scriptureVerifiedBy.String
		}
		if scriptureVerifiedAt.Valid {
			reference.ScriptureVerifiedAt = scriptureVerifiedAt.Time
		}
		if scriptureVerificationMethod.Valid {
			reference.ScriptureVerificationMethod = scriptureVerificationMethod.String
		}
		if scriptureVerificationEvidence.Valid {
			reference.ScriptureVerificationEvidence = scriptureVerificationEvidence.String
		}
		if mappingReviewedBy.Valid {
			reference.MappingReviewedBy = mappingReviewedBy.String
		}
		if mappingReviewedAt.Valid {
			reference.MappingReviewedAt = mappingReviewedAt.Time
		}
		topics[position].References = append(topics[position].References, reference)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate published wisdom topics: %w", err)
	}
	return topics, nil
}

const publishedWisdomCategoriesQuery = `
SELECT category.slug,
       CASE WHEN published.content_id IS NOT NULL THEN published.title
            WHEN $1::text = 'en' THEN category.title_en END AS title,
       CASE WHEN published.content_id IS NOT NULL THEN $1::text
            WHEN $1::text = 'en' THEN 'en' END AS title_language,
       published.description, published.author_name,
       COALESCE(NULLIF(published.editorial_attribution, ''), source.attribution_text) AS attribution,
       CASE WHEN source.source_id IS NULL THEN NULL ELSE jsonb_build_object(
         'id', source.source_id,
         'name', source.title,
         'authors', source.authors,
         'publisher', source.publisher,
         'citation', source.citation,
         'url', source.source_url,
         'license', source.license_name,
         'licenseUrl', source.license_url,
         'attribution', source.attribution_text
       ) END AS source_json,
       COALESCE(published.is_ai_assisted, FALSE) AS is_ai_assisted,
       published.content_id IS NOT NULL AS content_published,
       (SELECT count(*)::integer FROM wisdom_topics AS topic
        WHERE topic.category_slug = category.slug AND topic.status = 'published') AS topic_count
FROM wisdom_categories AS category
LEFT JOIN LATERAL (
  SELECT category_content.content_id, category_content.title,
         category_content.description, item.author_name,
         item.editorial_attribution, item.is_ai_assisted, item.source_id
  FROM wisdom_category_content AS category_content
  JOIN editorial_content_items AS item
    ON item.content_id = category_content.content_id
   AND item.content_type = 'wisdom_category'
   AND item.wisdom_category_slug = category_content.category_slug
   AND item.language_code = category_content.language_code
   AND item.version = category_content.version
   AND item.workflow_status = 'published'
  JOIN scripture_sources AS editorial_source
    ON editorial_source.source_id = item.source_id
   AND editorial_source.rights_status = 'approved'
   AND (item.license_reference = editorial_source.license_name
     OR item.license_reference = editorial_source.license_url)
   AND editorial_source_kind_matches(item.content_type, editorial_source.source_kind)
  WHERE category_content.category_slug = category.slug
    AND category_content.language_code = $1::text
    AND category_content.status = 'published'
    AND category_content.verification_status = 'verified'
    AND category_content.reviewed_at IS NOT NULL
  ORDER BY category_content.version DESC
  LIMIT 1
) AS published ON TRUE
LEFT JOIN scripture_sources AS source ON source.source_id = published.source_id
ORDER BY category.sort_order`

func (p *Postgres) ListWisdomCategories(ctx context.Context, language string) ([]content.WisdomCategory, error) {
	if !content.IsLanguage(language) {
		return nil, errors.New("unsupported language")
	}
	rows, err := p.pool.Query(ctx, publishedWisdomCategoriesQuery, language)
	if err != nil {
		return nil, fmt.Errorf("list published wisdom categories: %w", err)
	}
	defer rows.Close()

	categories := make([]content.WisdomCategory, 0, 8)
	positions := make(map[string]int, 8)
	for rows.Next() {
		var slug string
		var title, titleLanguage, description, author, attribution pgtype.Text
		var sourceJSON []byte
		var isAIAssisted, contentPublished bool
		var topicCount int
		if err := rows.Scan(&slug, &title, &titleLanguage, &description, &author,
			&attribution, &sourceJSON, &isAIAssisted, &contentPublished, &topicCount); err != nil {
			return nil, fmt.Errorf("scan wisdom category: %w", err)
		}
		category := content.WisdomCategory{
			Slug: slug, Language: language, TopicCount: topicCount,
			ContentPublished: contentPublished, Topics: make([]content.WisdomTopic, 0, topicCount),
		}
		if title.Valid {
			category.Title = title.String
		}
		if titleLanguage.Valid {
			category.TitleLanguage = titleLanguage.String
		}
		if description.Valid {
			value := description.String
			category.Description = &value
		}
		if author.Valid {
			category.Author = author.String
		}
		if attribution.Valid {
			category.Attribution = attribution.String
		}
		category.IsAIAssisted = isAIAssisted
		if len(sourceJSON) > 0 {
			var source content.ContentSource
			if err := json.Unmarshal(sourceJSON, &source); err != nil {
				return nil, fmt.Errorf("decode published wisdom category source: %w", err)
			}
			category.Source = &source
		}
		positions[slug] = len(categories)
		categories = append(categories, category)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate published wisdom categories: %w", err)
	}

	topics, err := p.ListWisdomTopics(ctx, language)
	if err != nil {
		return nil, err
	}
	for _, topic := range topics {
		position, ok := positions[topic.CategorySlug]
		if !ok {
			continue
		}
		categories[position].Topics = append(categories[position].Topics, topic)
		if topic.ContentPublished {
			categories[position].PublishedTopicCount++
		}
	}
	return categories, nil
}

func (p *Postgres) GetWisdomCategory(ctx context.Context, slug, language string) (content.WisdomCategory, error) {
	categories, err := p.ListWisdomCategories(ctx, language)
	if err != nil {
		return content.WisdomCategory{}, err
	}
	for _, category := range categories {
		if category.Slug == slug {
			return category, nil
		}
	}
	return content.WisdomCategory{}, content.ErrNotFound
}

func (p *Postgres) GetWisdomTopic(ctx context.Context, slug, language string) (content.WisdomTopic, error) {
	topics, err := p.ListWisdomTopics(ctx, language)
	if err != nil {
		return content.WisdomTopic{}, err
	}
	for _, topic := range topics {
		if topic.Slug == slug {
			return topic, nil
		}
	}
	return content.WisdomTopic{}, content.ErrNotFound
}

func (p *Postgres) searchWisdomDiscovery(ctx context.Context, language, query string) ([]content.SearchResult, error) {
	needle := strings.ToLower(strings.TrimSpace(query))
	if needle == "" {
		return []content.SearchResult{}, nil
	}
	matches := func(values ...string) bool {
		for _, value := range values {
			if strings.Contains(strings.ToLower(value), needle) {
				return true
			}
		}
		return false
	}

	results := make([]content.SearchResult, 0, 12)
	topics, err := p.ListWisdomTopics(ctx, language)
	if err != nil {
		return nil, err
	}
	for _, topic := range topics {
		if !topic.ContentPublished || !matches(topic.Title, dereferenceText(topic.Summary), dereferenceText(topic.Body)) {
			continue
		}
		result := content.SearchResult{
			Type: "topic", Title: topic.Title, Description: dereferenceText(topic.Summary),
			Href: "/" + language + "/wisdom/" + topic.Slug, Language: language,
			TitleLanguage: topic.TitleLanguage, DescriptionLanguage: language,
			Author: topic.Author,
		}
		if topic.Source != nil {
			result.Source = topic.Source.Name
			result.License = topic.Source.License
		}
		results = append(results, result)
	}

	categories, err := p.ListWisdomCategories(ctx, language)
	if err != nil {
		return nil, err
	}
	for _, category := range categories {
		if !category.ContentPublished || !matches(category.Title, dereferenceText(category.Description)) {
			continue
		}
		result := content.SearchResult{
			Type: "category", Title: category.Title, Description: dereferenceText(category.Description),
			Href: "/" + language + "/wisdom/category/" + category.Slug, Language: language,
			TitleLanguage: category.TitleLanguage, DescriptionLanguage: language,
			Author: category.Author,
		}
		if category.Source != nil {
			result.Source = category.Source.Name
			result.License = category.Source.License
		}
		results = append(results, result)
	}
	return results, nil
}

func dereferenceText(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}
