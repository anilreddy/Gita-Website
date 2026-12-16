package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	gitaassistant "github.com/anilreddy/Gita-Website/backend/internal/assistant"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type assistantHTTPRepository struct {
	stubRepository
	searchResults []content.SearchResult
	translation   content.PublishedTranslation
	rateAllowed   bool
	rateErr       error
	rateScopes    []string
}

func (repository *assistantHTTPRepository) Search(context.Context, string, string) ([]content.SearchResult, error) {
	return repository.searchResults, nil
}
func (repository *assistantHTTPRepository) GetPublishedTranslation(_ context.Context, chapter, verse int, locale string) (content.PublishedTranslation, error) {
	if repository.translation.Chapter != chapter || repository.translation.Verse != verse || repository.translation.Language != locale {
		return content.PublishedTranslation{}, content.ErrNotFound
	}
	return repository.translation, nil
}
func (*assistantHTTPRepository) ListLanguageCompleteness(context.Context) ([]content.LanguageCompleteness, error) {
	return []content.LanguageCompleteness{}, nil
}
func (*assistantHTTPRepository) GetLanguageCompleteness(context.Context, string) (content.LanguageCompleteness, error) {
	return content.LanguageCompleteness{}, content.ErrNotFound
}
func (*assistantHTTPRepository) ListPublishedTranslations(context.Context, int, int) ([]content.PublishedTranslation, error) {
	return []content.PublishedTranslation{}, nil
}
func (*assistantHTTPRepository) GetPublishedWordMeanings(context.Context, int, int, string) (content.PublishedWordMeaningSet, error) {
	return content.PublishedWordMeaningSet{}, content.ErrNotFound
}
func (*assistantHTTPRepository) GetPublishedExplanation(context.Context, int, int, string) (content.PublishedExplanation, error) {
	return content.PublishedExplanation{}, content.ErrNotFound
}
func (*assistantHTTPRepository) GetPublishedChapterTranslation(context.Context, int, string) (content.PublishedChapterTranslation, error) {
	return content.PublishedChapterTranslation{}, content.ErrNotFound
}
func (*assistantHTTPRepository) ListWisdomCategories(context.Context, string) ([]content.WisdomCategory, error) {
	return []content.WisdomCategory{}, nil
}
func (*assistantHTTPRepository) GetWisdomCategory(context.Context, string, string) (content.WisdomCategory, error) {
	return content.WisdomCategory{}, content.ErrNotFound
}
func (*assistantHTTPRepository) GetWisdomTopic(context.Context, string, string) (content.WisdomTopic, error) {
	return content.WisdomTopic{}, content.ErrNotFound
}
func (repository *assistantHTTPRepository) AllowAssistantAction(_ context.Context, scope, _ string, _ int, _ time.Duration) (bool, error) {
	repository.rateScopes = append(repository.rateScopes, scope)
	return repository.rateAllowed, repository.rateErr
}

type deterministicAssistantProvider struct {
	completion gitaassistant.Completion
	err        error
	calls      int
}

func (provider *deterministicAssistantProvider) Complete(context.Context, gitaassistant.CompletionRequest) (gitaassistant.Completion, error) {
	provider.calls++
	return provider.completion, provider.err
}

func assistantHTTPTestRouter(repository content.Repository, provider gitaassistant.Provider, rateSecret string, logger *slog.Logger) http.Handler {
	return NewRouterWithAssistant(repository, logger, nil, "", CommunityOptions{}, AssistantOptions{
		Provider: provider, RateLimitKey: rateSecret, ProviderName: "mock", Model: "deterministic-test",
	})
}

func assistantHTTPRequest(body string) *http.Request {
	request := httptest.NewRequest(http.MethodPost, "/api/v1/assistant/chat", strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("X-Assistant-Session", "0123456789abcdef0123456789abcdef")
	return request
}

func validAssistantHTTPRepository() *assistantHTTPRepository {
	return &assistantHTTPRepository{
		searchResults: []content.SearchResult{{
			Type: "verse", Reference: "2:47", Href: "/en/gita/chapter-2/verse-47",
		}},
		translation: content.PublishedTranslation{
			ContentID: "approved-translation-2-47", Chapter: 2, Verse: 47, Language: "en",
			Text: "Karma is described in this reviewed passage.",
			Source: content.ContentSource{
				ID: 9, Name: "Reviewed translation edition", Citation: "Approved source citation",
				License: "CC BY 4.0", Attribution: "Source attribution",
			},
		},
		rateAllowed: true,
	}
}

func TestAssistantStatusAndSuggestionsAreNoStoreAndLocalized(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := assistantHTTPTestRouter(&stubRepository{}, nil, "", logger)
	status := httptest.NewRecorder()
	router.ServeHTTP(status, httptest.NewRequest(http.MethodGet, "/api/v1/assistant/status", nil))
	if status.Code != http.StatusOK || status.Header().Get("Cache-Control") != "no-store" || !strings.Contains(status.Body.String(), `"conversationStoredOnServer":false`) {
		t.Fatalf("unexpected status response: %d %s", status.Code, status.Body.String())
	}

	suggestions := httptest.NewRecorder()
	router.ServeHTTP(suggestions, httptest.NewRequest(http.MethodGet, "/api/v1/assistant/suggestions?locale=te", nil))
	if suggestions.Code != http.StatusOK || !strings.Contains(suggestions.Body.String(), `"locale":"te"`) || !strings.Contains(suggestions.Body.String(), "ప్రచురిత మూలాల") {
		t.Fatalf("unexpected Telugu suggestions: %d %s", suggestions.Code, suggestions.Body.String())
	}
}

func TestAssistantChatUsesValidatedSourcesAndLogsNoQuestionOrIP(t *testing.T) {
	var logs bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logs, nil))
	repository := validAssistantHTTPRepository()
	repository.translation.Text = "privateword is described in this reviewed passage."
	provider := &deterministicAssistantProvider{completion: gitaassistant.Completion{
		Text: "The approved translation describes this point [S1].", InputTokens: 42, OutputTokens: 19, TotalTokens: 61,
	}}
	router := assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", logger)
	recorder := httptest.NewRecorder()
	request := assistantHTTPRequest(`{"locale":"en","question":"privateword"}`)
	request.RemoteAddr = "192.0.2.23:4100"
	router.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	var response gitaassistant.ChatResponse
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if !response.AI || response.Locale != "en" || len(response.Citations) != 1 ||
		response.Citations[0].RecordID != "approved-translation-2-47" ||
		response.Citations[0].Href != "/en/gita/chapter-2/verse-47" {
		t.Fatalf("unexpected assistant response: %+v", response)
	}
	if provider.calls != 1 || len(repository.rateScopes) != 2 || repository.rateScopes[0] != "assistant_ip" || repository.rateScopes[1] != "assistant_session" {
		t.Fatalf("provider calls/scopes = %d/%v", provider.calls, repository.rateScopes)
	}
	if strings.Contains(logs.String(), "privateword") || strings.Contains(logs.String(), "192.0.2.23") {
		t.Fatalf("assistant request data or address was logged: %s", logs.String())
	}
}

