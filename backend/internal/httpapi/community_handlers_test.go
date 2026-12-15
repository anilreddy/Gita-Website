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

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func TestCommunityAuthConfigDoesNotAdvertiseDisabledProviders(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(nil, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example",
		AuthSecret:    strings.Repeat("s", 48),
	})

	request := httptest.NewRequest(http.MethodGet, "/api/v1/community/auth/config", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d", http.StatusOK, response.Code)
	}
	if got := response.Body.String(); got != `{"googleEnabled":false,"emailMagicLinkEnabled":false,"submissionsEnabled":false}`+"\n" {
		t.Fatalf("unexpected provider configuration: %s", got)
	}
	if response.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("community auth configuration must not be cached")
	}
}

func TestCommunityMagicLinkRejectsUntrustedOriginBeforeDatabaseAccess(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(nil, logger, []string{"https://gita.example"}, "", CommunityOptions{
		PublicSiteURL: "https://gita.example",
		AuthSecret:    strings.Repeat("s", 48),
	})
	request := httptest.NewRequest(http.MethodPost, "/api/v1/community/auth/email", strings.NewReader(`{"email":"reader@example.org","locale":"en"}`))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Origin", "https://attacker.example")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("expected disallowed origin status %d, got %d", http.StatusForbidden, response.Code)
	}
	if !strings.Contains(response.Body.String(), "origin_check_failed") {
		t.Fatalf("expected origin check error, got %s", response.Body.String())
	}
}

func TestCommunityMagicLinkRequiresOriginHeader(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(nil, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example",
		AuthSecret:    strings.Repeat("s", 48),
	})
	request := httptest.NewRequest(http.MethodPost, "/api/v1/community/auth/email", strings.NewReader(`{"email":"reader@example.org","locale":"en"}`))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusForbidden {
		t.Fatalf("expected missing-origin status %d, got %d", http.StatusForbidden, response.Code)
	}
}

type moderationTestRepository struct {
	content.Repository
	content.CommunityRepository
	content.EditorialRepository
	identity        content.EditorialIdentity
	moderated       content.CommunitySuggestion
	moderationCalls int
}

func (repository *moderationTestRepository) AuthenticateEditorialKey(context.Context, string) (content.EditorialIdentity, error) {
	return repository.identity, nil
}

func (repository *moderationTestRepository) ModerateCommunitySuggestion(
	_ context.Context,
	_ content.EditorialIdentity,
	_ string,
	_ content.CommunitySuggestionModeration,
) (content.CommunitySuggestion, error) {
	repository.moderationCalls++
	return repository.moderated, nil
}

func TestAcceptingCommunitySuggestionDoesNotPublishCanonicalContent(t *testing.T) {
	repository := &moderationTestRepository{
		identity: content.EditorialIdentity{
			ID: "editor-1", Email: "reviewer@example.org", DisplayName: "Reviewer",
			Roles: []content.EditorialRole{content.RoleLanguageReviewer},
		},
		moderated: content.CommunitySuggestion{
			ID:     "123e4567-e89b-12d3-a456-426614174000",
			Status: content.SuggestionAccepted,
		},
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{})
	request := httptest.NewRequest(
		http.MethodPost,
		"/api/v1/editorial/community-suggestions/123e4567-e89b-12d3-a456-426614174000/moderate",
		strings.NewReader(`{"decision":"accepted","note":"Accepted for editorial follow-up."}`),
	)
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer test-editorial-key-with-enough-length-000000")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("moderation status = %d, want %d: %s", response.Code, http.StatusOK, response.Body.String())
	}
	var result struct {
		Suggestion content.CommunitySuggestion `json:"suggestion"`
		Published  bool                        `json:"published"`
		Message    string                      `json:"message"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatalf("decode moderation response: %v", err)
	}
	if repository.moderationCalls != 1 || result.Suggestion.Status != content.SuggestionAccepted || result.Published {
		t.Fatalf("acceptance must remain separate from publication: calls=%d status=%q published=%t",
			repository.moderationCalls, result.Suggestion.Status, result.Published)
	}
	if !strings.Contains(result.Message, "nothing was published") {
		t.Fatalf("acceptance response must explain the publication boundary, got %q", result.Message)
	}
}

func TestCommunitySuggestionTargetValidation(t *testing.T) {
	valid := []content.CommunitySuggestionInput{
		{BaseContentID: "123e4567-e89b-12d3-a456-426614174000"},
		{Chapter: 2, Verse: 47, Language: "en"},
		{Chapter: 2, Verse: 47, Language: "hi"},
		{Chapter: 2, Verse: 47, Language: "te"},
	}
	for _, input := range valid {
		if !validCommunitySuggestionTarget(input) {
			t.Errorf("expected valid suggestion target: %+v", input)
		}
	}
	invalid := []content.CommunitySuggestionInput{
		{},
		{BaseContentID: "not-a-uuid"},
		{BaseContentID: "123e4567-e89b-12d3-a456-426614174000", Chapter: 2, Verse: 47, Language: "en"},
		{Chapter: 0, Verse: 47, Language: "en"},
		{Chapter: 19, Verse: 1, Language: "en"},
		{Chapter: 2, Verse: 0, Language: "en"},
		{Chapter: 2, Verse: 101, Language: "en"},
		{Chapter: 2, Verse: 47, Language: "kn"},
	}
	for _, input := range invalid {
		if validCommunitySuggestionTarget(input) {
			t.Errorf("expected invalid suggestion target: %+v", input)
		}
	}
}
