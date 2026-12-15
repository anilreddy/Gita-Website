package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (p *Postgres) CreateCommunityMagicToken(ctx context.Context, email, locale, tokenHash string, expiresAt time.Time) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin community sign-in request: %w", err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `UPDATE community_magic_link_tokens SET consumed_at = now()
		WHERE email = $1 AND consumed_at IS NULL`, email); err != nil {
		return fmt.Errorf("retire previous community sign-in links: %w", err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO community_magic_link_tokens(email, preferred_locale, token_sha256, expires_at)
		VALUES ($1, $2, $3, $4)`, email, locale, tokenHash, expiresAt); err != nil {
		return fmt.Errorf("store community sign-in link: %w", err)
	}
	return tx.Commit(ctx)
}

func (p *Postgres) ConsumeCommunityMagicToken(ctx context.Context, tokenHash string) (content.CommunityUser, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("begin community sign-in: %w", err)
	}
	defer tx.Rollback(ctx)
	var email, locale string
	err = tx.QueryRow(ctx, `UPDATE community_magic_link_tokens
		SET consumed_at = now()
		WHERE token_sha256 = $1 AND consumed_at IS NULL AND expires_at > now()
		RETURNING email, preferred_locale`, tokenHash).Scan(&email, &locale)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunityUser{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("consume community sign-in link: %w", err)
	}
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 917231))`, email); err != nil {
		return content.CommunityUser{}, fmt.Errorf("lock community email account linking: %w", err)
	}
	user, err := findOrCreateEmailCommunityUser(ctx, tx, email, locale)
	if err != nil {
		return content.CommunityUser{}, err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO community_identities(user_id, provider, provider_subject)
		VALUES ($1::uuid, 'email', $2) ON CONFLICT (provider, provider_subject) DO NOTHING`, user.ID, email); err != nil {
		return content.CommunityUser{}, fmt.Errorf("link community email identity: %w", err)
	}
	var linkedUser string
	if err := tx.QueryRow(ctx, `SELECT user_id::text FROM community_identities
		WHERE provider = 'email' AND provider_subject = $1`, email).Scan(&linkedUser); err != nil {
		return content.CommunityUser{}, fmt.Errorf("verify community email identity: %w", err)
	}
	if linkedUser != user.ID {
		return content.CommunityUser{}, content.ErrConflict
	}
	if err := tx.Commit(ctx); err != nil {
		return content.CommunityUser{}, fmt.Errorf("commit community sign-in: %w", err)
	}
	return user, nil
}

func findOrCreateEmailCommunityUser(ctx context.Context, tx pgx.Tx, email, locale string) (content.CommunityUser, error) {
	var user content.CommunityUser
	var active bool
	err := tx.QueryRow(ctx, `SELECT user_id::text, email, display_name, preferred_locale, created_at, active
		FROM community_users WHERE email = $1 FOR UPDATE`, email).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt, &active,
	)
	if err == nil {
		if !active {
			return content.CommunityUser{}, content.ErrNotFound
		}
		if _, err := tx.Exec(ctx, `UPDATE community_users SET preferred_locale = $2, updated_at = now()
			WHERE user_id = $1::uuid AND active`, user.ID, locale); err != nil {
			return content.CommunityUser{}, fmt.Errorf("update community sign-in locale: %w", err)
		}
		user.PreferredLocale = locale
		return user, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return content.CommunityUser{}, fmt.Errorf("find community email account: %w", err)
	}
	displayName := strings.SplitN(email, "@", 2)[0]
	if displayName == "" {
		displayName = "Gita reader"
	}
	if len([]rune(displayName)) > 80 {
		displayName = string([]rune(displayName)[:80])
	}
	err = tx.QueryRow(ctx, `INSERT INTO community_users(email, display_name, preferred_locale, email_verified_at)
		VALUES ($1, $2, $3, now())
		RETURNING user_id::text, email, display_name, preferred_locale, created_at`, email, displayName, locale).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt,
	)
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("create verified community account: %w", err)
	}
	return user, nil
}

