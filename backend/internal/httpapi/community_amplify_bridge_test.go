package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

const (
	amplifyBridgeTestSecret = "0123456789abcdef0123456789abcdef"
	amplifyBridgeTestIssuer = "https://auth.example.test"
)

type amplifyBridgeTestRepository struct {
	content.Repository
	content.CommunityRepository

	user          content.CommunityUser
	resolveErr    error
	resolveCalls  int
	resolvedIDs   map[string]bool
	sessions      map[string]content.CommunitySession
	suggestions   []content.CommunitySuggestion
	created       int
	allowedScopes []string
}

func newAmplifyBridgeTestRepository() *amplifyBridgeTestRepository {
	return &amplifyBridgeTestRepository{
		user: content.CommunityUser{
			ID: "123e4567-e89b-12d3-a456-426614174000", Email: "reader@example.test",
			DisplayName: "Community Reader", PreferredLocale: "en",
			CreatedAt: time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC),
		},
		resolvedIDs: make(map[string]bool),
		sessions:    make(map[string]content.CommunitySession),
	}
}

func (repository *amplifyBridgeTestRepository) AllowCommunityAction(_ context.Context, scope, _ string, _ int, _ time.Duration) (bool, error) {
	repository.allowedScopes = append(repository.allowedScopes, scope)
	return true, nil
}

func (repository *amplifyBridgeTestRepository) ResolveAmplifyCommunityIdentity(
	_ context.Context, issuer, subject, email, _ string, _ string, assertionID string, expiresAt time.Time,
) (content.CommunityUser, error) {
	repository.resolveCalls++
	if repository.resolveErr != nil {
		return content.CommunityUser{}, repository.resolveErr
	}
	if repository.resolvedIDs[issuer+"/"+assertionID] {
		return content.CommunityUser{}, content.ErrConflict
	}
	if subject != "amplify-user-123" || email != repository.user.Email || !expiresAt.After(time.Now()) {
		return content.CommunityUser{}, content.ErrConflict
	}
	repository.resolvedIDs[issuer+"/"+assertionID] = true
	return repository.user, nil
}

func (repository *amplifyBridgeTestRepository) CreateCommunitySession(_ context.Context, userID, tokenHash, csrfHash string, _ time.Time) error {
	repository.created++
	sessionUser := repository.user
	sessionUser.ID = userID
	repository.sessions[tokenHash] = content.CommunitySession{User: sessionUser, CSRFTokenHash: csrfHash}
	return nil
}

func (repository *amplifyBridgeTestRepository) GetCommunitySession(_ context.Context, tokenHash string) (content.CommunitySession, error) {
	session, ok := repository.sessions[tokenHash]
	if !ok {
		return content.CommunitySession{}, content.ErrNotFound
	}
	return session, nil
}

func (repository *amplifyBridgeTestRepository) CreateCommunitySuggestion(
	_ context.Context, userID string, input content.CommunitySuggestionInput,
) (content.CommunitySuggestion, error) {
	if userID != repository.user.ID {
		return content.CommunitySuggestion{}, content.ErrNotFound
	}
	item := content.CommunitySuggestion{
		ID: "323e4567-e89b-12d3-a456-426614174000", Chapter: input.Chapter,
		Verse: input.Verse, Language: input.Language,
		SuggestedText: input.SuggestedText, Rationale: input.Rationale,
		Status: content.SuggestionPending,
	}
	repository.suggestions = append(repository.suggestions, item)
	return item, nil
}

func (repository *amplifyBridgeTestRepository) ListCommunitySuggestions(
	_ context.Context, userID string, _ content.CommunitySuggestionFilter,
) ([]content.CommunitySuggestion, error) {
	if userID != repository.user.ID {
		return nil, content.ErrNotFound
	}
	return append([]content.CommunitySuggestion(nil), repository.suggestions...), nil
}

func (repository *amplifyBridgeTestRepository) WithdrawCommunitySuggestion(
	_ context.Context, userID, suggestionID string,
) (content.CommunitySuggestion, error) {
	if userID != repository.user.ID {
		return content.CommunitySuggestion{}, content.ErrNotFound
	}
	for index := range repository.suggestions {
		if repository.suggestions[index].ID != suggestionID {
			continue
		}
		if repository.suggestions[index].Status != content.SuggestionPending {
			return content.CommunitySuggestion{}, content.ErrConflict
		}
		repository.suggestions[index].Status = content.SuggestionWithdrawn
		return repository.suggestions[index], nil
	}
	return content.CommunitySuggestion{}, content.ErrNotFound
}

