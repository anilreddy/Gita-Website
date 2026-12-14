package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (p *Postgres) AuthenticateEditorialKey(ctx context.Context, tokenHash string) (content.EditorialIdentity, error) {
	var identity content.EditorialIdentity
	var roles []string
	err := p.pool.QueryRow(ctx, `
		SELECT user_record.user_id::text, user_record.email, user_record.display_name,
		       array_agg(user_role.role::text ORDER BY user_role.role::text)
		FROM editorial_api_keys AS api_key
		JOIN editorial_users AS user_record
		  ON user_record.user_id = api_key.user_id AND user_record.active
		JOIN editorial_user_roles AS user_role ON user_role.user_id = user_record.user_id
		WHERE api_key.token_sha256 = $1
		  AND api_key.revoked_at IS NULL
		  AND (api_key.expires_at IS NULL OR api_key.expires_at > now())
		GROUP BY user_record.user_id, user_record.email, user_record.display_name`, tokenHash).Scan(
		&identity.ID, &identity.Email, &identity.DisplayName, &roles,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialIdentity{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialIdentity{}, fmt.Errorf("authenticate editorial key: %w", err)
	}
	identity.Roles = make([]content.EditorialRole, 0, len(roles))
	for _, role := range roles {
		identity.Roles = append(identity.Roles, content.EditorialRole(role))
	}
	return identity, nil
}

func (p *Postgres) editorialIdentityTx(ctx context.Context, tx pgx.Tx, identity content.EditorialIdentity) error {
	if identity.ID == "" || len(identity.Roles) == 0 {
		return errors.New("authenticated editorial identity is required")
	}
	var active bool
	err := tx.QueryRow(ctx, `SELECT active FROM editorial_users WHERE user_id = $1::uuid`, identity.ID).Scan(&active)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("validate editorial identity: %w", err)
	}
	if !active {
		return errors.New("editorial account is inactive")
	}
	var assigned []string
	err = tx.QueryRow(ctx, `
		SELECT array_agg(role::text ORDER BY role::text)
		FROM editorial_user_roles WHERE user_id = $1::uuid`, identity.ID).Scan(&assigned)
	if err != nil {
		return fmt.Errorf("load assigned editorial roles: %w", err)
	}
	for _, requested := range identity.Roles {
		found := false
		for _, actual := range assigned {
			if string(requested) == actual {
				found = true
				break
			}
		}
		if !found {
			return errors.New("editorial identity roles have changed; authenticate again")
		}
	}
	return nil
}

func hasAssignedEditorialRole(identity content.EditorialIdentity, role content.EditorialRole) bool {
	for _, assigned := range identity.Roles {
		if assigned == role {
			return true
		}
	}
	return false
}

func validateEditorialDraft(input content.EditorialDraftInput) error {
	if !content.IsLanguage(input.Language) {
		return errors.New("unsupported language")
	}
	if input.ContentType != content.ContentTypeVerseTranslation &&
		input.ContentType != content.ContentTypeWordMeanings &&
		input.ContentType != content.ContentTypeVerseExplanation &&
		input.ContentType != content.ContentTypeChapterTranslation &&
		input.ContentType != content.ContentTypeWisdomCategory &&
		input.ContentType != content.ContentTypeWisdomTopic {
		return errors.New("unsupported content type")
	}
	isWisdom := input.ContentType == content.ContentTypeWisdomCategory || input.ContentType == content.ContentTypeWisdomTopic
	if isWisdom {
		if input.Chapter != 0 || input.Verse != nil || input.CanonicalRevisionID != nil {
			return errors.New("wisdom editorial records use a category or topic target, not a chapter or canonical revision")
		}
		if strings.TrimSpace(input.AuthorName) == "" {
			return errors.New("wisdom content requires author attribution")
		}
		if input.ContentType == content.ContentTypeWisdomCategory {
			if strings.TrimSpace(input.CategorySlug) == "" || strings.TrimSpace(input.TopicSlug) != "" {
				return errors.New("a category slug is required and a topic slug must be omitted")
			}
		} else if strings.TrimSpace(input.TopicSlug) == "" || strings.TrimSpace(input.CategorySlug) != "" {
			return errors.New("a topic slug is required and a category slug must be omitted")
		}
	} else {
		if input.Chapter < 1 || input.Chapter > 18 {
			return errors.New("chapter reference must be between 1 and 18")
		}
		if strings.TrimSpace(input.CategorySlug) != "" || strings.TrimSpace(input.TopicSlug) != "" {
			return errors.New("chapter and verse editorial records cannot contain wisdom taxonomy targets")
		}
		if input.ContentType == content.ContentTypeChapterTranslation {
			if input.Verse != nil || input.CanonicalRevisionID != nil {
				return errors.New("chapter translations cannot contain a verse or verse revision")
			}
		} else if input.Verse == nil || *input.Verse < 1 || *input.Verse > 100 {
			return errors.New("a valid verse reference is required")
		}
	}
	if input.SourceID == nil || *input.SourceID < 1 {
		return errors.New("a registered, rights-approved source is required")
	}
	if strings.TrimSpace(input.LicenseReference) == "" {
		return errors.New("a source license reference is required")
	}
	if input.ContentType == content.ContentTypeVerseTranslation && strings.TrimSpace(input.TranslatorName) == "" {
		return errors.New("translator attribution is required")
	}
	if input.ContentType == content.ContentTypeVerseExplanation && strings.TrimSpace(input.AuthorName) == "" {
		return errors.New("explanation author attribution is required")
	}
	switch input.ContentType {
	case content.ContentTypeVerseTranslation:
		if strings.TrimSpace(input.Payload.Translation) == "" {
			return errors.New("translation text is required")
		}
	case content.ContentTypeWordMeanings:
		if len(input.Payload.WordMeanings) == 0 {
			return errors.New("at least one word meaning is required")
		}
		for _, word := range input.Payload.WordMeanings {
			if strings.TrimSpace(word.SanskritWord) == "" || strings.TrimSpace(word.LocalizedMeaning) == "" {
				return errors.New("each word meaning needs a Sanskrit word and localized meaning")
			}
		}
	case content.ContentTypeVerseExplanation:
		if strings.TrimSpace(input.Payload.Explanation) == "" || strings.TrimSpace(input.Payload.InterpretationType) == "" {
			return errors.New("explanation text and interpretation type are required")
		}
		if !validInterpretationType(input.Payload.InterpretationType) {
			return errors.New("unsupported interpretation type")
		}
	case content.ContentTypeChapterTranslation:
		if strings.TrimSpace(input.Payload.ChapterSummary) == "" {
			return errors.New("chapter summary is required")
		}
	case content.ContentTypeWisdomCategory:
		if strings.TrimSpace(input.Payload.WisdomTitle) == "" || strings.TrimSpace(input.Payload.WisdomSummary) == "" {
			return errors.New("category title and description are required")
		}
	case content.ContentTypeWisdomTopic:
		if strings.TrimSpace(input.Payload.WisdomTitle) == "" ||
			strings.TrimSpace(input.Payload.WisdomSummary) == "" ||
			strings.TrimSpace(input.Payload.WisdomBody) == "" ||
			strings.TrimSpace(input.Payload.WisdomSafetyNote) == "" {
			return errors.New("topic title, summary, interpretation, and safety note are required")
		}
		if !validInterpretationType(input.Payload.InterpretationType) {
			return errors.New("unsupported interpretation type")
		}
		if len(input.Payload.WisdomReferences) == 0 {
			return errors.New("at least one explicit scripture mapping is required")
		}
		seenReferences := make(map[string]struct{}, len(input.Payload.WisdomReferences))
		for _, reference := range input.Payload.WisdomReferences {
			if reference.Chapter < 1 || reference.Chapter > 18 || reference.Verse < 1 || reference.Verse > 100 {
				return errors.New("scripture mappings must use a valid chapter and verse")
			}
			if strings.TrimSpace(reference.MappingRationale) == "" {
				return errors.New("each scripture mapping requires an editorial rationale")
			}
			if reference.CanonicalRevisionID != nil && *reference.CanonicalRevisionID < 1 {
				return errors.New("canonical revision IDs must be positive")
			}
			if reference.SourceReference != "" && strings.TrimSpace(reference.SourceReference) == "" {
				return errors.New("source references cannot contain only whitespace")
			}
			key := fmt.Sprintf("%d:%d", reference.Chapter, reference.Verse)
			if _, exists := seenReferences[key]; exists {
				return errors.New("duplicate scripture mappings are not allowed")
			}
			seenReferences[key] = struct{}{}
		}
	}
	return nil
}

