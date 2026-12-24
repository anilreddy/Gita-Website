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

func TestPostgresAmplifyIdentityResolutionLinksExistingAccountAndConsumesAssertions(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set; PostgreSQL Amplify identity integration test skipped")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	email := testCommunityEmail(t)
	otherEmail := testCommunityEmail(t)
	issuer := fmt.Sprintf("https://auth-%d.example.test", time.Now().UnixNano())
	subject := fmt.Sprintf("amplify-subject-%d", time.Now().UnixNano())
	otherSubject := fmt.Sprintf("amplify-other-subject-%d", time.Now().UnixNano())
	t.Cleanup(func() {
		defer pool.Close()
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanupCancel()
		if _, err := pool.Exec(cleanupCtx, `DELETE FROM community_identity_assertion_replays WHERE issuer = $1`, issuer); err != nil {
			t.Errorf("delete Amplify assertion replay fixtures: %v", err)
		}
		for _, fixtureEmail := range []string{email, otherEmail} {
			if _, err := pool.Exec(cleanupCtx, `DELETE FROM community_magic_link_tokens WHERE email = $1`, fixtureEmail); err != nil {
				t.Errorf("delete Community magic-link fixture: %v", err)
				return
			}
			var userID string
			err := pool.QueryRow(cleanupCtx, `SELECT user_id::text FROM community_users WHERE email = $1`, fixtureEmail).Scan(&userID)
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			if err != nil {
				t.Errorf("find Community identity fixture: %v", err)
				return
			}
			for _, statement := range []string{
				`DELETE FROM community_sessions WHERE user_id = $1::uuid`,
				`DELETE FROM community_external_identities WHERE user_id = $1::uuid`,
				`DELETE FROM community_identities WHERE user_id = $1::uuid`,
				`DELETE FROM community_users WHERE user_id = $1::uuid`,
			} {
				if _, err := pool.Exec(cleanupCtx, statement, userID); err != nil {
					t.Errorf("delete Community identity fixture: %v", err)
					return
				}
			}
		}
	})

	prepareCommunityAppRole(t, ctx, pool)
	if err := migrate.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repository := NewPostgres(pool)
	seedCommunityUserWithVerifiedEmail(t, ctx, repository, email)
	seedCommunityUserWithVerifiedEmail(t, ctx, repository, otherEmail)

	assertionID := newAmplifyAssertionID(t)
	linked, err := repository.ResolveAmplifyCommunityIdentity(
		ctx, issuer, subject, "  "+upperASCII(email)+"  ", "Amplify Reader", "te", assertionID,
		time.Now().UTC().Add(time.Minute),
	)
	if err != nil {
		t.Fatalf("link verified Amplify identity to existing Community account: %v", err)
	}
	if linked.Email != email {
		t.Fatalf("normalized linked email = %q, want %q", linked.Email, email)
	}

	// A fresh assertion for the same external identity resolves the stable UUID.
	secondAssertionID := newAmplifyAssertionID(t)
	resolved, err := repository.ResolveAmplifyCommunityIdentity(
		ctx, issuer, subject, email, "Changed Provider Name", "en", secondAssertionID,
		time.Now().UTC().Add(time.Minute),
	)
	if err != nil || resolved.ID != linked.ID {
		t.Fatalf("repeat identity resolution = %+v, %v; want stable Community UUID %q", resolved, err, linked.ID)
	}

	if _, err := repository.ResolveAmplifyCommunityIdentity(
		ctx, issuer, subject, email, "Amplify Reader", "en", assertionID,
		time.Now().UTC().Add(time.Minute),
	); !errors.Is(err, content.ErrConflict) {
		t.Fatalf("replayed assertion error = %v, want ErrConflict", err)
	}

	for name, call := range map[string]func(string) error{
		"same external subject changes verified email": func(id string) error {
			_, err := repository.ResolveAmplifyCommunityIdentity(
				ctx, issuer, subject, otherEmail, "Amplify Reader", "en", id,
				time.Now().UTC().Add(time.Minute),
			)
			return err
		},
		"different subject links same Community account and issuer": func(id string) error {
			_, err := repository.ResolveAmplifyCommunityIdentity(
				ctx, issuer, otherSubject, email, "Amplify Reader", "en", id,
				time.Now().UTC().Add(time.Minute),
			)
			return err
		},
		"inactive pre-existing account cannot be linked": func(id string) error {
			if _, err := pool.Exec(ctx, `UPDATE community_users SET active = false, disabled_at = now() WHERE email = $1`, otherEmail); err != nil {
				return err
			}
			newSubject := fmt.Sprintf("amplify-inactive-subject-%d", time.Now().UnixNano())
			_, err := repository.ResolveAmplifyCommunityIdentity(
				ctx, issuer, newSubject, otherEmail, "Amplify Reader", "en", id,
				time.Now().UTC().Add(time.Minute),
			)
			return err
		},
	} {
		t.Run(name, func(t *testing.T) {
			id := newAmplifyAssertionID(t)
			if err := call(id); !errors.Is(err, content.ErrConflict) &&
				!(name == "inactive pre-existing account cannot be linked" && errors.Is(err, content.ErrNotFound)) {
				t.Fatalf("account-link conflict error = %v, want ErrConflict (or ErrNotFound for inactive account)", err)
			}
		})
	}

	invalidExpiryID := newAmplifyAssertionID(t)
	if _, err := repository.ResolveAmplifyCommunityIdentity(
		ctx, issuer, fmt.Sprintf("amplify-expired-%d", time.Now().UnixNano()), email,
		"Amplify Reader", "en", invalidExpiryID, time.Now().UTC().Add(-time.Second),
	); !errors.Is(err, content.ErrNotFound) {
		t.Fatalf("expired assertion error = %v, want ErrNotFound", err)
	}
}

func seedCommunityUserWithVerifiedEmail(t *testing.T, ctx context.Context, repository *Postgres, email string) {
	t.Helper()
	token, err := community.RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	if err := repository.CreateCommunityMagicToken(
		ctx, email, "en", community.HashToken(token), time.Now().UTC().Add(15*time.Minute),
	); err != nil {
		t.Fatalf("create verified email fixture: %v", err)
	}
	if _, err := repository.ConsumeCommunityMagicToken(ctx, community.HashToken(token)); err != nil {
		t.Fatalf("consume verified email fixture: %v", err)
	}
}

func newAmplifyAssertionID(t *testing.T) string {
	t.Helper()
	id, err := community.RandomToken(32)
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func upperASCII(value string) string {
	result := []byte(value)
	for index, char := range result {
		if char >= 'a' && char <= 'z' {
			result[index] = char - ('a' - 'A')
		}
	}
	return string(result)
}