func TestAmplifyBridgeRejectsForgedAndExpiredAssertionsBeforeIdentityResolution(t *testing.T) {
	for _, test := range []struct {
		name  string
		token func(*testing.T) string
	}{
		{
			name: "forged identity",
			token: func(t *testing.T) string {
				return signAmplifyBridgeAssertion(t, "attacker-controlled-key-that-is-long-enough", time.Now().UTC(), true, "jti-forged-assertion-00000001", nil)
			},
		},
		{
			name: "expired assertion",
			token: func(t *testing.T) string {
				return signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC().Add(-3*time.Minute), true, "jti-expired-assertion-00000001", nil)
			},
		},
		{
			name: "unverified email",
			token: func(t *testing.T) string {
				return signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), false, "jti-unverified-email-00000001", nil)
			},
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			repository := newAmplifyBridgeTestRepository()
			response := sendAmplifyBridgeRequest(t, repository, test.token(t), nil)
			if response.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want %d: %s", response.Code, http.StatusUnauthorized, response.Body.String())
			}
			if repository.resolveCalls != 0 || repository.created != 0 {
				t.Fatalf("invalid assertion reached identity/session persistence: resolve=%d create=%d", repository.resolveCalls, repository.created)
			}
		})
	}
}

func TestAmplifyBridgeEstablishesExistingCommunitySessionAndRejectsReplay(t *testing.T) {
	repository := newAmplifyBridgeTestRepository()
	token := signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), true, "jti-first-assertion-00000000001", nil)

	first := sendAmplifyBridgeRequest(t, repository, token, nil)
	if first.Code != http.StatusOK {
		t.Fatalf("first bridge status = %d, want %d: %s", first.Code, http.StatusOK, first.Body.String())
	}
	if repository.resolveCalls != 1 || repository.created != 1 {
		t.Fatalf("first bridge calls = resolve %d / create %d, want 1 / 1", repository.resolveCalls, repository.created)
	}
	sessionCookie := responseCookie(t, first, communitySessionCookie)
	csrfCookie := responseCookie(t, first, communityCSRFCookie)
	if sessionCookie.Value == "" || !sessionCookie.HttpOnly || !sessionCookie.Secure ||
		sessionCookie.SameSite != http.SameSiteLaxMode || sessionCookie.Path != "/" ||
		csrfCookie.Value == "" || csrfCookie.HttpOnly || !csrfCookie.Secure || csrfCookie.SameSite != http.SameSiteStrictMode {
		t.Fatal("bridge did not establish the existing protected Community session and CSRF cookie")
	}
	if repository.sessions[community.HashToken(sessionCookie.Value)].User.ID != repository.user.ID {
		t.Fatal("bridge session was not created for the existing Community UUID")
	}
	if first.Header().Get("Cache-Control") != "no-store" || first.Header().Get("Referrer-Policy") != "no-referrer" {
		t.Fatal("bridge response must be private and suppress referrers")
	}
	if strings.Contains(first.Body.String(), "jti-first") || strings.Contains(first.Body.String(), "assertion") {
		t.Fatal("bridge response exposed the signed assertion")
	}

	// The bridged cookie uses the existing Go contributor API for suggestion
	// writes, history, and withdrawal; it grants no editorial authority.
	communityRouter := newAmplifyBridgeRouter(repository)
	createRequest := httptest.NewRequest(
		http.MethodPost,
		"https://gita.example/api/v1/community/suggestions",
		strings.NewReader(`{"chapter":2,"verse":47,"language":"en","suggestedText":"A community suggestion","rationale":"A short review reason."}`),
	)
	createRequest.Header.Set("Content-Type", "application/json")
	createRequest.Header.Set("Origin", "https://gita.example")
	createRequest.Header.Set("X-CSRF-Token", csrfCookie.Value)
	createRequest.AddCookie(sessionCookie)
	createRequest.AddCookie(csrfCookie)
	createResponse := httptest.NewRecorder()
	communityRouter.ServeHTTP(createResponse, createRequest)
	if createResponse.Code != http.StatusCreated {
		t.Fatalf("bridged suggestion create status = %d, want %d: %s", createResponse.Code, http.StatusCreated, createResponse.Body.String())
	}

	historyRequest := httptest.NewRequest(http.MethodGet, "https://gita.example/api/v1/community/suggestions", nil)
	historyRequest.AddCookie(sessionCookie)
	historyResponse := httptest.NewRecorder()
	communityRouter.ServeHTTP(historyResponse, historyRequest)
	if historyResponse.Code != http.StatusOK || !strings.Contains(historyResponse.Body.String(), "A community suggestion") {
		t.Fatalf("bridged suggestion history status/body = %d / %s", historyResponse.Code, historyResponse.Body.String())
	}

	suggestionID := repository.suggestions[0].ID
	withdrawRequest := httptest.NewRequest(
		http.MethodPost,
		"https://gita.example/api/v1/community/suggestions/"+suggestionID+"/withdraw",
		strings.NewReader(`{}`),
	)
	withdrawRequest.Header.Set("Content-Type", "application/json")
	withdrawRequest.Header.Set("Origin", "https://gita.example")
	withdrawRequest.Header.Set("X-CSRF-Token", csrfCookie.Value)
	withdrawRequest.AddCookie(sessionCookie)
	withdrawRequest.AddCookie(csrfCookie)
	withdrawResponse := httptest.NewRecorder()
	communityRouter.ServeHTTP(withdrawResponse, withdrawRequest)
	if withdrawResponse.Code != http.StatusOK || repository.suggestions[0].Status != content.SuggestionWithdrawn {
		t.Fatalf("bridged suggestion withdrawal status/state = %d / %q: %s", withdrawResponse.Code, repository.suggestions[0].Status, withdrawResponse.Body.String())
	}

	moderationRequest := httptest.NewRequest(
		http.MethodPost,
		"https://gita.example/api/v1/editorial/community-suggestions/"+suggestionID+"/moderate",
		strings.NewReader(`{"decision":"accepted","note":"Editorial review"}`),
	)
	moderationRequest.Header.Set("Content-Type", "application/json")
	moderationRequest.AddCookie(sessionCookie)
	moderationResponse := httptest.NewRecorder()
	communityRouter.ServeHTTP(moderationResponse, moderationRequest)
	if moderationResponse.Code != http.StatusUnauthorized {
		t.Fatalf("Community session must not grant editorial moderation: status = %d, want %d", moderationResponse.Code, http.StatusUnauthorized)
	}

	replay := sendAmplifyBridgeRequest(t, repository, token, sessionCookie)
	if replay.Code != http.StatusConflict {
		t.Fatalf("replayed assertion status = %d, want %d: %s", replay.Code, http.StatusConflict, replay.Body.String())
	}
	if repository.resolveCalls != 2 || repository.created != 1 {
		t.Fatalf("replay changed sessions unexpectedly: resolve=%d create=%d", repository.resolveCalls, repository.created)
	}
}