func TestAssistantChatFailsClosedWithoutEvidenceAndSkipsProvider(t *testing.T) {
	repository := validAssistantHTTPRepository()
	repository.searchResults = nil
	provider := &deterministicAssistantProvider{completion: gitaassistant.Completion{Text: "No answer [S1]."}}
	router := assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewTextHandler(io.Discard, nil)))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"te","question":"question with no matching evidence"}`))
	if recorder.Code != http.StatusUnprocessableEntity || !strings.Contains(recorder.Body.String(), "assistant_evidence_unavailable") {
		t.Fatalf("status/body = %d/%s", recorder.Code, recorder.Body.String())
	}
	if provider.calls != 0 {
		t.Fatalf("provider calls = %d, want 0", provider.calls)
	}
}

func TestAssistantChatRateLimitAndProviderFailuresAreSanitized(t *testing.T) {
	repository := validAssistantHTTPRepository()
	repository.rateAllowed = false
	provider := &deterministicAssistantProvider{completion: gitaassistant.Completion{Text: "Should not run [S1]."}}
	router := assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewTextHandler(io.Discard, nil)))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"en","question":"karma"}`))
	if recorder.Code != http.StatusTooManyRequests || recorder.Header().Get("Retry-After") == "" || provider.calls != 0 {
		t.Fatalf("unexpected rate-limit response: status=%d headers=%v calls=%d", recorder.Code, recorder.Header(), provider.calls)
	}

	repository = validAssistantHTTPRepository()
	provider = &deterministicAssistantProvider{err: &gitaassistant.ProviderError{
		Kind: gitaassistant.ProviderTimedOut, StatusCode: http.StatusGatewayTimeout,
	}}
	router = assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewTextHandler(io.Discard, nil)))
	recorder = httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"en","question":"karma"}`))
	if recorder.Code != http.StatusServiceUnavailable || !strings.Contains(recorder.Body.String(), "assistant_provider_unavailable") ||
		strings.Contains(recorder.Body.String(), "API key") {
		t.Fatalf("provider error leaked or was mapped incorrectly: %d %s", recorder.Code, recorder.Body.String())
	}
}

func TestAssistantChatRejectsUnknownFieldsAndMissingRateLimiter(t *testing.T) {
	provider := &deterministicAssistantProvider{completion: gitaassistant.Completion{Text: "No answer [S1]."}}
	repository := validAssistantHTTPRepository()
	router := assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewTextHandler(io.Discard, nil)))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"en","question":"karma","apiKey":"client-secret"}`))
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("unknown field status = %d, want 400", recorder.Code)
	}

	recorder = httptest.NewRecorder()
	oversized := `{"locale":"en","question":"` + strings.Repeat("a", assistantRequestMaxBytes) + `"}`
	router.ServeHTTP(recorder, assistantHTTPRequest(oversized))
	if recorder.Code != http.StatusRequestEntityTooLarge || provider.calls != 0 {
		t.Fatalf("oversized body status/calls = %d/%d, want 413/0", recorder.Code, provider.calls)
	}

	noRateLimitRepository := &stubRepository{}
	router = assistantHTTPTestRouter(noRateLimitRepository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewTextHandler(io.Discard, nil)))
	recorder = httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"en","question":"karma"}`))
	if recorder.Code != http.StatusServiceUnavailable || !strings.Contains(recorder.Body.String(), "assistant_rate_limit_unavailable") {
		t.Fatalf("missing rate-limit status/body = %d/%s", recorder.Code, recorder.Body.String())
	}
}

func TestAssistantRateLimitRepositoryErrorDoesNotExposeDetails(t *testing.T) {
	repository := validAssistantHTTPRepository()
	repository.rateErr = errors.New("sensitive store detail")
	provider := &deterministicAssistantProvider{}
	var logs bytes.Buffer
	router := assistantHTTPTestRouter(repository, provider, "rate-limit-key-with-at-least-thirty-two-characters", slog.New(slog.NewJSONHandler(&logs, nil)))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, assistantHTTPRequest(`{"locale":"en","question":"karma"}`))
	if recorder.Code != http.StatusServiceUnavailable || strings.Contains(recorder.Body.String(), "sensitive store detail") ||
		strings.Contains(logs.String(), "sensitive store detail") || provider.calls != 0 {
		t.Fatalf("store error was exposed: status=%d body=%s logs=%s", recorder.Code, recorder.Body.String(), logs.String())
	}
}