func validInterpretationType(value string) bool {
	switch value {
	case "simple_explanation", "contextual_note", "traditional_commentary", "practical_interpretation":
		return true
	default:
		return false
	}
}

func validEditorialSourceKind(contentType content.EditorialContentType, sourceKind string) bool {
	switch contentType {
	case content.ContentTypeVerseTranslation, content.ContentTypeChapterTranslation:
		return sourceKind == "translation" || sourceKind == "editorial" || sourceKind == "other"
	case content.ContentTypeWordMeanings, content.ContentTypeVerseExplanation, content.ContentTypeWisdomTopic:
		return sourceKind == "commentary" || sourceKind == "editorial" || sourceKind == "other"
	case content.ContentTypeWisdomCategory:
		return sourceKind == "editorial" || sourceKind == "other"
	default:
		return false
	}
}

func (p *Postgres) validateEditorialSource(ctx context.Context, tx pgx.Tx, input content.EditorialDraftInput) error {
	var licenseName, sourceKind string
	var licenseURL pgtype.Text
	var rightsStatus string
	err := tx.QueryRow(ctx, `
		SELECT rights_status::text, license_name, license_url, source_kind::text
		FROM scripture_sources WHERE source_id = $1`, *input.SourceID).Scan(&rightsStatus, &licenseName, &licenseURL, &sourceKind)
	if errors.Is(err, pgx.ErrNoRows) {
		return errors.New("source record does not exist")
	}
	if err != nil {
		return fmt.Errorf("load editorial source: %w", err)
	}
	if rightsStatus != "approved" {
		return errors.New("source rights have not been approved")
	}
	if !validEditorialSourceKind(input.ContentType, sourceKind) {
		return errors.New("source kind does not match the editorial content type")
	}
	if input.LicenseReference != licenseName && (!licenseURL.Valid || input.LicenseReference != licenseURL.String) {
		return errors.New("license reference must match the registered source license name or URL")
	}
	if input.ContentType == content.ContentTypeWisdomCategory {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM wisdom_categories WHERE slug = $1)`, input.CategorySlug).Scan(&exists); err != nil {
			return fmt.Errorf("validate wisdom category target: %w", err)
		}
		if !exists {
			return errors.New("wisdom category does not exist")
		}
		return nil
	}
	if input.ContentType == content.ContentTypeWisdomTopic {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM wisdom_topics WHERE slug = $1 AND status = 'published')`, input.TopicSlug).Scan(&exists); err != nil {
			return fmt.Errorf("validate wisdom topic target: %w", err)
		}
		if !exists {
			return errors.New("wisdom topic does not exist")
		}
		return nil
	}
	var validChapter bool
	if input.Verse == nil {
		err = tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM chapters WHERE number = $1)`, int16(input.Chapter)).Scan(&validChapter)
	} else {
		err = tx.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM chapters WHERE number = $1 AND verse_count >= $2
		)`, int16(input.Chapter), int16(*input.Verse)).Scan(&validChapter)
	}
	if err != nil {
		return fmt.Errorf("validate chapter and verse reference: %w", err)
	}
	if !validChapter {
		return errors.New("chapter or verse reference does not exist")
	}
	if input.CanonicalRevisionID == nil {
		return nil
	}
	if input.Verse == nil {
		return errors.New("chapter translations cannot reference a verse revision")
	}
	var validRevision bool
	err = tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM scripture_verse_revisions AS revision
			JOIN scripture_editions AS edition ON edition.edition_id = revision.edition_id
			JOIN scripture_sources AS canonical_source
			  ON canonical_source.source_id = edition.source_id AND canonical_source.rights_status = 'approved'
			WHERE revision.revision_id = $1
			  AND revision.chapter_number = $2 AND revision.verse_number = $3
			  AND revision.verification_status = 'verified'
			  AND edition.verification_status = 'verified'
		)`, *input.CanonicalRevisionID, int16(input.Chapter), int16(*input.Verse)).Scan(&validRevision)
	if err != nil {
		return fmt.Errorf("validate canonical Sanskrit revision: %w", err)
	}
	if !validRevision {
		return errors.New("canonical revision must be verified and match the verse reference")
	}
	return nil
}

func nullableSmallint(value *int) *int16 {
	if value == nil {
		return nil
	}
	converted := int16(*value)
	return &converted
}

func nullableUUID(value *string) any {
	if value == nil || strings.TrimSpace(*value) == "" {
		return nil
	}
	return *value
}

func editorialKeyForInput(input content.EditorialDraftInput) string {
	if input.ContentType == content.ContentTypeWisdomCategory {
		return fmt.Sprintf("%s:%s:%s", input.ContentType, input.CategorySlug, input.Language)
	}
	if input.ContentType == content.ContentTypeWisdomTopic {
		return fmt.Sprintf("%s:%s:%s", input.ContentType, input.TopicSlug, input.Language)
	}
	verse := "chapter"
	if input.Verse != nil {
		verse = fmt.Sprint(*input.Verse)
	}
	return fmt.Sprintf("%s:%d:%s:%s", input.ContentType, input.Chapter, verse, input.Language)
}

func nullableChapter(input content.EditorialDraftInput) *int16 {
	if input.Chapter < 1 {
		return nil
	}
	value := int16(input.Chapter)
	return &value
}

func (p *Postgres) CreateEditorialDraft(ctx context.Context, identity content.EditorialIdentity, input content.EditorialDraftInput) (content.EditorialContent, error) {
	if !identity.HasRole(content.RoleWriter) {
		return content.EditorialContent{}, errors.New("writer role required")
	}
	if err := validateEditorialDraft(input); err != nil {
		return content.EditorialContent{}, err
	}
	snapshot, err := json.Marshal(input)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("encode editorial draft history: %w", err)
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin editorial draft transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	if err := p.validateEditorialSource(ctx, tx, input); err != nil {
		return content.EditorialContent{}, err
	}
	lockKey := editorialKeyForInput(input)
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, lockKey); err != nil {
		return content.EditorialContent{}, fmt.Errorf("lock editorial version allocation: %w", err)
	}
	var version int
	err = tx.QueryRow(ctx, `SELECT COALESCE(max(version), 0) + 1
		FROM editorial_content_items
		WHERE content_type = $1::editorial_content_type
		  AND chapter_number IS NOT DISTINCT FROM $2::smallint
		  AND verse_number IS NOT DISTINCT FROM $3::smallint
		  AND wisdom_category_slug IS NOT DISTINCT FROM NULLIF($4::text, '')
		  AND wisdom_topic_slug IS NOT DISTINCT FROM NULLIF($5::text, '')
		  AND language_code = $6`,
		string(input.ContentType), nullableChapter(input), nullableSmallint(input.Verse),
		input.CategorySlug, input.TopicSlug, input.Language).Scan(&version)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("allocate editorial version: %w", err)
	}
	var itemID string
	err = tx.QueryRow(ctx, `
		INSERT INTO editorial_content_items
		(content_type, chapter_number, verse_number, wisdom_category_slug, wisdom_topic_slug,
		 language_code, version, workflow_status, source_id, canonical_revision_id,
		 license_reference, translator_name, translator_user_id, author_name,
		 editorial_attribution, is_ai_assisted, created_by_user_id, updated_by_user_id)
		VALUES ($1::editorial_content_type, $2, $3, NULLIF($4::text, ''), NULLIF($5::text, ''),
		        $6, $7, 'draft', $8, $9, $10, NULLIF($11, ''), $12::uuid,
		        NULLIF($13, ''), NULLIF($14, ''), $15, $16::uuid, $16::uuid)
		RETURNING content_id::text`,
		string(input.ContentType), nullableChapter(input), nullableSmallint(input.Verse),
		input.CategorySlug, input.TopicSlug, input.Language, version, *input.SourceID,
		input.CanonicalRevisionID, input.LicenseReference, input.TranslatorName,
		nullableUUID(input.TranslatorUserID), input.AuthorName, input.EditorialAttribution,
		input.IsAIAssisted, identity.ID,
	).Scan(&itemID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("create editorial content record: %w", err)
	}
	if err := insertEditorialPayload(ctx, tx, itemID, input); err != nil {
		return content.EditorialContent{}, err
	}
	if err := appendEditorialRevision(ctx, tx, itemID, identity.ID, snapshot, "Draft created with provenance."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, itemID, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial draft: %w", err)
	}
	return item, nil
}

type pgconnCommandTag interface {
	RowsAffected() int64
}

func insertEditorialPayload(ctx context.Context, tx pgx.Tx, id string, input content.EditorialDraftInput) error {
	var tag pgconnCommandTag
	var err error
	switch input.ContentType {
	case content.ContentTypeVerseTranslation:
		tag, err = tx.Exec(ctx, `
			INSERT INTO verse_translations
			(content_id, version, chapter_number, verse_number, language_code, translation,
			 source_name, source_url, source_id, canonical_revision_id, status, verification_status)
			SELECT item.content_id, item.version, item.chapter_number, item.verse_number,
			       item.language_code, $2, source.title, source.source_url, source.source_id,
			       item.canonical_revision_id, 'draft', 'pending'
			FROM editorial_content_items AS item
			JOIN scripture_sources AS source ON source.source_id = item.source_id
			WHERE item.content_id = $1::uuid AND item.content_type = 'verse_translation'`,
			id, input.Payload.Translation)
	case content.ContentTypeWordMeanings:
		for sequence, word := range input.Payload.WordMeanings {
			rowTag, insertErr := tx.Exec(ctx, `
				INSERT INTO verse_word_meanings
				(content_id, version, chapter_number, verse_number, language_code, sequence,
				 word, transliteration, meaning, grammatical_notes, contextual_notes,
				 source_id, status, verification_status)
				SELECT item.content_id, item.version, item.chapter_number, item.verse_number,
				       item.language_code, $2, $3, NULLIF($4, ''), $5, NULLIF($6, ''), NULLIF($7, ''),
				       item.source_id, 'draft', 'pending'
				FROM editorial_content_items AS item
				WHERE item.content_id = $1::uuid AND item.content_type = 'word_meanings'`,
				id, sequence+1, word.SanskritWord, word.Transliteration, word.LocalizedMeaning,
				word.GrammaticalNotes, word.ContextualNotes)
			if insertErr != nil {
				return fmt.Errorf("insert word meaning draft: %w", insertErr)
			}
			if rowTag.RowsAffected() != 1 {
				return errors.New("word meaning draft was not linked to its editorial record")
			}
		}
		return nil
	case content.ContentTypeVerseExplanation:
		tag, err = tx.Exec(ctx, `
			INSERT INTO commentaries
			(content_id, version, chapter_number, verse_number, language_code,
			 author_name, source_name, source_url, source_id, interpretation_type,
			 body, status, verification_status)
			SELECT item.content_id, item.version, item.chapter_number, item.verse_number,
			       item.language_code, item.author_name, source.title, source.source_url,
			       source.source_id, $2::interpretation_type, $3, 'draft', 'pending'
			FROM editorial_content_items AS item
			JOIN scripture_sources AS source ON source.source_id = item.source_id
			WHERE item.content_id = $1::uuid AND item.content_type = 'verse_explanation'`,
			id, input.Payload.InterpretationType, input.Payload.Explanation)
	case content.ContentTypeChapterTranslation:
		keyConcepts := input.Payload.KeyConcepts
		if keyConcepts == nil {
			keyConcepts = []string{}
		}
		learningObjectives := input.Payload.LearningObjectives
		if learningObjectives == nil {
			learningObjectives = []string{}
		}
		concepts, marshalErr := json.Marshal(keyConcepts)
		if marshalErr != nil {
			return fmt.Errorf("encode chapter concepts: %w", marshalErr)
		}
		objectives, marshalErr := json.Marshal(learningObjectives)
		if marshalErr != nil {
			return fmt.Errorf("encode chapter objectives: %w", marshalErr)
		}
		tag, err = tx.Exec(ctx, `
			INSERT INTO chapter_summaries
			(content_id, version, chapter_number, language_code, summary, introduction,
			 key_concepts, learning_objectives, title, source_id, status, verification_status)
			SELECT item.content_id, item.version, item.chapter_number, item.language_code,
			       $2, NULLIF($3, ''), $4::jsonb, $5::jsonb, NULLIF($6, ''),
			       source.source_id, 'draft', 'pending'
			FROM editorial_content_items AS item
			JOIN scripture_sources AS source ON source.source_id = item.source_id
			WHERE item.content_id = $1::uuid AND item.content_type = 'chapter_translation'`,
			id, input.Payload.ChapterSummary, input.Payload.Introduction, concepts,
			objectives, input.Payload.ChapterTitle)
	case content.ContentTypeWisdomCategory:
		tag, err = tx.Exec(ctx, `
			INSERT INTO wisdom_category_content
			(content_id, category_slug, language_code, version, title, description,
			 source_id, status, verification_status)
			SELECT item.content_id, item.wisdom_category_slug, item.language_code, item.version,
			       $2, $3, item.source_id, 'draft', 'pending'
			FROM editorial_content_items AS item
			WHERE item.content_id = $1::uuid AND item.content_type = 'wisdom_category'`,
			id, input.Payload.WisdomTitle, input.Payload.WisdomSummary)
	case content.ContentTypeWisdomTopic:
		tag, err = tx.Exec(ctx, `
			INSERT INTO wisdom_topic_content
			(content_id, topic_slug, language_code, version, title, summary, body,
			 safety_note, interpretation_type, source_id, status, verification_status)
			SELECT item.content_id, item.wisdom_topic_slug, item.language_code, item.version,
			       $2, $3, $4, $5, $6::interpretation_type, item.source_id, 'draft', 'pending'
			FROM editorial_content_items AS item
			WHERE item.content_id = $1::uuid AND item.content_type = 'wisdom_topic'`,
			id, input.Payload.WisdomTitle, input.Payload.WisdomSummary, input.Payload.WisdomBody,
			input.Payload.WisdomSafetyNote, input.Payload.InterpretationType)
		if err != nil {
			return fmt.Errorf("insert wisdom topic draft: %w", err)
		}
		if tag.RowsAffected() != 1 {
			return errors.New("wisdom topic draft was not linked to its editorial record")
		}
		for sequence, reference := range input.Payload.WisdomReferences {
			referenceTag, insertErr := tx.Exec(ctx, `
				INSERT INTO wisdom_topic_content_references
				(content_id, sequence, chapter_number, verse_number, canonical_revision_id,
				 source_reference, mapping_rationale)
				SELECT item.content_id, $2, $3, $4, $5, NULLIF($6, ''), $7
				FROM editorial_content_items AS item
				WHERE item.content_id = $1::uuid AND item.content_type = 'wisdom_topic'`,
				id, int16(sequence+1), int16(reference.Chapter), int16(reference.Verse),
				reference.CanonicalRevisionID, reference.SourceReference, reference.MappingRationale)
			if insertErr != nil {
				return fmt.Errorf("insert wisdom scripture mapping: %w", insertErr)
			}
			if referenceTag.RowsAffected() != 1 {
				return errors.New("wisdom scripture mapping was not linked to its editorial record")
			}
		}
		return nil
	}
	if err != nil {
		return fmt.Errorf("insert typed editorial draft: %w", err)
	}
	if tag == nil || tag.RowsAffected() != 1 {
		return errors.New("typed editorial draft was not linked to its content record")
	}
	return nil
}

func appendEditorialRevision(ctx context.Context, tx pgx.Tx, id, actor string, snapshot []byte, reason string) error {
	if _, err := tx.Exec(ctx, `SELECT append_editorial_content_revision($1::uuid, $2::uuid, $3::jsonb, $4)`,
		id, actor, snapshot, reason); err != nil {
		return fmt.Errorf("append editorial content history: %w", err)
	}
	return nil
}

func (p *Postgres) UpdateEditorialDraft(ctx context.Context, identity content.EditorialIdentity, id string, input content.EditorialDraftInput) (content.EditorialContent, error) {
	if !identity.HasRole(content.RoleWriter) {
		return content.EditorialContent{}, errors.New("writer role required")
	}
	if err := validateEditorialDraft(input); err != nil {
		return content.EditorialContent{}, err
	}
	snapshot, err := json.Marshal(input)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("encode editorial draft history: %w", err)
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin editorial update transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	if err := p.validateEditorialSource(ctx, tx, input); err != nil {
		return content.EditorialContent{}, err
	}
	var authorID, storedType, storedLanguage string
	var chapter, storedVerse pgtype.Int2
	var storedCategorySlug, storedTopicSlug pgtype.Text
	err = tx.QueryRow(ctx, `
		SELECT created_by_user_id::text, content_type::text, chapter_number,
		       verse_number, wisdom_category_slug, wisdom_topic_slug, language_code
		FROM editorial_content_items
		WHERE content_id = $1::uuid AND workflow_status IN ('draft', 'revision_requested')
		FOR UPDATE`, id).Scan(&authorID, &storedType, &chapter, &storedVerse,
		&storedCategorySlug, &storedTopicSlug, &storedLanguage)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load draft for editing: %w", err)
	}
	if authorID != identity.ID && !identity.HasRole(content.RoleAdministrator) {
		return content.EditorialContent{}, errors.New("only the draft author or administrator may edit this content")
	}
	chapterMatches := chapter.Valid == (input.Chapter > 0) && (!chapter.Valid || int(chapter.Int16) == input.Chapter)
	verseMatches := storedVerse.Valid == (input.Verse != nil) && (!storedVerse.Valid || int(storedVerse.Int16) == *input.Verse)
	categoryMatches := storedCategorySlug.Valid == (input.CategorySlug != "") && (!storedCategorySlug.Valid || storedCategorySlug.String == input.CategorySlug)
	topicMatches := storedTopicSlug.Valid == (input.TopicSlug != "") && (!storedTopicSlug.Valid || storedTopicSlug.String == input.TopicSlug)
	if storedType != string(input.ContentType) || !chapterMatches || !verseMatches ||
		!categoryMatches || !topicMatches || storedLanguage != input.Language {
		return content.EditorialContent{}, errors.New("content type, taxonomy or scripture target, and language are immutable; create a new version")
	}
	_, err = tx.Exec(ctx, `UPDATE editorial_content_items SET
		source_id = $2, canonical_revision_id = $3, license_reference = $4,
		translator_name = NULLIF($5, ''), translator_user_id = $6::uuid,
		author_name = NULLIF($7, ''), editorial_attribution = NULLIF($8, ''),
		is_ai_assisted = $9, updated_by_user_id = $10::uuid
		WHERE content_id = $1::uuid AND workflow_status IN ('draft', 'revision_requested')`,
		id, *input.SourceID, input.CanonicalRevisionID, input.LicenseReference,
		input.TranslatorName, nullableUUID(input.TranslatorUserID), input.AuthorName,
		input.EditorialAttribution, input.IsAIAssisted, identity.ID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("update editorial metadata: %w", err)
	}
	for _, table := range []string{
		"verse_translations", "verse_word_meanings", "commentaries", "chapter_summaries",
		"wisdom_topic_content_references", "wisdom_topic_content", "wisdom_category_content",
	} {
		if _, err := tx.Exec(ctx, fmt.Sprintf("DELETE FROM %s WHERE content_id = $1::uuid", table), id); err != nil {
			return content.EditorialContent{}, fmt.Errorf("replace typed editorial draft: %w", err)
		}
	}
	if err := insertEditorialPayload(ctx, tx, id, input); err != nil {
		return content.EditorialContent{}, err
	}
	if err := appendEditorialRevision(ctx, tx, id, identity.ID, snapshot, "Draft edited with provenance."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial update: %w", err)
	}
	return item, nil
}

func loadEditorialContent(ctx context.Context, tx pgx.Tx, id string, includePayload bool) (content.EditorialContent, error) {
	var item content.EditorialContent
	var status string
	var submittedAt, approvedAt, publishedAt pgtype.Timestamptz
	var chapterNumber, verseNumber pgtype.Int2
	var categorySlug, topicSlug, translatorUserID, createdByUserID pgtype.Text
	var sourceID, canonicalRevisionID pgtype.Int8
	var sourceJSON []byte
	err := tx.QueryRow(ctx, `
		SELECT item.content_id::text, item.content_type::text, item.chapter_number, item.verse_number,
		       item.wisdom_category_slug, item.wisdom_topic_slug,
		       item.language_code, item.version, item.workflow_status::text, item.review_round,
		       item.source_id, item.canonical_revision_id, COALESCE(item.license_reference, ''),
		       COALESCE(item.translator_name, ''), item.translator_user_id::text,
	       COALESCE(item.author_name, ''), item.created_by_user_id::text,
	       COALESCE(item.editorial_attribution, ''), item.is_ai_assisted,
		       item.created_at, item.updated_at, item.submitted_at, item.approved_at, item.published_at,
		       CASE WHEN source.source_id IS NULL THEN NULL ELSE jsonb_build_object(
		         'id', source.source_id, 'kind', source.source_kind, 'slug', source.slug, 'name', source.title,
		         'url', source.source_url, 'authors', source.authors, 'publisher', source.publisher,
		         'citation', source.citation, 'license', source.license_name, 'licenseUrl', source.license_url,
		         'attribution', source.attribution_text, 'rightsStatus', source.rights_status,
		         'rightsEvidence', source.rights_evidence, 'rightsReviewedBy', source.rights_reviewed_by,
		         'rightsReviewedAt', source.rights_reviewed_at, 'rightsReviewNote', source.rights_review_note
		       ) END AS source
		FROM editorial_content_items AS item
		LEFT JOIN scripture_sources AS source ON source.source_id = item.source_id
		WHERE item.content_id = $1::uuid`, id).Scan(
		&item.ID, &item.ContentType, &chapterNumber, &verseNumber,
		&categorySlug, &topicSlug, &item.Language,
		&item.Version, &status, &item.ReviewRound, &sourceID, &canonicalRevisionID,
		&item.LicenseReference, &item.TranslatorName, &translatorUserID, &item.AuthorName,
		&createdByUserID, &item.EditorialAttribution, &item.IsAIAssisted,
		&item.CreatedAt, &item.UpdatedAt, &submittedAt, &approvedAt, &publishedAt, &sourceJSON)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load editorial content: %w", err)
	}
	item.Status = content.EditorialStatus(status)
	if chapterNumber.Valid {
		item.Chapter = int(chapterNumber.Int16)
	}
	if verseNumber.Valid {
		value := int(verseNumber.Int16)
		item.Verse = &value
	}
	if categorySlug.Valid {
		item.CategorySlug = categorySlug.String
	}
	if topicSlug.Valid {
		item.TopicSlug = topicSlug.String
	}
	if sourceID.Valid {
		value := sourceID.Int64
		item.SourceID = &value
	}
	if canonicalRevisionID.Valid {
		value := canonicalRevisionID.Int64
		item.CanonicalRevisionID = &value
	}
	if translatorUserID.Valid {
		value := translatorUserID.String
		item.TranslatorUserID = &value
	}
	if createdByUserID.Valid {
		value := createdByUserID.String
		item.CreatedByUserID = &value
	}
	if len(sourceJSON) > 0 {
		var source content.EditorialSource
		if err := json.Unmarshal(sourceJSON, &source); err != nil {
			return content.EditorialContent{}, fmt.Errorf("decode editorial source metadata: %w", err)
		}
		item.Source = &source
	}
	if submittedAt.Valid {
		item.SubmittedAt = &submittedAt.Time
	}
	if approvedAt.Valid {
		item.ApprovedAt = &approvedAt.Time
	}
	if publishedAt.Valid {
		item.PublishedAt = &publishedAt.Time
	}
	if !includePayload {
		return item, nil
	}
	var payload []byte
	switch item.ContentType {
	case content.ContentTypeVerseTranslation:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object('translation', translation)
			FROM verse_translations WHERE content_id = $1::uuid`, id).Scan(&payload)
	case content.ContentTypeWordMeanings:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object('wordMeanings', jsonb_agg(jsonb_build_object(
			'sanskritWord', word, 'transliteration', COALESCE(transliteration, ''),
			'localizedMeaning', meaning, 'grammaticalNotes', COALESCE(grammatical_notes, ''),
			'contextualNotes', COALESCE(contextual_notes, '')) ORDER BY sequence))
			FROM verse_word_meanings WHERE content_id = $1::uuid`, id).Scan(&payload)
	case content.ContentTypeVerseExplanation:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object('explanation', body, 'interpretationType', interpretation_type::text)
			FROM commentaries WHERE content_id = $1::uuid`, id).Scan(&payload)
	case content.ContentTypeChapterTranslation:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object('chapterTitle', title, 'chapterSummary', summary,
			'introduction', COALESCE(introduction, ''), 'keyConcepts', key_concepts,
			'learningObjectives', learning_objectives)
			FROM chapter_summaries WHERE content_id = $1::uuid`, id).Scan(&payload)
	case content.ContentTypeWisdomCategory:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object(
			'wisdomTitle', title, 'wisdomSummary', description)
			FROM wisdom_category_content WHERE content_id = $1::uuid`, id).Scan(&payload)
	case content.ContentTypeWisdomTopic:
		err = tx.QueryRow(ctx, `SELECT jsonb_build_object(
			'wisdomTitle', topic.title,
			'wisdomSummary', topic.summary,
			'wisdomBody', topic.body,
			'wisdomSafetyNote', topic.safety_note,
			'interpretationType', topic.interpretation_type::text,
			'references', COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
			  'chapter', reference.chapter_number,
			  'verse', reference.verse_number,
			  'canonicalRevisionId', reference.canonical_revision_id,
			  'sourceReference', reference.source_reference,
			  'mappingRationale', reference.mapping_rationale
		)) ORDER BY reference.sequence) FILTER (WHERE reference.content_id IS NOT NULL), '[]'::jsonb))
			FROM wisdom_topic_content AS topic
			LEFT JOIN wisdom_topic_content_references AS reference ON reference.content_id = topic.content_id
			WHERE topic.content_id = $1::uuid
			GROUP BY topic.title, topic.summary, topic.body, topic.safety_note, topic.interpretation_type`, id).Scan(&payload)
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load editorial payload: %w", err)
	}
	item.Payload = payload
	return item, nil
}

