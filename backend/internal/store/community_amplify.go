package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/jackc/pgx/v5"
)

// ResolveAmplifyCommunityIdentity must only be called after the HTTP layer has
// cryptographically verified an Amplify-authenticated server assertion and its
// email_verified claim. It atomically consumes the assertion ID and resolves a
// stable Community UUID without changing existing suggestion ownership.
func (p *Postgres) ResolveAmplifyCommunityIdentity(
	ctx context.Context, issuer, subject, email, displayName, locale, assertionID string, expiresAt time.Time,
) (content.CommunityUser, error) {
	issuer = strings.TrimSpace(issuer)
	subject = strings.TrimSpace(subject)
	email = strings.ToLower(strings.TrimSpace(email))
	displayName = strings.TrimSpace(displayName)
	if issuer == "" || subject == "" || email == "" || assertionID == "" ||
		len(issuer) > 512 || len(subject) > 512 || len(assertionID) > 128 ||
		len(email) > 254 || len([]rune(displayName)) > 80 ||
		(locale != "en" && locale != "te" && locale != "hi" && locale != "kn" && locale != "ta" && locale != "ml") ||
		!expiresAt.After(time.Now()) || expiresAt.After(time.Now().Add(2*time.Minute)) {
		return content.CommunityUser{}, content.ErrNotFound
	}
	if displayName == "" {
		displayName = strings.SplitN(email, "@", 2)[0]
	}
	if displayName == "" {
		displayName = "Gita reader"
	}

	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("begin Amplify identity resolution: %w", err)
	}
	defer tx.Rollback(ctx)

	_, err = tx.Exec(ctx, `INSERT INTO community_identity_assertion_replays(issuer, assertion_id, expires_at)
		VALUES ($1, $2, $3)`, issuer, assertionID, expiresAt)
	if err != nil {
		return content.CommunityUser{}, content.ErrConflict
	}

	var user content.CommunityUser
	var active bool
	err = tx.QueryRow(ctx, `SELECT u.user_id::text, u.email, u.display_name, u.preferred_locale, u.created_at, u.active
		FROM community_external_identities AS i
		JOIN community_users AS u ON u.user_id = i.user_id
		WHERE i.issuer = $1 AND i.subject = $2
		FOR UPDATE OF u`, issuer, subject).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt, &active,
	)
	if err == nil {
		if !active || user.Email != email {
			return content.CommunityUser{}, content.ErrConflict
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return content.CommunityUser{}, fmt.Errorf("load Amplify identity mapping: %w", err)
	} else {
		// A verified email may link to an existing Community UUID, preserving
		// all prior submissions and moderation history. Unverified accounts
		// can never reach this method.
		err = tx.QueryRow(ctx, `SELECT user_id::text, email, display_name, preferred_locale, created_at, active
			FROM community_users WHERE email = $1 FOR UPDATE`, email).Scan(
			&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt, &active,
		)
		if errors.Is(err, pgx.ErrNoRows) {
			err = tx.QueryRow(ctx, `INSERT INTO community_users(email, display_name, preferred_locale, email_verified_at)
				VALUES ($1, $2, $3, now())
				RETURNING user_id::text, email, display_name, preferred_locale, created_at`,
				email, displayName, locale).Scan(
				&user.ID, &user.Email, &user.DisplayName, &user.PreferredLocale, &user.CreatedAt,
			)
			active = err == nil
		}
		if err != nil {
			return content.CommunityUser{}, fmt.Errorf("resolve verified Amplify email: %w", err)
		}
		if !active {
			return content.CommunityUser{}, content.ErrNotFound
		}
		_, err = tx.Exec(ctx, `INSERT INTO community_external_identities(issuer, subject, user_id, email_at_link)
			VALUES ($1, $2, $3::uuid, $4)`, issuer, subject, user.ID, email)
		if err != nil {
			return content.CommunityUser{}, content.ErrConflict
		}
	}

	_, err = tx.Exec(ctx, `UPDATE community_external_identities
		SET last_authenticated_at = now()
		WHERE issuer = $1 AND subject = $2 AND user_id = $3::uuid`, issuer, subject, user.ID)
	if err != nil {
		return content.CommunityUser{}, fmt.Errorf("update Amplify identity activity: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return content.CommunityUser{}, fmt.Errorf("commit Amplify identity resolution: %w", err)
	}
	return user, nil
}
