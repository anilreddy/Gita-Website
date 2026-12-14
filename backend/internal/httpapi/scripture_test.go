package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
	"github.com/anilreddy/Gita-Website/backend/internal/scripture"
)

type adminStubRepository struct {
	stubRepository
	stageCalls int
	actor      string
}

func (s *adminStubRepository) StageScriptureImport(_ context.Context, _ scripture.Bundle, actor string) (scripture.StageResult, error) {
	s.stageCalls++
	s.actor = actor
	return scripture.StageResult{
		ImportID: 7, BundleSHA256: strings.Repeat("a", 64), RecordCount: 700,
		Status: "validated", Published: false,
	}, nil
}

func (s *adminStubRepository) ScriptureDatabaseIntegrity(context.Context, int64) (scripture.DatabaseReport, error) {
	return scripture.DatabaseReport{Status: "no_import", ExpectedReferences: 700}, nil
}

func scriptureTestLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func validTestScriptureBundle() scripture.Bundle {
	bundle := scripture.Bundle{
		SchemaVersion: scripture.BundleSchemaVersion,
		Source: scripture.SourceMetadata{
			Slug: "fixture-source", Title: "Structural test fixture", URL: "https://example.org/source",
			Publisher: "Test publisher", Authors: []string{"Test author"}, Citation: "Test citation",
			License: "Test-only license", LicenseURL: "https://example.org/license",
			Attribution: "Test attribution", RightsEvidence: "Test evidence; not a rights decision",
		},
		Edition: scripture.EditionMetadata{
			Slug: "fixture-edition", Title: "Structural test fixture", EditionStatement: "Test edition",
			Publisher: "Test publisher", PublicationYear: 2020, Reference: "Fixture reference",
			ReferenceURL: "https://example.org/edition", SourceRevision: "fixture-revision",
			TextualBasis: "Synthetic test fixture", NumberingConvention: "Phase 1 canonical reference map",
			TransliterationScheme: "IAST",
		},
		Verification: scripture.Verification{
			Method: "Structural test only", ClaimedVerifier: "Test fixture", ClaimedVerifiedAt: "2026-01-01T00:00:00Z",
			EvidenceReference: "synthetic fixture; no textual verification claim",
		},
		Verses: make([]scripture.VerseRecord, 0, 700),
	}
	for chapter := 1; chapter <= 18; chapter++ {
		for verse := 1; verse <= scripture.CanonicalVerseCounts[chapter]; verse++ {
			bundle.Verses = append(bundle.Verses, scripture.VerseRecord{
				Chapter: chapter, Verse: verse, Devanagari: "अ", Roman: "a",
			})
		}
	}
	return bundle
}

func TestAdminScriptureValidationRequiresBearerToken(t *testing.T) {
	request := httptest.NewRequest(http.MethodPost, "/api/v1/admin/scripture/validate", strings.NewReader(`{}`))
	recorder := httptest.NewRecorder()
	NewRouter(nil, scriptureTestLogger(), nil, "admin-secret").ServeHTTP(recorder, request)
	if recorder.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401: %s", recorder.Code, recorder.Body.String())
	}
	if recorder.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("cache-control = %q, want no-store", recorder.Header().Get("Cache-Control"))
	}

	request = httptest.NewRequest(http.MethodPost, "/api/v1/admin/scripture/validate", strings.NewReader(`{}`))
	request.Header.Set("Authorization", "Bearer admin-secret")
	recorder = httptest.NewRecorder()
	NewRouter(nil, scriptureTestLogger(), nil, "admin-secret").ServeHTTP(recorder, request)
	if recorder.Code != http.StatusUnprocessableEntity {
		t.Fatalf("authenticated validation status = %d, want 422: %s", recorder.Code, recorder.Body.String())
	}

	request = httptest.NewRequest(http.MethodPost, "/api/v1/admin/scripture/validate", strings.NewReader(`{}`))
	recorder = httptest.NewRecorder()
	NewRouter(nil, scriptureTestLogger(), nil, "").ServeHTTP(recorder, request)
	if recorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("disabled admin status = %d, want 503", recorder.Code)
	}
}