func (p *Postgres) CreateCommunityOAuthState(ctx context.Context, stateHash string, verifierCiphertext []byte, locale string, expiresAt time.Time) error {
	_, err := p.pool.Exec(ctx, `INSERT INTO community_oauth_states(state_sha256, code_verifier_ciphertext, preferred_locale, expires_at)
		VALUES ($1, $2, $3, $4)`, stateHash, verifierCiphertext, locale, expiresAt)
	if err != nil {
		return fmt.Errorf("store community OAuth state: %w", err)
	}
	return nil
}

func (p *Postgres) ConsumeCommunityOAuthState(ctx context.Context, stateHash string) ([]byte, string, error) {
	var verifier []byte
	var locale string
	err := p.pool.QueryRow(ctx, `UPDATE community_oauth_states SET consumed_at = now()
		WHERE state_sha256 = $1 AND consumed_at IS NULL AND expires_at > now()
		RETURNING code_verifier_ciphertext, preferred_locale`, stateHash).Scan(&verifier, &locale)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", content.ErrNotFound
	}
	if err != nil {
		return nil, "", fmt.Errorf("consume community OAuth state: %w", err)
	}
	return verifier, locale, nil
}

func (p *Postgres) SignInCommunityGoogle(ctx context.Context, subject, email, displayName, locale string) (content.CommunityUser, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("begin Google community sign-in: %w", err)
	}
	defer tx.Rollback(ctx)
	// Serialize first-time linking by verified email to avoid duplicate accounts.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 917231))`, email); err != nil {
		return content.CommunityUser{}, fmt.Errorf("lock Google account linking: %w", err)
	}
	var user content.CommunityUser
	var active bool
	err = tx.QueryRow(ctx, `SELECT user_record.user_id::text, user_record.email, user_record.display_name,
		user_record.preferred_locale, user_record.created_at, user_record.active
		FROM community_identities AS identity
		JOIN community_users AS user_record ON user_record.user_id = identity.user_id
		WHERE identity.provider = 'google' AND identity.provider_subject = $1
		FOR UPDATE OF user_record`, subject).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt, &active,
	)
	if err == nil && !active {
		return content.CommunityUser{}, content.ErrNotFound
	}
	if errors.Is(err, pgx.ErrNoRows) {
		err = tx.QueryRow(ctx, `SELECT user_id::text, email, display_name, preferred_locale, created_at, active
			FROM community_users WHERE email = $1 FOR UPDATE`, email).Scan(
			&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt, &active,
		)
		if err == nil && !active {
			return content.CommunityUser{}, content.ErrNotFound
		}
		if errors.Is(err, pgx.ErrNoRows) {
			err = tx.QueryRow(ctx, `INSERT INTO community_users(email, display_name, preferred_locale, email_verified_at)
				VALUES ($1, $2, $3, now())
				RETURNING user_id::text, email, display_name, preferred_locale, created_at`,
				email, displayName, locale).Scan(&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt)
		}
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunityUser{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("resolve Google community account: %w", err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO community_identities(user_id, provider, provider_subject)
		VALUES ($1::uuid, 'google', $2) ON CONFLICT (provider, provider_subject) DO NOTHING`, user.ID, subject); err != nil {
		return content.CommunityUser{}, translateCommunityWriteError(err)
	}
	var linkedUser string
	if err := tx.QueryRow(ctx, `SELECT user_id::text FROM community_identities
		WHERE provider = 'google' AND provider_subject = $1`, subject).Scan(&linkedUser); err != nil {
		return content.CommunityUser{}, fmt.Errorf("verify Google community identity: %w", err)
	}
	if linkedUser != user.ID {
		return content.CommunityUser{}, content.ErrConflict
	}
	if _, err := tx.Exec(ctx, `UPDATE community_users SET preferred_locale = $2, updated_at = now()
		WHERE user_id = $1::uuid AND active`, user.ID, locale); err != nil {
		return content.CommunityUser{}, fmt.Errorf("update Google community locale: %w", err)
	}
	user.PreferredLocale = locale
	if err := tx.Commit(ctx); err != nil {
		return content.CommunityUser{}, fmt.Errorf("commit Google community sign-in: %w", err)
	}
	return user, nil
}

func (p *Postgres) CreateCommunitySession(ctx context.Context, userID, tokenHash, csrfHash string, expiresAt time.Time) error {
	tag, err := p.pool.Exec(ctx, `INSERT INTO community_sessions(user_id, token_sha256, csrf_token_sha256, expires_at)
		SELECT user_id, $2, $3, $4 FROM community_users
		WHERE user_id = $1::uuid AND active AND email_verified_at IS NOT NULL`, userID, tokenHash, csrfHash, expiresAt)
	if err != nil {
		return fmt.Errorf("create community session: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return content.ErrNotFound
	}
	return nil
}

func (p *Postgres) GetCommunitySession(ctx context.Context, tokenHash string) (content.CommunitySession, error) {
	var session content.CommunitySession
	err := p.pool.QueryRow(ctx, `SELECT user_record.user_id::text, user_record.email, user_record.display_name,
		user_record.preferred_locale, user_record.created_at, session.csrf_token_sha256
		FROM community_sessions AS session
		JOIN community_users AS user_record ON user_record.user_id = session.user_id
		WHERE session.token_sha256 = $1 AND session.revoked_at IS NULL AND session.expires_at > now()
		AND user_record.active AND user_record.email_verified_at IS NOT NULL`, tokenHash).Scan(
		&session.User.ID, &session.User.Email, &session.User.DisplayName,
		&session.User.PreferredLocale, &session.User.CreatedAt, &session.CSRFTokenHash,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunitySession{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunitySession{}, fmt.Errorf("load community session: %w", err)
	}
	return session, nil
}

func (p *Postgres) RevokeCommunitySession(ctx context.Context, tokenHash string) error {
	if _, err := p.pool.Exec(ctx, `UPDATE community_sessions SET revoked_at = now()
		WHERE token_sha256 = $1 AND revoked_at IS NULL`, tokenHash); err != nil {
		return fmt.Errorf("revoke community session: %w", err)
	}
	return nil
}

func (p *Postgres) AllowCommunityAction(ctx context.Context, scope, identifierHash string, maximum int, window time.Duration) (bool, error) {
	var allowed bool
	err := p.pool.QueryRow(ctx, `INSERT INTO community_rate_limit_buckets(scope, identifier_hmac, window_started_at, request_count)
		VALUES ($1, $2, now(), 1)
		ON CONFLICT (scope, identifier_hmac) DO UPDATE SET
			window_started_at = CASE
				WHEN community_rate_limit_buckets.window_started_at <= now() - make_interval(secs => $4::double precision)
				THEN now() ELSE community_rate_limit_buckets.window_started_at END,
				request_count = CASE
				WHEN community_rate_limit_buckets.window_started_at <= now() - make_interval(secs => $4::double precision)
				THEN 1 ELSE community_rate_limit_buckets.request_count + 1 END,
				updated_at = now()
		RETURNING request_count <= $3`, scope, identifierHash, maximum, window.Seconds()).Scan(&allowed)
	if err != nil {
		return false, fmt.Errorf("apply community rate limit: %w", err)
	}
	return allowed, nil
}

func (p *Postgres) UpdateCommunityProfile(ctx context.Context, userID, displayName, locale string) (content.CommunityUser, error) {
	var user content.CommunityUser
	err := p.pool.QueryRow(ctx, `UPDATE community_users SET display_name = $2, preferred_locale = $3, updated_at = now()
		WHERE user_id = $1::uuid AND active AND email_verified_at IS NOT NULL
		RETURNING user_id::text, email, display_name, preferred_locale, created_at`, userID, displayName, locale).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunityUser{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("update community profile: %w", err)
	}
	return user, nil
}

func (p *Postgres) CreateCommunitySuggestion(ctx context.Context, userID string, input content.CommunitySuggestionInput) (content.CommunitySuggestion, error) {
	var baseID any
	chapter, verse, language := input.Chapter, input.Verse, input.Language
	if input.BaseContentID != "" {
		base, err := scanPublishedTranslation(p.pool.QueryRow(ctx, publishedTranslationSelect+`
			AND item.content_id = $1::uuid`, input.BaseContentID))
		if errors.Is(err, pgx.ErrNoRows) {
			return content.CommunitySuggestion{}, content.ErrNotFound
		}
		if err != nil {
			return content.CommunitySuggestion{}, fmt.Errorf("check public translation suggestion target: %w", err)
		}
		baseID, chapter, verse, language = base.ContentID, base.Chapter, base.Verse, base.Language
	} else {
		if chapter < 1 || chapter > 18 || verse < 1 || verse > 100 ||
			(language != "en" && language != "hi" && language != "te") {
			return content.CommunitySuggestion{}, content.ErrNotFound
		}
		var exists bool
		err := p.pool.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM scripture_verse_revisions
			WHERE chapter_number = $1 AND verse_number = $2
		)`, chapter, verse).Scan(&exists)
		if err != nil {
			return content.CommunitySuggestion{}, fmt.Errorf("validate provisional verse reference: %w", err)
		}
		if !exists {
			return content.CommunitySuggestion{}, content.ErrNotFound
		}
	}
	var suggestion content.CommunitySuggestion
	err := p.pool.QueryRow(ctx, `INSERT INTO community_translation_suggestions(
		user_id, base_content_id, chapter_number, verse_number, language_code, suggested_text, rationale
	) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)
	RETURNING suggestion_id::text, COALESCE(base_content_id::text, ''), chapter_number, verse_number,
		language_code, suggested_text, rationale, status::text, created_at, updated_at`,
		userID, baseID, chapter, verse, language, input.SuggestedText, input.Rationale).Scan(
		&suggestion.ID, &suggestion.BaseContentID, &suggestion.Chapter, &suggestion.Verse,
		&suggestion.Language, &suggestion.SuggestedText, &suggestion.Rationale,
		&suggestion.Status, &suggestion.CreatedAt, &suggestion.UpdatedAt,
	)
	if err != nil {
		return content.CommunitySuggestion{}, translateCommunityWriteError(err)
	}
	return suggestion, nil
}