func editorialStatusValid(status content.EditorialStatus) bool {
	switch status {
	case content.EditorialDraft, content.EditorialSubmitted, content.EditorialUnderReview,
		content.EditorialRevisionRequested, content.EditorialApproved, content.EditorialPublished,
		content.EditorialRejected, content.EditorialArchived, content.EditorialUnpublished:
		return true
	default:
		return false
	}
}

func editorialContentTypeValid(contentType content.EditorialContentType) bool {
	switch contentType {
	case content.ContentTypeVerseTranslation, content.ContentTypeWordMeanings,
		content.ContentTypeVerseExplanation, content.ContentTypeChapterTranslation,
		content.ContentTypeWisdomCategory, content.ContentTypeWisdomTopic:
		return true
	default:
		return false
	}
}

func requireEditorialContentAccess(ctx context.Context, tx pgx.Tx, identity content.EditorialIdentity, id string) error {
	var visible bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS (
		  SELECT 1
		  FROM editorial_content_items AS item
		  JOIN editorial_users AS user_record ON user_record.user_id = $2::uuid AND user_record.active
		  WHERE item.content_id = $1::uuid AND EXISTS (
		    SELECT 1 FROM editorial_user_roles AS assigned
		    WHERE assigned.user_id = user_record.user_id AND (
	      assigned.role = 'administrator'
	      OR (item.workflow_status <> 'draft' AND assigned.role = 'publisher')
	      OR (user_record.is_human AND item.workflow_status <> 'draft'
	        AND assigned.role IN ('language_reviewer', 'scriptural_reviewer'))
	      OR (assigned.role = 'writer' AND
		        (item.created_by_user_id = user_record.user_id OR item.translator_user_id = user_record.user_id))
		    )
		  )
		)`, id, identity.ID).Scan(&visible)
	if err != nil {
		return fmt.Errorf("authorize editorial content read: %w", err)
	}
	if !visible {
		return content.ErrNotFound
	}
	return nil
}

func (p *Postgres) GetEditorialContent(ctx context.Context, identity content.EditorialIdentity, id string) (content.EditorialContent, error) {
	if len(identity.Roles) == 0 {
		return content.EditorialContent{}, errors.New("authenticated editorial identity is required")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin editorial content read: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	if err := requireEditorialContentAccess(ctx, tx, identity, id); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial content read: %w", err)
	}
	return item, nil
}

func (p *Postgres) ListEditorialContent(ctx context.Context, identity content.EditorialIdentity, filter content.EditorialListFilter) ([]content.EditorialContent, error) {
	if len(identity.Roles) == 0 {
		return nil, errors.New("authenticated editorial identity is required")
	}
	if filter.Status != "" && !editorialStatusValid(filter.Status) {
		return nil, errors.New("unsupported editorial status")
	}
	if filter.Language != "" && !content.IsLanguage(filter.Language) {
		return nil, errors.New("unsupported language")
	}
	if filter.ContentType != "" && !editorialContentTypeValid(filter.ContentType) {
		return nil, errors.New("unsupported content type")
	}
	if filter.Limit < 1 || filter.Limit > 100 {
		return nil, errors.New("editorial list limit must be between 1 and 100")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, fmt.Errorf("begin editorial queue read: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return nil, err
	}
	var statusFilter, languageFilter, typeFilter any
	if filter.Status != "" {
		statusFilter = string(filter.Status)
	}
	if filter.Language != "" {
		languageFilter = filter.Language
	}
	if filter.ContentType != "" {
		typeFilter = string(filter.ContentType)
	}
	rows, err := tx.Query(ctx, `
		SELECT item.content_id::text
		FROM editorial_content_items AS item
		JOIN editorial_users AS user_record ON user_record.user_id = $1::uuid AND user_record.active
		WHERE ($2::editorial_content_status IS NULL OR item.workflow_status = $2::editorial_content_status)
		  AND ($3::text IS NULL OR item.language_code = $3::text)
		  AND ($4::editorial_content_type IS NULL OR item.content_type = $4::editorial_content_type)
		  AND EXISTS (
		    SELECT 1 FROM editorial_user_roles AS assigned
		    WHERE assigned.user_id = user_record.user_id AND (
		      assigned.role = 'administrator'
		      OR (assigned.role = 'writer' AND
		        (item.created_by_user_id = user_record.user_id OR item.translator_user_id = user_record.user_id))
		      OR (assigned.role = 'publisher' AND item.workflow_status IN ('approved', 'published', 'unpublished', 'archived'))
		      OR (user_record.is_human AND item.workflow_status IN ('submitted_for_review', 'under_review')
		        AND item.created_by_user_id <> user_record.user_id
		        AND item.translator_user_id IS DISTINCT FROM user_record.user_id
		        AND (
		          (assigned.role = 'language_reviewer' AND NOT EXISTS (
		            SELECT 1 FROM translation_reviews AS review
		            WHERE review.content_id = item.content_id AND review.review_round = item.review_round
		              AND review.review_type = 'language'
		          ))
		          OR (assigned.role = 'scriptural_reviewer' AND NOT EXISTS (
		            SELECT 1 FROM translation_reviews AS review
		            WHERE review.content_id = item.content_id AND review.review_round = item.review_round
		              AND review.review_type = 'scriptural'
		          ))
		        )
		      )
		    )
		  )
		ORDER BY item.updated_at DESC, item.content_id DESC
		LIMIT $5`, identity.ID, statusFilter, languageFilter, typeFilter, filter.Limit)
	if err != nil {
		return nil, fmt.Errorf("list editorial content: %w", err)
	}
	ids := make([]string, 0, filter.Limit)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan editorial queue item: %w", err)
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, fmt.Errorf("iterate editorial queue: %w", err)
	}
	rows.Close()
	items := make([]content.EditorialContent, 0, len(ids))
	for _, id := range ids {
		item, err := loadEditorialContent(ctx, tx, id, true)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit editorial queue read: %w", err)
	}
	return items, nil
}

func (p *Postgres) SubmitEditorialDraft(ctx context.Context, identity content.EditorialIdentity, id string) (content.EditorialContent, error) {
	if !identity.HasRole(content.RoleWriter) {
		return content.EditorialContent{}, errors.New("writer role required")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin editorial submission: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	var authorID string
	err = tx.QueryRow(ctx, `SELECT created_by_user_id::text
		FROM editorial_content_items WHERE content_id = $1::uuid
		AND workflow_status IN ('draft', 'revision_requested') FOR UPDATE`, id).Scan(&authorID)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load editorial content for submission: %w", err)
	}
	if authorID != identity.ID {
		return content.EditorialContent{}, errors.New("only the draft author may submit content")
	}
	_, err = tx.Exec(ctx, `UPDATE editorial_content_items
		SET workflow_status = 'submitted_for_review', review_round = review_round + 1,
		    submitted_at = now(), updated_by_user_id = $2::uuid
		WHERE content_id = $1::uuid`, id, identity.ID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("submit editorial content: %w", err)
	}
	snapshot, _ := json.Marshal(map[string]any{"workflowStatus": content.EditorialSubmitted})
	if err := appendEditorialRevision(ctx, tx, id, identity.ID, snapshot, "Submitted for independent review."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial submission: %w", err)
	}
	return item, nil
}

func (p *Postgres) ReviewEditorialDraft(ctx context.Context, identity content.EditorialIdentity, id string, review content.EditorialReviewInput) (content.EditorialContent, error) {
	if review.ReviewType != "language" && review.ReviewType != "scriptural" {
		return content.EditorialContent{}, errors.New("review type must be language or scriptural")
	}
	if review.Decision != "approved" && review.Decision != "revision_requested" && review.Decision != "rejected" {
		return content.EditorialContent{}, errors.New("unsupported review decision")
	}
	if strings.TrimSpace(review.Comments) == "" {
		return content.EditorialContent{}, errors.New("review comments are required")
	}
	role := content.RoleLanguageReviewer
	if review.ReviewType == "scriptural" {
		role = content.RoleScripturalReviewer
	}
	if !hasAssignedEditorialRole(identity, role) {
		return content.EditorialContent{}, fmt.Errorf("%s role required", role)
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin editorial review: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	var authorID, status string
	var reviewRound int
	err = tx.QueryRow(ctx, `SELECT created_by_user_id::text, workflow_status::text, review_round
		FROM editorial_content_items WHERE content_id = $1::uuid FOR UPDATE`, id).Scan(&authorID, &status, &reviewRound)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load editorial content for review: %w", err)
	}
	if status != string(content.EditorialSubmitted) && status != string(content.EditorialUnderReview) {
		return content.EditorialContent{}, errors.New("only submitted content can be reviewed")
	}
	if authorID == identity.ID {
		return content.EditorialContent{}, errors.New("authors cannot review their own content")
	}
	if status == string(content.EditorialSubmitted) {
		if _, err := tx.Exec(ctx, `UPDATE editorial_content_items SET workflow_status = 'under_review',
			updated_by_user_id = $2::uuid WHERE content_id = $1::uuid`, id, identity.ID); err != nil {
			return content.EditorialContent{}, fmt.Errorf("start editorial review: %w", err)
		}
	}
	_, err = tx.Exec(ctx, `INSERT INTO translation_reviews
		(content_id, review_round, review_type, reviewer_user_id, decision, comments)
		VALUES ($1::uuid, $2, $3::editorial_review_type, $4::uuid,
		        $5::editorial_review_decision, $6)`,
		id, reviewRound, review.ReviewType, identity.ID, review.Decision, strings.TrimSpace(review.Comments))
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("record editorial review: %w", err)
	}
	newStatus := "under_review"
	switch review.Decision {
	case "revision_requested":
		newStatus = "revision_requested"
	case "rejected":
		newStatus = "rejected"
	case "approved":
		var languageReviewer, scripturalReviewer pgtype.Text
		err = tx.QueryRow(ctx, `SELECT
			max(reviewer_user_id::text) FILTER (WHERE review_type = 'language' AND decision = 'approved' AND reviewer_is_human),
			max(reviewer_user_id::text) FILTER (WHERE review_type = 'scriptural' AND decision = 'approved' AND reviewer_is_human)
			FROM translation_reviews WHERE content_id = $1::uuid AND review_round = $2`, id, reviewRound).Scan(
			&languageReviewer, &scripturalReviewer)
		if err != nil {
			return content.EditorialContent{}, fmt.Errorf("check independent approvals: %w", err)
		}
		if languageReviewer.Valid && scripturalReviewer.Valid && languageReviewer.String != scripturalReviewer.String {
			newStatus = "approved"
		}
	}
	_, err = tx.Exec(ctx, `UPDATE editorial_content_items SET workflow_status = $2::editorial_content_status,
		approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE approved_at END,
		updated_by_user_id = $3::uuid WHERE content_id = $1::uuid`, id, newStatus, identity.ID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("update editorial review state: %w", err)
	}
	snapshot, _ := json.Marshal(map[string]any{
		"reviewType": review.ReviewType, "decision": review.Decision,
		"comments": strings.TrimSpace(review.Comments), "workflowStatus": newStatus,
	})
	if err := appendEditorialRevision(ctx, tx, id, identity.ID, snapshot, "Independent editorial review recorded."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial review: %w", err)
	}
	return item, nil
}

func (p *Postgres) PublishEditorialDraft(ctx context.Context, identity content.EditorialIdentity, id string) (content.EditorialContent, error) {
	if !identity.HasRole(content.RolePublisher) {
		return content.EditorialContent{}, errors.New("publisher role required")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin publication transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	var authorID, translatorID, languageReviewer, scripturalReviewer string
	var contentType, licenseReference string
	var sourceID int64
	var aiAssisted bool
	err = tx.QueryRow(ctx, `
		SELECT item.created_by_user_id::text, COALESCE(item.translator_user_id::text, ''),
		       item.content_type::text, item.source_id, item.license_reference, item.is_ai_assisted,
		       (SELECT review.reviewer_user_id::text FROM translation_reviews AS review
	        WHERE review.content_id = item.content_id AND review.review_round = item.review_round
	          AND review.review_type = 'language' AND review.decision = 'approved' AND review.reviewer_is_human),
	       (SELECT review.reviewer_user_id::text FROM translation_reviews AS review
	        WHERE review.content_id = item.content_id AND review.review_round = item.review_round
	          AND review.review_type = 'scriptural' AND review.decision = 'approved' AND review.reviewer_is_human)
		FROM editorial_content_items AS item
		WHERE item.content_id = $1::uuid AND item.workflow_status = 'approved'
		FOR UPDATE`, id).Scan(&authorID, &translatorID, &contentType, &sourceID,
		&licenseReference, &aiAssisted, &languageReviewer, &scripturalReviewer)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, errors.New("content requires independent language and scriptural approval before publication")
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load publication record: %w", err)
	}
	if authorID == identity.ID || translatorID == identity.ID ||
		languageReviewer == identity.ID || scripturalReviewer == identity.ID {
		return content.EditorialContent{}, errors.New("publisher must be separate from the author, translator, and reviewers")
	}
	if languageReviewer == "" || scripturalReviewer == "" || languageReviewer == scripturalReviewer {
		return content.EditorialContent{}, errors.New("publication requires two distinct qualified reviewers")
	}
	var rightsApproved, licenseMatches bool
	var sourceKind string
	err = tx.QueryRow(ctx, `SELECT rights_status = 'approved',
		($2 = license_name OR COALESCE($2 = license_url, false)), source_kind::text
		FROM scripture_sources WHERE source_id = $1`, sourceID, licenseReference).Scan(&rightsApproved, &licenseMatches, &sourceKind)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("validate publication rights: %w", err)
	}
	if !rightsApproved || !licenseMatches || !validEditorialSourceKind(content.EditorialContentType(contentType), sourceKind) {
		return content.EditorialContent{}, errors.New("publication source rights, kind, or license reference is not approved")
	}
	var languageReviewerName, scripturalReviewerName string
	err = tx.QueryRow(ctx, `
		SELECT language_user.display_name, scriptural_user.display_name
		FROM editorial_users AS language_user
		JOIN editorial_users AS scriptural_user ON scriptural_user.user_id = $2::uuid
		WHERE language_user.user_id = $1::uuid`, languageReviewer, scripturalReviewer).
		Scan(&languageReviewerName, &scripturalReviewerName)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load reviewer attribution: %w", err)
	}
	if aiAssisted {
		var distinctHumanApprovals bool
		err = tx.QueryRow(ctx, `SELECT count(DISTINCT reviewer_user_id) = 2
			FROM translation_reviews WHERE content_id = $1::uuid
			AND review_round = (SELECT review_round FROM editorial_content_items WHERE content_id = $1::uuid)
			AND decision = 'approved' AND reviewer_is_human`, id).Scan(&distinctHumanApprovals)
		if err != nil {
			return content.EditorialContent{}, fmt.Errorf("verify AI-assisted human review: %w", err)
		}
		if !distinctHumanApprovals {
			return content.EditorialContent{}, errors.New("AI-assisted content requires two distinct qualified human approvals")
		}
	}
	_, err = tx.Exec(ctx, `UPDATE editorial_content_items SET workflow_status = 'published',
		published_by_user_id = $2::uuid, published_at = now(), updated_by_user_id = $2::uuid
		WHERE content_id = $1::uuid`, id, identity.ID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("publish editorial content: %w", err)
	}
	verificationEvidence := fmt.Sprintf("Language reviewer %s and scriptural reviewer %s approved this version.", languageReviewerName, scripturalReviewerName)
	reviewerAttribution := fmt.Sprintf("%s / %s", languageReviewerName, scripturalReviewerName)
	publishedTable := map[string]string{
		string(content.ContentTypeVerseTranslation):   "verse_translations",
		string(content.ContentTypeWordMeanings):       "verse_word_meanings",
		string(content.ContentTypeVerseExplanation):   "commentaries",
		string(content.ContentTypeChapterTranslation): "chapter_summaries",
		string(content.ContentTypeWisdomCategory):     "wisdom_category_content",
		string(content.ContentTypeWisdomTopic):        "wisdom_topic_content",
	}[contentType]
	if publishedTable == "" {
		return content.EditorialContent{}, errors.New("unsupported editorial content type")
	}
	query := fmt.Sprintf(`UPDATE %s SET status = 'published', verification_status = 'verified',
		reviewed_at = now(), verified_by = $2, verified_at = now(),
		verification_method = 'independent_language_and_scriptural_review',
		verification_evidence = $3 WHERE content_id = $1::uuid`, publishedTable)
	tag, err := tx.Exec(ctx, query, id, reviewerAttribution, verificationEvidence)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("publish typed %s record: %w", publishedTable, err)
	}
	if tag.RowsAffected() != 1 {
		return content.EditorialContent{}, errors.New("published content has no matching typed record")
	}
	snapshot, _ := json.Marshal(map[string]any{"workflowStatus": content.EditorialPublished, "contentType": contentType, "isAIAssisted": aiAssisted})
	if err := appendEditorialRevision(ctx, tx, id, identity.ID, snapshot, "Approved content published."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit editorial publication: %w", err)
	}
	return item, nil
}

func (p *Postgres) ArchiveEditorialContent(ctx context.Context, identity content.EditorialIdentity, id string, unpublish bool) (content.EditorialContent, error) {
	if !identity.HasRole(content.RolePublisher) {
		return content.EditorialContent{}, errors.New("publisher role required")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("begin archive transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.EditorialContent{}, err
	}
	var status string
	err = tx.QueryRow(ctx, `SELECT workflow_status::text FROM editorial_content_items
		WHERE content_id = $1::uuid FOR UPDATE`, id).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.EditorialContent{}, content.ErrNotFound
	}
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("load editorial record for archive: %w", err)
	}
	if status == "archived" || status == "unpublished" {
		item, err := loadEditorialContent(ctx, tx, id, true)
		if err != nil {
			return content.EditorialContent{}, err
		}
		return item, tx.Commit(ctx)
	}
	if status == "published" && !unpublish {
		return content.EditorialContent{}, errors.New("published content requires an explicit unpublish request")
	}
	newStatus := "archived"
	if status == "published" && unpublish {
		newStatus = "unpublished"
	}
	_, err = tx.Exec(ctx, `UPDATE editorial_content_items SET workflow_status = $2::editorial_content_status,
		updated_by_user_id = $3::uuid WHERE content_id = $1::uuid`, id, newStatus, identity.ID)
	if err != nil {
		return content.EditorialContent{}, fmt.Errorf("change editorial content state: %w", err)
	}
	if status == "published" && unpublish {
		for _, table := range []string{
			"verse_translations", "verse_word_meanings", "commentaries", "chapter_summaries",
			"wisdom_category_content", "wisdom_topic_content",
		} {
			query := fmt.Sprintf("UPDATE %s SET status = 'withdrawn' WHERE content_id = $1::uuid", table)
			if _, err := tx.Exec(ctx, query, id); err != nil {
				return content.EditorialContent{}, fmt.Errorf("withdraw typed %s record: %w", table, err)
			}
		}
	}
	snapshot, _ := json.Marshal(map[string]string{"workflowStatus": newStatus})
	if err := appendEditorialRevision(ctx, tx, id, identity.ID, snapshot, "Content archived or unpublished by publisher."); err != nil {
		return content.EditorialContent{}, err
	}
	item, err := loadEditorialContent(ctx, tx, id, true)
	if err != nil {
		return content.EditorialContent{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return content.EditorialContent{}, fmt.Errorf("commit archive request: %w", err)
	}
	return item, nil
}

func (p *Postgres) GetEditorialHistory(ctx context.Context, identity content.EditorialIdentity, id string) ([]content.EditorialHistoryItem, error) {
	if len(identity.Roles) == 0 {
		return nil, errors.New("authenticated editorial identity is required")
	}
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, fmt.Errorf("begin editorial history read: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return nil, err
	}
	if err := requireEditorialContentAccess(ctx, tx, identity, id); err != nil {
		return nil, err
	}
	rows, err := tx.Query(ctx, `
		SELECT revision_id::text, version, revision_number, snapshot,
		       changed_by_user_id::text, change_reason, created_at
		FROM content_revisions WHERE content_id = $1::uuid ORDER BY revision_number`, id)
	if err != nil {
		return nil, fmt.Errorf("get editorial history: %w", err)
	}
	items := make([]content.EditorialHistoryItem, 0)
	for rows.Next() {
		var item content.EditorialHistoryItem
		var actor pgtype.Text
		if err := rows.Scan(&item.RevisionID, &item.Version, &item.Revision,
			&item.Snapshot, &actor, &item.ChangeReason, &item.CreatedAt); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan editorial history: %w", err)
		}
		if actor.Valid {
			item.Actor = actor.String
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, fmt.Errorf("iterate editorial history: %w", err)
	}
	rows.Close()
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit editorial history read: %w", err)
	}
	return items, nil
}