func TestAdminScriptureImportOnlyStagesValidatedBundle(t *testing.T) {
	repository := &adminStubRepository{}
	router := NewRouter(repository, scriptureTestLogger(), nil, "admin-secret")

	invalidRequest := httptest.NewRequest(http.MethodPost, "/api/v1/admin/scripture/imports", strings.NewReader(`{"schemaVersion":1}`))
	invalidRequest.Header.Set("Authorization", "Bearer admin-secret")
	invalidRequest.Header.Set("X-Admin-Actor", "reviewer-label")
	invalidRecorder := httptest.NewRecorder()
	router.ServeHTTP(invalidRecorder, invalidRequest)
	if invalidRecorder.Code != http.StatusUnprocessableEntity {
		t.Fatalf("invalid import status = %d, want 422: %s", invalidRecorder.Code, invalidRecorder.Body.String())
	}
	if repository.stageCalls != 0 {
		t.Fatal("invalid bundle reached the staging repository")
	}

	body, err := json.Marshal(validTestScriptureBundle())
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/v1/admin/scripture/imports", strings.NewReader(string(body)))
	request.Header.Set("Authorization", "Bearer admin-secret")
	request.Header.Set("X-Admin-Actor", "operator-label")
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusCreated {
		t.Fatalf("valid import status = %d, want 201: %s", recorder.Code, recorder.Body.String())
	}
	if repository.stageCalls != 1 || repository.actor != "operator-label" {
		t.Fatalf("staging calls = %d, actor = %q", repository.stageCalls, repository.actor)
	}
	if !strings.Contains(recorder.Body.String(), `"published":false`) {
		t.Fatalf("staging response did not clearly remain unpublished: %s", recorder.Body.String())
	}
}

type offlineScriptureStub struct {
	stubRepository
	verses  []content.Verse
	edition content.ScriptureEdition
}

func (s offlineScriptureStub) ContentManifest(context.Context) (content.Manifest, error) {
	return content.Manifest{
		SchemaVersion: 2, PublishedVerses: 700, Downloadable: true, ScriptureEdition: &s.edition,
	}, nil
}

func (s offlineScriptureStub) GetPublishedScriptureEdition(context.Context) (content.ScriptureEdition, error) {
	return s.edition, nil
}

func (s offlineScriptureStub) ListPublishedScripture(context.Context) ([]content.Verse, error) {
	return s.verses, nil
}

func TestOfflineBundleRequiresCompleteVerifiedReferenceSet(t *testing.T) {
	verses := make([]content.Verse, 0, 700)
	verifiedAt := time.Date(2026, time.January, 1, 0, 0, 0, 0, time.UTC)
	transliteration := "a"
	translation := "This translation must not appear in the Sanskrit-only bundle."
	provenance := &content.VerseProvenance{
		Edition: content.ScriptureEdition{
			Slug: "test-edition", Source: content.ScriptureSource{Title: "Test source", License: "Test license"},
		},
		VerificationMethod: "Independent review", VerifiedBy: "reviewer label", VerifiedAt: verifiedAt,
	}
	for chapter := 1; chapter <= 18; chapter++ {
		for verse := 1; verse <= scripture.CanonicalVerseCounts[chapter]; verse++ {
			verses = append(verses, content.Verse{
				Chapter: chapter, Verse: verse, Sanskrit: "अ", Transliteration: &transliteration,
				Translation: &translation, Language: "en", Provenance: provenance,
			})
		}
	}
	if !hasCompleteVerifiedReferenceSet(verses) {
		t.Fatal("complete verified 700-reference fixture was rejected")
	}

	edition := content.ScriptureEdition{
		Slug: "test-edition", Title: "Synthetic test fixture",
		Source: content.ScriptureSource{Title: "Test source", License: "Test license"},
	}
	repository := offlineScriptureStub{verses: verses, edition: edition}
	recorder := httptest.NewRecorder()
	NewRouter(repository, scriptureTestLogger(), nil, "admin-secret").ServeHTTP(
		recorder, httptest.NewRequest(http.MethodGet, "/api/v1/scripture/offline-bundle", nil),
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("offline bundle status = %d, want 200: %s", recorder.Code, recorder.Body.String())
	}
	if recorder.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("offline bundle cache-control = %q, want no-store", recorder.Header().Get("Cache-Control"))
	}
	if strings.Contains(recorder.Body.String(), "translation") || strings.Contains(recorder.Body.String(), translation) {
		t.Fatalf("Sanskrit-only offline bundle leaked translation content: %s", recorder.Body.String()[:min(len(recorder.Body.String()), 300)])
	}
	var payload struct {
		Items []json.RawMessage `json:"items"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if len(payload.Items) != 700 {
		t.Fatalf("offline item count = %d, want 700", len(payload.Items))
	}

	verses[1].Verse = 3
	if hasCompleteVerifiedReferenceSet(verses) {
		t.Fatal("duplicate and missing references were accepted for offline export")
	}
	if hasCompleteVerifiedReferenceSet(verses[:699]) {
		t.Fatal("incomplete offline reference set was accepted")
	}
}

func TestPublicOfflineBundleIsUnavailableWithoutPublishedEdition(t *testing.T) {
	repository := stubRepository{}
	recorder := httptest.NewRecorder()
	router := NewRouter(repository, scriptureTestLogger(), nil, "admin-secret")
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/scripture/offline-bundle", nil))
	if recorder.Code != http.StatusNotFound {
		t.Fatalf("offline bundle status = %d, want 404: %s", recorder.Code, recorder.Body.String())
	}
}