func TestAmplifyBridgePreservesMatchingCommunitySessionAndRejectsAccountLinkConflict(t *testing.T) {
	t.Run("matching session is preserved", func(t *testing.T) {
		repository := newAmplifyBridgeTestRepository()
		sessionToken := "existing-community-session-token"
		sessionHash := community.HashToken(sessionToken)
		repository.sessions[sessionHash] = content.CommunitySession{User: repository.user, CSRFTokenHash: community.HashToken("existing-csrf-token")}
		token := signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), true, "jti-matching-account-0000000001", nil)

		response := sendAmplifyBridgeRequest(t, repository, token, &http.Cookie{Name: communitySessionCookie, Value: sessionToken})
		if response.Code != http.StatusOK {
			t.Fatalf("matching session status = %d, want %d: %s", response.Code, http.StatusOK, response.Body.String())
		}
		if repository.created != 0 || response.Result().Cookies() != nil && len(response.Result().Cookies()) != 0 {
			t.Fatal("matching Community session should be preserved without rotating cookies")
		}
	})

	t.Run("different signed-in Community account is rejected before linking", func(t *testing.T) {
		repository := newAmplifyBridgeTestRepository()
		sessionToken := "different-community-session-token"
		oldUser := repository.user
		oldUser.ID = "223e4567-e89b-12d3-a456-426614174000"
		oldUser.Email = "different@example.test"
		repository.sessions[community.HashToken(sessionToken)] = content.CommunitySession{User: oldUser}
		token := signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), true, "jti-different-account-00000001", nil)

		response := sendAmplifyBridgeRequest(t, repository, token, &http.Cookie{Name: communitySessionCookie, Value: sessionToken})
		if response.Code != http.StatusConflict {
			t.Fatalf("different account status = %d, want %d: %s", response.Code, http.StatusConflict, response.Body.String())
		}
		if repository.resolveCalls != 0 || repository.created != 0 {
			t.Fatalf("session conflict must not map identities or create sessions: resolve=%d create=%d", repository.resolveCalls, repository.created)
		}
	})
}

