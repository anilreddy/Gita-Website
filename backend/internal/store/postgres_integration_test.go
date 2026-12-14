package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/migrate"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresMigrationsExposeMetadataButNoUnapprovedVerses(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL is not set; PostgreSQL integration test skipped")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := migrate.Apply(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := NewPostgres(pool)
	chapters, err := repo.ListChapters(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(chapters) != 18 {
		t.Fatalf("chapter count = %d, want 18", len(chapters))
	}
	verses, err := repo.ListVerses(ctx, 2, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(verses) != 0 {
		t.Fatalf("seeded %d verse rows; no verse text is approved in Phase 1", len(verses))
	}
	if _, err := repo.GetVerse(ctx, 2, 47, "en"); err != content.ErrNotFound {
		t.Fatalf("GetVerse error = %v, want ErrNotFound", err)
	}
	manifest, err := repo.ContentManifest(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if manifest.PublishedVerses != 0 {
		t.Fatalf("published verse count = %d, want 0", manifest.PublishedVerses)
	}
	categories, err := repo.ListWisdomCategories(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(categories) != 8 {
		t.Fatalf("wisdom category count = %d, want 8", len(categories))
	}
	topicCount := 0
	for _, category := range categories {
		if category.ContentPublished {
			t.Errorf("category %q is marked published before editorial review", category.Slug)
		}
		topicCount += len(category.Topics)
	}
	if topicCount != 24 {
		t.Fatalf("wisdom topic count = %d, want 24", topicCount)
	}
	topics, err := repo.ListWisdomTopics(ctx, "en")
	if err != nil {
		t.Fatal(err)
	}
	if len(topics) != 24 {
		t.Fatalf("wisdom topic list count = %d, want 24", len(topics))
	}
	for _, topic := range topics {
		if topic.ContentPublished || len(topic.References) != 0 {
			t.Errorf("topic %q exposed unreviewed copy or inferred references", topic.Slug)
		}
	}
	localized, err := repo.ListWisdomTopics(ctx, "te")
	if err != nil {
		t.Fatal(err)
	}
	for _, topic := range localized {
		if topic.Title != "" || topic.ContentPublished {
			t.Errorf("topic %q silently substituted a non-Telugu title or content", topic.Slug)
		}
	}
	if _, err := repo.GetWisdomCategory(ctx, "not-a-category", "en"); err != content.ErrNotFound {
		t.Fatalf("unknown wisdom category error = %v, want ErrNotFound", err)
	}
	if daily, err := repo.DailyWisdom(ctx, "en", time.Now().UTC()); err != content.ErrNotFound {
		t.Fatalf("DailyWisdom = %v, %v; want no published daily entry", daily, err)
	}
}
