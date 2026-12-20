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

func TestEditorialModerationQueueRejectsNonReviewerRoles(t *testing.T) {
	// Negative RBAC matrix for the reviewer desk: writers and publishers
	// must not list the moderation queue or moderate suggestions, even with
	// a valid editorial bearer token. Only language_reviewer and
	// scriptural_reviewer (plus administrator, via HasRole) may. The
	// publish step itself is a separate, database-enforced workflow rule
	// and is not exercised here; this test proves the HTTP gate in front
	// of it. Runs against the fake repository, no database or OAuth needed.
	for _, role := range []content.EditorialRole{content.RoleWriter, content.RolePublisher} {
		t.Run(string(role), func(t *testing.T) {
			repository := &moderationTestRepository{
				identity: content.EditorialIdentity{
					ID: "editor-1", Email: "editor@example.org", DisplayName: "Editor",
					Roles: []content.EditorialRole{role},
				},
			}
			logger := slog.New(slog.NewTextHandler(io.Discard, nil))
			router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{})
			authorization := "Bearer " + strings.Repeat("k", 40)

			queueRequest := httptest.NewRequest(http.MethodGet, "/api/v1/editorial/community-suggestions", nil)
			queueRequest.Header.Set("Authorization", authorization)
			queueResponse := httptest.NewRecorder()
			router.ServeHTTP(queueResponse, queueRequest)
			if queueResponse.Code != http.StatusForbidden {
				t.Fatalf("queue status = %d, want %d: %s", queueResponse.Code, http.StatusForbidden, queueResponse.Body.String())
			}
			if !strings.Contains(queueResponse.Body.String(), "editorial_permission_required") {
				t.Fatalf("queue must report the permission error, got %s", queueResponse.Body.String())
			}

			moderateRequest := httptest.NewRequest(
				http.MethodPost,
				"/api/v1/editorial/community-suggestions/123e4567-e89b-12d3-a456-426614174000/moderate",
				strings.NewReader(`{"decision":"accepted","note":"Accepted for editorial follow-up."}`),
			)
			moderateRequest.Header.Set("Content-Type", "application/json")
			moderateRequest.Header.Set("Authorization", authorization)
			moderateResponse := httptest.NewRecorder()
			router.ServeHTTP(moderateResponse, moderateRequest)
			if moderateResponse.Code != http.StatusForbidden {
				t.Fatalf("moderate status = %d, want %d: %s", moderateResponse.Code, http.StatusForbidden, moderateResponse.Body.String())
			}
			if !strings.Contains(moderateResponse.Body.String(), "editorial_permission_required") {
				t.Fatalf("moderation must report the permission error, got %s", moderateResponse.Body.String())
			}
			if repository.moderationCalls != 0 {
				t.Fatalf("forbidden moderation must not reach the repository: calls=%d", repository.moderationCalls)
			}
		})
	}
}

func TestEditorialModerationQueueRequiresAuthentication(t *testing.T) {
	repository := &moderationTestRepository{
		identity: content.EditorialIdentity{
			ID: "editor-1", Email: "reviewer@example.org", DisplayName: "Reviewer",
			Roles: []content.EditorialRole{content.RoleLanguageReviewer},
		},
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{})

	request := httptest.NewRequest(http.MethodGet, "/api/v1/editorial/community-suggestions", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated queue status = %d, want %d: %s", response.Code, http.StatusUnauthorized, response.Body.String())
	}
	if !strings.Contains(response.Body.String(), "editorial_authentication_required") {
		t.Fatalf("unauthenticated queue must report the authentication error, got %s", response.Body.String())
	}
	if repository.moderationCalls != 0 {
		t.Fatalf("unauthenticated moderation must not reach the repository: calls=%d", repository.moderationCalls)
	}
}