func TestAmplifyBridgeRejectsDuplicateIdentityMappings(t *testing.T) {
	repository := newAmplifyBridgeTestRepository()
	repository.resolveErr = content.ErrConflict
	token := signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), true, "jti-duplicate-mapping-000001", nil)

	response := sendAmplifyBridgeRequest(t, repository, token, nil)
	if response.Code != http.StatusConflict {
		t.Fatalf("duplicate mapping status = %d, want %d: %s", response.Code, http.StatusConflict, response.Body.String())
	}
	if repository.created != 0 {
		t.Fatal("duplicate identity mapping must not establish a Community session")
	}
}

func TestAmplifyBridgeRequiresSameOriginAndServerConfiguration(t *testing.T) {
	repository := newAmplifyBridgeTestRepository()
	token := signAmplifyBridgeAssertion(t, amplifyBridgeTestSecret, time.Now().UTC(), true, "jti-origin-test-assertion-001", nil)

	response := sendAmplifyBridgeRequest(t, repository, token, nil, "https://attacker.example")
	if response.Code != http.StatusForbidden || repository.resolveCalls != 0 {
		t.Fatalf("cross-origin bridge response = %d / resolves %d, want 403 / 0", response.Code, repository.resolveCalls)
	}

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example", AuthSecret: strings.Repeat("a", 32),
		CookieSecure: true, AmplifyIdentityIssuer: amplifyBridgeTestIssuer,
	})
	request := httptest.NewRequest(http.MethodPost, "https://gita.example/api/v1/community/auth/amplify/bridge", strings.NewReader(`{"assertion":"ignored"}`))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Origin", "https://gita.example")
	responseRecorder := httptest.NewRecorder()
	router.ServeHTTP(responseRecorder, request)
	if responseRecorder.Code != http.StatusServiceUnavailable {
		t.Fatalf("missing bridge secret status = %d, want %d", responseRecorder.Code, http.StatusServiceUnavailable)
	}
}

func newAmplifyBridgeRouter(repository *amplifyBridgeTestRepository) http.Handler {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example", AuthSecret: strings.Repeat("a", 32),
		CookieSecure: true, IdentityBridgeSecret: amplifyBridgeTestSecret,
		AmplifyIdentityIssuer: amplifyBridgeTestIssuer,
	})
}

func sendAmplifyBridgeRequest(t *testing.T, repository *amplifyBridgeTestRepository, token string, communityCookie *http.Cookie, originOverride ...string) *httptest.ResponseRecorder {
	t.Helper()
	router := newAmplifyBridgeRouter(repository)
	request := httptest.NewRequest(http.MethodPost, "https://gita.example/api/v1/community/auth/amplify/bridge", strings.NewReader(`{"assertion":"`+token+`"}`))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Origin", "https://gita.example")
	if len(originOverride) > 0 {
		request.Header.Set("Origin", originOverride[0])
	}
	if communityCookie != nil {
		request.AddCookie(communityCookie)
	}
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}

func signAmplifyBridgeAssertion(t *testing.T, secret string, at time.Time, emailVerified bool, assertionID string, mutate map[string]any) string {
	t.Helper()
	now := at.Unix()
	claims := map[string]any{
		"iss":             community.AmplifyBridgeIssuer,
		"aud":             community.AmplifyBridgeAudience,
		"sub":             "amplify-user-123",
		"identity_issuer": amplifyBridgeTestIssuer,
		"email":           "reader@example.test",
		"email_verified":  emailVerified,
		"name":            "Amplify Reader",
		"locale":          "en",
		"iat":             now,
		"exp":             now + 60,
		"jti":             assertionID,
	}
	for key, value := range mutate {
		claims[key] = value
	}
	headerJSON, err := json.Marshal(map[string]string{"alg": "HS256", "typ": "JWT"})
	if err != nil {
		t.Fatal(err)
	}
	claimsJSON, err := json.Marshal(claims)
	if err != nil {
		t.Fatal(err)
	}
	encodedHeader := base64.RawURLEncoding.EncodeToString(headerJSON)
	encodedClaims := base64.RawURLEncoding.EncodeToString(claimsJSON)
	message := encodedHeader + "." + encodedClaims
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(message))
	return message + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}