func (p *Postgres) ListCommunitySuggestions(ctx context.Context, userID string, filter content.CommunitySuggestionFilter) ([]content.CommunitySuggestion, error) {
	if filter.Limit < 1 || filter.Limit > 100 {
		filter.Limit = 50
	}
	query := `SELECT suggestion_id::text, COALESCE(base_content_id::text, ''), chapter_number, verse_number,
		language_code, suggested_text, rationale, status::text, COALESCE(decision_note, ''), created_at, updated_at,
		''::text AS contributor_name
		FROM community_translation_suggestions WHERE user_id = $1::uuid`
	args := []any{userID}
	if filter.Status != "" {
		args = append(args, string(filter.Status))
		query += fmt.Sprintf(" AND status = $%d::translation_suggestion_status", len(args))
	}
	if filter.Language != "" {
		args = append(args, filter.Language)
		query += fmt.Sprintf(" AND language_code = $%d", len(args))
	}
	args = append(args, filter.Limit)
	query += fmt.Sprintf(" ORDER BY created_at DESC LIMIT $%d", len(args))
	return scanCommunitySuggestions(ctx, p.pool, query, args...)
}

func (p *Postgres) WithdrawCommunitySuggestion(ctx context.Context, userID, suggestionID string) (content.CommunitySuggestion, error) {
	var suggestion content.CommunitySuggestion
	err := p.pool.QueryRow(ctx, `UPDATE community_translation_suggestions
		SET status = 'withdrawn', withdrawn_by_community_user_id = $1::uuid
		WHERE suggestion_id = $2::uuid AND user_id = $1::uuid AND status = 'pending'
		RETURNING suggestion_id::text, COALESCE(base_content_id::text, ''), chapter_number, verse_number,
			language_code, suggested_text, rationale, status::text, COALESCE(decision_note, ''), created_at, updated_at`,
		userID, suggestionID).Scan(
		&suggestion.ID, &suggestion.BaseContentID, &suggestion.Chapter, &suggestion.Verse,
		&suggestion.Language, &suggestion.SuggestedText, &suggestion.Rationale,
		&suggestion.Status, &suggestion.DecisionNote, &suggestion.CreatedAt, &suggestion.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunitySuggestion{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunitySuggestion{}, translateCommunityWriteError(err)
	}
	return suggestion, nil
}

func (p *Postgres) ListCommunityModerationQueue(ctx context.Context, identity content.EditorialIdentity, filter content.CommunitySuggestionFilter) ([]content.CommunitySuggestion, error) {
	if filter.Limit < 1 || filter.Limit > 100 {
		filter.Limit = 50
	}
	if !identity.HasRole(content.RoleLanguageReviewer) && !identity.HasRole(content.RoleScripturalReviewer) {
		return nil, errors.New("an editorial reviewer role is required to moderate community suggestions")
	}
	query := `SELECT suggestion.suggestion_id::text, COALESCE(suggestion.base_content_id::text, ''),
		suggestion.chapter_number, suggestion.verse_number, suggestion.language_code,
		suggestion.suggested_text, suggestion.rationale, suggestion.status::text,
		COALESCE(suggestion.decision_note, ''), suggestion.created_at, suggestion.updated_at,
		community_user.display_name
		FROM community_translation_suggestions AS suggestion
		JOIN community_users AS community_user ON community_user.user_id = suggestion.user_id
		WHERE TRUE`
	args := []any{}
	if filter.Status != "" {
		args = append(args, string(filter.Status))
		query += fmt.Sprintf(" AND suggestion.status = $%d::translation_suggestion_status", len(args))
	}
	if filter.Language != "" {
		args = append(args, filter.Language)
		query += fmt.Sprintf(" AND suggestion.language_code = $%d", len(args))
	}
	args = append(args, filter.Limit)
	query += fmt.Sprintf(" ORDER BY suggestion.created_at ASC LIMIT $%d", len(args))
	return scanCommunitySuggestions(ctx, p.pool, query, args...)
}

func (p *Postgres) ModerateCommunitySuggestion(ctx context.Context, identity content.EditorialIdentity, suggestionID string, input content.CommunitySuggestionModeration) (content.CommunitySuggestion, error) {
	if !identity.HasRole(content.RoleLanguageReviewer) && !identity.HasRole(content.RoleScripturalReviewer) {
		return content.CommunitySuggestion{}, errors.New("an editorial reviewer role is required to moderate community suggestions")
	}
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return content.CommunitySuggestion{}, fmt.Errorf("begin community suggestion moderation: %w", err)
	}
	defer tx.Rollback(ctx)
	if err := p.editorialIdentityTx(ctx, tx, identity); err != nil {
		return content.CommunitySuggestion{}, err
	}
	var suggestion content.CommunitySuggestion
	err = tx.QueryRow(ctx, `UPDATE community_translation_suggestions
		SET status = $2::translation_suggestion_status,
			moderated_by_editorial_user_id = $3::uuid, decision_note = $4
		WHERE suggestion_id = $1::uuid AND status IN ('pending', 'in_review')
		RETURNING suggestion_id::text, COALESCE(base_content_id::text, ''), chapter_number, verse_number,
			language_code, suggested_text, rationale, status::text, decision_note, created_at, updated_at`,
		suggestionID, string(input.Decision), identity.ID, input.Note).Scan(
		&suggestion.ID, &suggestion.BaseContentID, &suggestion.Chapter, &suggestion.Verse,
		&suggestion.Language, &suggestion.SuggestedText, &suggestion.Rationale,
		&suggestion.Status, &suggestion.DecisionNote, &suggestion.CreatedAt, &suggestion.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return content.CommunitySuggestion{}, content.ErrNotFound
	}
	if err != nil {
		return content.CommunitySuggestion{}, translateCommunityWriteError(err)
	}
	if err := tx.Commit(ctx); err != nil {
		return content.CommunitySuggestion{}, fmt.Errorf("commit community moderation decision: %w", err)
	}
	return suggestion, nil
}

