package store

import (
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/migrate"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresCommunityMagicLinkGoogleLinkingAndSessionLifecycle(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set; PostgreSQL community auth integration test skipped")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	email := testCommunityEmail(t)
	t.Cleanup(func() {
		defer pool.Close()
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanupCancel()
		if _, err := pool.Exec(cleanupCtx, `DELETE FROM community_magic_link_tokens WHERE email = $1`, email); err != nil {
			t.Errorf("delete community magic-link test fixture: %v", err)
			return
		}
		var userID string
		err := pool.QueryRow(cleanupCtx, `SELECT user_id::text FROM community_users WHERE email = $1`, email).Scan(&userID)
		if errors.Is(err, pgx.ErrNoRows) {
			return
		}
		if err != nil {
			t.Errorf("find community auth fixture for cleanup: %v", err)
			return
		}
		for _, cleanup := range []struct {
			statement string
			argument  string
		}{
			{`DELETE FROM community_sessions WHERE user_id = $1::uuid`, userID},
			{`DELETE FROM community_identities WHERE user_id = $1::uuid`, userID},
			{`DELETE FROM community_users WHERE user_id = $1::uuid`, userID},
		} {
			if _, err := pool.Exec(cleanupCtx, cleanup.statement, cleanup.argument); err != nil {
				t.Errorf("delete community auth test fixture: %v", err)
				return
			}
		}
	})

	prepareCommunityAppRole(t, ctx, pool)
	if err := migrate.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repository := NewPostgres(pool)
	magicToken, err := community.RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	if err := repository.CreateCommunityMagicToken(ctx, email, "en", community.HashToken(magicToken), time.Now().UTC().Add(15*time.Minute)); err != nil {
		t.Fatalf("create hashed magic-link record: %v", err)
	}
	user, err := repository.ConsumeCommunityMagicToken(ctx, community.HashToken(magicToken))
	if err != nil {
		t.Fatalf("consume magic link and create verified email identity: %v", err)
	}
	if user.Email != email {
		t.Fatalf("verified community email = %q, want %q", user.Email, email)
	}
	if _, err := repository.ConsumeCommunityMagicToken(ctx, community.HashToken(magicToken)); !errors.Is(err, content.ErrNotFound) {
		t.Fatalf("replayed magic link error = %v, want ErrNotFound", err)
	}

	googleSubject := fmt.Sprintf("phase74-google-subject-%d", time.Now().UnixNano())
	linkedUser, err := repository.SignInCommunityGoogle(ctx, googleSubject, email, "Unused Google Name", "te")
	if err != nil {
		t.Fatalf("link Google identity to the verified email account: %v", err)
	}
	if linkedUser.ID != user.ID || linkedUser.Email != email || linkedUser.PreferredLocale != "te" {
		t.Fatalf("Google sign-in returned a different or unexpected account: before=%+v after=%+v", user, linkedUser)
	}
	var userCount, identityCount int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM community_users WHERE email = $1`, email).Scan(&userCount); err != nil {
		t.Fatalf("count linked community users: %v", err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM community_identities WHERE user_id = $1::uuid AND provider IN ('email', 'google')`, user.ID).Scan(&identityCount); err != nil {
		t.Fatalf("count linked community identities: %v", err)
	}
	if userCount != 1 || identityCount != 2 {
		t.Fatalf("email/Google linking produced users=%d identities=%d; want one user and two provider identities", userCount, identityCount)
	}

	sessionToken, err := community.RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	csrfToken, err := community.RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	if err := repository.CreateCommunitySession(ctx, user.ID, community.HashToken(sessionToken), community.HashToken(csrfToken), time.Now().UTC().Add(30*24*time.Hour)); err != nil {
		t.Fatalf("create database-backed community session: %v", err)
	}
	session, err := repository.GetCommunitySession(ctx, community.HashToken(sessionToken))
	if err != nil {
		t.Fatalf("load database-backed community session: %v", err)
	}
	if session.User.ID != user.ID || session.CSRFTokenHash != community.HashToken(csrfToken) {
		t.Fatal("session lookup did not return the linked account and stored CSRF digest")
	}
	if err := repository.RevokeCommunitySession(ctx, community.HashToken(sessionToken)); err != nil {
		t.Fatalf("revoke community session: %v", err)
	}
	if _, err := repository.GetCommunitySession(ctx, community.HashToken(sessionToken)); !errors.Is(err, content.ErrNotFound) {
		t.Fatalf("revoked session lookup error = %v, want ErrNotFound", err)
	}
}

func testCommunityEmail(t *testing.T) string {
	t.Helper()
	return fmt.Sprintf("phase74-community-%d@example.test", time.Now().UnixNano())
}
