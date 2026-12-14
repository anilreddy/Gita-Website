package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type stubRepository struct {
	verse    content.Verse
	verseErr error
	chapters []content.Chapter
}

func (s stubRepository) Ready(context.Context) error { return nil }
func (s stubRepository) ListChapters(context.Context, string) ([]content.Chapter, error) {
	return s.chapters, nil
}
func (s stubRepository) GetChapter(_ context.Context, number int, _ string) (content.Chapter, error) {
	for _, chapter := range s.chapters {
		if chapter.Number == number {
			return chapter, nil
		}
	}
	return content.Chapter{}, content.ErrNotFound
}
func (s stubRepository) ListVerses(context.Context, int, string) ([]content.Verse, error) {
	return []content.Verse{}, nil
}
func (s stubRepository) GetVerse(context.Context, int, int, string) (content.Verse, error) {
	if s.verseErr != nil {
		return content.Verse{}, s.verseErr
	}
	return s.verse, nil
}
func (s stubRepository) ListWisdomTopics(context.Context, string) ([]content.WisdomTopic, error) {
	return []content.WisdomTopic{}, nil
}
func (s stubRepository) DailyWisdom(context.Context, string, time.Time) (content.DailyWisdom, error) {
	return content.DailyWisdom{}, content.ErrNotFound
}
func (s stubRepository) Search(context.Context, string, string) ([]content.SearchResult, error) {
	return []content.SearchResult{}, nil
}
func (s stubRepository) ContentManifest(context.Context) (content.Manifest, error) {
	return content.Manifest{SchemaVersion: 1, PublishedTranslations: map[string]int64{}}, nil
}

func testRouter(repo content.Repository) http.Handler {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return NewRouter(repo, logger, nil, "test-admin-token")
}

func TestHealthWorksWithoutDatabase(t *testing.T) {
	recorder := httptest.NewRecorder()
	testRouter(nil).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/health", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("health status = %d, want 200", recorder.Code)
	}
	if !strings.Contains(recorder.Body.String(), `"status":"ok"`) {
		t.Fatalf("unexpected health body: %s", recorder.Body.String())
	}
}

func TestReadyFailsClosedWithoutDatabase(t *testing.T) {
	recorder := httptest.NewRecorder()
	testRouter(nil).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/ready", nil))
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("ready status = %d, want 503", recorder.Code)
	}
}

func TestInvalidLocaleIsRejected(t *testing.T) {
	recorder := httptest.NewRecorder()
	testRouter(stubRepository{}).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/chapters?locale=xx", nil))
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", recorder.Code)
	}
	if !strings.Contains(recorder.Body.String(), "unsupported_language") {
		t.Fatalf("unexpected body: %s", recorder.Body.String())
	}
}

func TestPublishedSanskritMayOmitTranslationWithoutFallback(t *testing.T) {
	translation := (*string)(nil)
	repo := stubRepository{verse: content.Verse{Chapter: 2, Verse: 47, Sanskrit: "संस्कृत पाठ", Language: "te", Translation: translation}}
	recorder := httptest.NewRecorder()
	testRouter(repo).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/verses/2/47?locale=te", nil))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	if strings.Contains(recorder.Body.String(), "English") || strings.Contains(recorder.Body.String(), "translation") {
		t.Fatalf("unexpected fallback or translation property: %s", recorder.Body.String())
	}
	if !strings.Contains(recorder.Body.String(), `"language":"te"`) {
		t.Fatalf("requested locale missing: %s", recorder.Body.String())
	}
}

func TestUnpublishedVerseReturnsNotFound(t *testing.T) {
	repo := stubRepository{verseErr: content.ErrNotFound}
	recorder := httptest.NewRecorder()
	testRouter(repo).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/verses/2/47?locale=en", nil))
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", recorder.Code)
	}
	if !strings.Contains(recorder.Body.String(), "verse_not_found") {
		t.Fatalf("unexpected body: %s", recorder.Body.String())
	}
}

func TestSearchRequiresQueryAndRejectsLongInput(t *testing.T) {
	router := testRouter(stubRepository{})
	for _, tc := range []struct {
		path   string
		status int
	}{
		{path: "/api/v1/search?locale=en", status: http.StatusBadRequest},
		{path: "/api/v1/search?locale=en&q=" + strings.Repeat("a", 121), status: http.StatusBadRequest},
	} {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, tc.path, nil))
		if recorder.Code != tc.status {
			t.Errorf("%s status = %d, want %d", tc.path, recorder.Code, tc.status)
		}
	}
}

func TestInternalErrorsDoNotLeakDetails(t *testing.T) {
	failing := failingRepository{stubRepository: stubRepository{verseErr: errors.New("sensitive database error")}}
	recorder := httptest.NewRecorder()
	testRouter(failing).ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/verses/2/47", nil))
	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500", recorder.Code)
	}
	if strings.Contains(recorder.Body.String(), "sensitive database error") {
		t.Fatal("internal error leaked in response")
	}
}

type failingRepository struct{ stubRepository }

func (f failingRepository) GetVerse(context.Context, int, int, string) (content.Verse, error) {
	return content.Verse{}, errors.New("sensitive database error")
}