func scanCommunitySuggestions(ctx context.Context, querier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}, query string, args ...any) ([]content.CommunitySuggestion, error) {
	rows, err := querier.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("query community translation suggestions: %w", err)
	}
	defer rows.Close()
	items := make([]content.CommunitySuggestion, 0)
	for rows.Next() {
		var item content.CommunitySuggestion
		if err := rows.Scan(&item.ID, &item.BaseContentID, &item.Chapter, &item.Verse,
			&item.Language, &item.SuggestedText, &item.Rationale, &item.Status,
			&item.DecisionNote, &item.CreatedAt, &item.UpdatedAt, &item.ContributorName); err != nil {
			return nil, fmt.Errorf("scan community translation suggestion: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate community translation suggestions: %w", err)
	}
	return items, nil
}

func translateCommunityWriteError(err error) error {
	var postgresError *pgconn.PgError
	if errors.As(err, &postgresError) {
		switch postgresError.Code {
		case "23505":
			return content.ErrConflict
		case "P0001":
			if strings.Contains(postgresError.Message, "public, rights-cleared translation") {
				return content.ErrNotFound
			}
			return content.ErrConflict
		}
	}
	return fmt.Errorf("write community translation suggestion: %w", err)
}

func (p *Postgres) ClaimCommunityNotifications(ctx context.Context, limit int) ([]content.CommunityNotification, error) {
	if limit < 1 || limit > 50 {
		limit = 10
	}
	rows, err := p.pool.Query(ctx, `WITH candidates AS (
		SELECT notification.notification_id
		FROM community_notification_outbox AS notification
		WHERE notification.sent_at IS NULL AND notification.attempts < 10
		  AND notification.available_at <= now()
		  AND (notification.claimed_at IS NULL OR notification.claimed_at < now() - interval '5 minutes')
		ORDER BY notification.created_at
		LIMIT $1 FOR UPDATE SKIP LOCKED
	)
	UPDATE community_notification_outbox AS notification
	SET claimed_at = now(), attempts = notification.attempts + 1
	FROM candidates, community_users AS community_user, community_translation_suggestions AS suggestion
	WHERE notification.notification_id = candidates.notification_id
	  AND community_user.user_id = notification.community_user_id AND community_user.active
	  AND suggestion.suggestion_id = notification.suggestion_id
	RETURNING notification.notification_id::text, community_user.email, community_user.display_name,
		community_user.preferred_locale, suggestion.chapter_number, suggestion.verse_number,
		suggestion.language_code, notification.status::text`, limit)
	if err != nil {
		return nil, fmt.Errorf("claim community email notifications: %w", err)
	}
	defer rows.Close()
	items := make([]content.CommunityNotification, 0)
	for rows.Next() {
		var item content.CommunityNotification
		if err := rows.Scan(&item.ID, &item.Email, &item.DisplayName, &item.PreferredLocale,
			&item.Chapter, &item.Verse, &item.Language, &item.Status); err != nil {
			return nil, fmt.Errorf("scan community email notification: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate community email notifications: %w", err)
	}
	return items, nil
}

func (p *Postgres) CompleteCommunityNotification(ctx context.Context, id string) error {
	_, err := p.pool.Exec(ctx, `UPDATE community_notification_outbox
		SET sent_at = now(), claimed_at = NULL
		WHERE notification_id = $1::uuid AND sent_at IS NULL AND claimed_at IS NOT NULL`, id)
	if err != nil {
		return fmt.Errorf("complete community email notification: %w", err)
	}
	return nil
}

func (p *Postgres) RetryCommunityNotification(ctx context.Context, id string) error {
	_, err := p.pool.Exec(ctx, `UPDATE community_notification_outbox
		SET available_at = now() + make_interval(secs => LEAST(30 * power(2, GREATEST(attempts - 1, 0)), 3600)),
			claimed_at = NULL
		WHERE notification_id = $1::uuid AND sent_at IS NULL AND claimed_at IS NOT NULL`, id)
	if err != nil {
		return fmt.Errorf("reschedule community email notification: %w", err)
	}
	return nil
}
