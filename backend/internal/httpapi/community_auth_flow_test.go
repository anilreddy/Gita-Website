package httpapi

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/community"
	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type communityAuthFlowRepository struct {
	content.Repository
	content.CommunityRepository

	user                content.CommunityUser
	allowedScopes       []string
	oauthStateHash      string
	oauthVerifierCipher []byte
	oauthLocale         string
	oauthExpiresAt      time.Time
	oauthConsumed       bool
	googleSignIns       int
	googleSubject       string
	googleEmail         string
	googleDisplayName   string
	googleLocale        string
	sessionsCreated     int
	sessionTokenHash    string
	csrfTokenHash       string
	sessionExpiresAt    time.Time
	magicEmail          string
	magicLocale         string
	magicTokenHash      string
	magicExpiresAt      time.Time
}

func (repository *communityAuthFlowRepository) AllowCommunityAction(_ context.Context, scope, _ string, _ int, _ time.Duration) (bool, error) {
	repository.allowedScopes = append(repository.allowedScopes, scope)
	return true, nil
}

func (repository *communityAuthFlowRepository) CreateCommunityOAuthState(_ context.Context, stateHash string, verifierCiphertext []byte, locale string, expiresAt time.Time) error {
	repository.oauthStateHash = stateHash
	repository.oauthVerifierCipher = append([]byte(nil), verifierCiphertext...)
	repository.oauthLocale = locale
	repository.oauthExpiresAt = expiresAt
	return nil
}

func (repository *communityAuthFlowRepository) ConsumeCommunityOAuthState(_ context.Context, stateHash string) ([]byte, string, error) {
	if stateHash != repository.oauthStateHash || repository.oauthConsumed {
		return nil, "", content.ErrNotFound
	}
	repository.oauthConsumed = true
	return append([]byte(nil), repository.oauthVerifierCipher...), repository.oauthLocale, nil
}

func (repository *communityAuthFlowRepository) SignInCommunityGoogle(_ context.Context, subject, email, displayName, locale string) (content.CommunityUser, error) {
	repository.googleSignIns++
	repository.googleSubject = subject
	repository.googleEmail = email
	repository.googleDisplayName = displayName
	repository.googleLocale = locale
	return repository.user, nil
}

func (repository *communityAuthFlowRepository) CreateCommunitySession(_ context.Context, _, tokenHash, csrfHash string, expiresAt time.Time) error {
	repository.sessionsCreated++
	repository.sessionTokenHash = tokenHash
	repository.csrfTokenHash = csrfHash
	repository.sessionExpiresAt = expiresAt
	return nil
}

func (repository *communityAuthFlowRepository) CreateCommunityMagicToken(_ context.Context, email, locale, tokenHash string, expiresAt time.Time) error {
	repository.magicEmail = email
	repository.magicLocale = locale
	repository.magicTokenHash = tokenHash
	repository.magicExpiresAt = expiresAt
	return nil
}

type communityAuthFlowGoogleProvider struct {
	identity     community.GoogleIdentity
	calls        int
	code         string
	redirectURL  string
	verifier     string
	clientID     string
	clientSecret string
}

func (provider *communityAuthFlowGoogleProvider) ExchangeAndLoad(_ context.Context, code, redirectURL, verifier, clientID, clientSecret string) (community.GoogleIdentity, error) {
	provider.calls++
	provider.code = code
	provider.redirectURL = redirectURL
	provider.verifier = verifier
	provider.clientID = clientID
	provider.clientSecret = clientSecret
	return provider.identity, nil
}

type communityAuthFlowMailer struct {
	magicCalls int
	recipient  string
	locale     string
	link       string
	err        error
}

func (mailer *communityAuthFlowMailer) SendMagicLink(_ context.Context, recipient, locale, link string) error {
	mailer.magicCalls++
	mailer.recipient = recipient
	mailer.locale = locale
	mailer.link = link
	return mailer.err
}

func (*communityAuthFlowMailer) SendSuggestionUpdate(context.Context, content.CommunityNotification, string) error {
	return nil
}

func TestGoogleOAuthFlowUsesPKCES256AndConsumesStateOnce(t *testing.T) {
	const (
		testSecret       = "01234567890123456789012345678901"
		testClientID     = "test-google-client-id"
		testClientSecret = "test-only-google-client-secret"
	)
	repository := &communityAuthFlowRepository{
		user: content.CommunityUser{
			ID: "community-user-1", Email: "reader@example.org", DisplayName: "Reader",
			PreferredLocale: "te", CreatedAt: time.Date(2026, time.January, 1, 0, 0, 0, 0, time.UTC),
		},
	}
	provider := &communityAuthFlowGoogleProvider{identity: community.GoogleIdentity{
		Subject: "google-subject-1", Email: "Reader@Example.org", DisplayName: "Verified Reader", EmailVerified: true,
	}}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(repository, logger, []string{"https://gita.example"}, "", CommunityOptions{
		PublicSiteURL: "https://gita.example", AuthSecret: testSecret, CookieSecure: true,
		GoogleClientID: testClientID, GoogleClientSecret: testClientSecret, GoogleProvider: provider,
	})

	startRequest := httptest.NewRequest(http.MethodGet, "https://gita.example/api/v1/community/auth/google/start?locale=te", nil)
	startResponse := httptest.NewRecorder()
	router.ServeHTTP(startResponse, startRequest)
	if startResponse.Code != http.StatusFound {
		t.Fatalf("OAuth start status = %d, want %d: %s", startResponse.Code, http.StatusFound, startResponse.Body.String())
	}
	if startResponse.Header().Get("Cache-Control") != "no-store" || startResponse.Header().Get("Referrer-Policy") != "no-referrer" {
		t.Fatal("OAuth start response must be non-cacheable and suppress referrers")
	}

	authorizationURL, err := url.Parse(startResponse.Header().Get("Location"))
	if err != nil {
		t.Fatalf("parse Google authorization URL: %v", err)
	}
	query := authorizationURL.Query()
	if authorizationURL.Scheme != "https" || authorizationURL.Host != "accounts.google.com" ||
		authorizationURL.Path != "/o/oauth2/v2/auth" || query.Get("client_id") != testClientID ||
		query.Get("redirect_uri") != "https://gita.example/api/v1/community/auth/google/callback" ||
		query.Get("response_type") != "code" || query.Get("state") == "" || query.Get("scope") != "openid email profile" ||
		query.Get("code_challenge_method") != "S256" {
		t.Fatal("Google authorization request has unexpected parameters")
	}
	stateCookie := responseCookie(t, startResponse, communityOAuthCookie)
	if stateCookie.Value != query.Get("state") || !stateCookie.HttpOnly || !stateCookie.Secure ||
		stateCookie.SameSite != http.SameSiteLaxMode || stateCookie.Path != "/api/v1/community/auth/google" {
		t.Fatal("OAuth state cookie is not scoped and protected as expected")
	}
	if repository.oauthStateHash != community.HashToken(stateCookie.Value) || repository.oauthLocale != "te" || repository.oauthConsumed {
		t.Fatal("OAuth state was not stored as a one-time digest with its locale")
	}
	if time.Until(repository.oauthExpiresAt) < 9*time.Minute || time.Until(repository.oauthExpiresAt) > 10*time.Minute {
		t.Fatalf("OAuth state expiry = %s from now, want about 10 minutes", time.Until(repository.oauthExpiresAt))
	}
	verifier, err := community.DecryptOAuthVerifier(testSecret, repository.oauthVerifierCipher)
	if err != nil {
		t.Fatalf("decrypt stored PKCE verifier: %v", err)
	}
	challengeDigest := sha256.Sum256([]byte(verifier))
	wantChallenge := base64.RawURLEncoding.EncodeToString(challengeDigest[:])
	if query.Get("code_challenge") != wantChallenge {
		t.Fatal("Google authorization request code challenge is not the S256 digest of the stored verifier")
	}

	callbackRequest := httptest.NewRequest(http.MethodGet,
		"https://gita.example/api/v1/community/auth/google/callback?state="+url.QueryEscape(stateCookie.Value)+"&code=authorization-code", nil)
	callbackRequest.AddCookie(stateCookie)
	callbackResponse := httptest.NewRecorder()
	router.ServeHTTP(callbackResponse, callbackRequest)
	if callbackResponse.Code != http.StatusSeeOther || callbackResponse.Header().Get("Location") != "https://gita.example/te/community?auth=success" {
		t.Fatalf("OAuth callback = %d %q, want a localized success redirect", callbackResponse.Code, callbackResponse.Header().Get("Location"))
	}
	if provider.calls != 1 || provider.code != "authorization-code" || provider.redirectURL != "https://gita.example/api/v1/community/auth/google/callback" ||
		provider.verifier != verifier || provider.clientID != testClientID || provider.clientSecret != testClientSecret {
		t.Fatal("OAuth callback did not exchange the code using the configured callback and PKCE verifier")
	}
	if repository.googleSignIns != 1 || repository.googleSubject != "google-subject-1" || repository.googleEmail != "reader@example.org" ||
		repository.googleDisplayName != "Verified Reader" || repository.googleLocale != "te" || repository.sessionsCreated != 1 {
		t.Fatal("verified Google identity was not normalized and resolved into a community session")
	}
	sessionCookie := responseCookie(t, callbackResponse, communitySessionCookie)
	csrfCookie := responseCookie(t, callbackResponse, communityCSRFCookie)
	if !sessionCookie.HttpOnly || !sessionCookie.Secure || sessionCookie.SameSite != http.SameSiteLaxMode ||
		!csrfCookie.Secure || csrfCookie.HttpOnly || csrfCookie.SameSite != http.SameSiteStrictMode {
		t.Fatal("community session or CSRF cookie has unsafe attributes")
	}
	if repository.sessionTokenHash != community.HashToken(sessionCookie.Value) || repository.csrfTokenHash != community.HashToken(csrfCookie.Value) {
		t.Fatal("only digests of the session and CSRF tokens should be stored")
	}
	if time.Until(repository.sessionExpiresAt) < 29*24*time.Hour || time.Until(repository.sessionExpiresAt) > 30*24*time.Hour {
		t.Fatalf("community session expiry = %s from now, want about 30 days", time.Until(repository.sessionExpiresAt))
	}
	if clearedState := responseCookie(t, callbackResponse, communityOAuthCookie); clearedState.Value != "" || clearedState.MaxAge >= 0 {
		t.Fatal("OAuth state cookie was not cleared after callback")
	}

	replayRequest := httptest.NewRequest(http.MethodGet,
		"https://gita.example/api/v1/community/auth/google/callback?state="+url.QueryEscape(stateCookie.Value)+"&code=authorization-code", nil)
	replayRequest.AddCookie(stateCookie)
	replayResponse := httptest.NewRecorder()
	router.ServeHTTP(replayResponse, replayRequest)
	if replayResponse.Code != http.StatusSeeOther || replayResponse.Header().Get("Location") != "https://gita.example/en/community?auth=error" {
		t.Fatalf("replayed OAuth callback = %d %q, want a generic failure redirect", replayResponse.Code, replayResponse.Header().Get("Location"))
	}
	if provider.calls != 1 || repository.googleSignIns != 1 || repository.sessionsCreated != 1 {
		t.Fatal("replayed OAuth state must not exchange a code, sign in, or create another session")
	}
}

func TestGoogleOAuthRejectsUnverifiedEmailBeforeCreatingSession(t *testing.T) {
	const testSecret = "01234567890123456789012345678901"
	repository := &communityAuthFlowRepository{}
	provider := &communityAuthFlowGoogleProvider{identity: community.GoogleIdentity{
		Subject: "google-subject-unverified", Email: "reader@example.org", DisplayName: "Reader", EmailVerified: false,
	}}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example", AuthSecret: testSecret, CookieSecure: true,
		GoogleClientID: "test-google-client-id", GoogleClientSecret: "test-only-google-client-secret", GoogleProvider: provider,
	})
	stateCookie := beginGoogleOAuthForTest(t, router)
	callbackRequest := httptest.NewRequest(http.MethodGet,
		"https://gita.example/api/v1/community/auth/google/callback?state="+url.QueryEscape(stateCookie.Value)+"&code=authorization-code", nil)
	callbackRequest.AddCookie(stateCookie)
	callbackResponse := httptest.NewRecorder()
	router.ServeHTTP(callbackResponse, callbackRequest)

	if callbackResponse.Code != http.StatusSeeOther || callbackResponse.Header().Get("Location") != "https://gita.example/en/community?auth=error" {
		t.Fatalf("unverified Google identity = %d %q, want a generic failure redirect", callbackResponse.Code, callbackResponse.Header().Get("Location"))
	}
	if repository.googleSignIns != 0 || repository.sessionsCreated != 0 || provider.calls != 1 {
		t.Fatal("unverified Google email must not create a community identity or session")
	}
}

func TestMagicLinkFailureIsNeutralAndDoesNotLogAddressOrToken(t *testing.T) {
	const testSecret = "01234567890123456789012345678901"
	repository := &communityAuthFlowRepository{}
	mailer := &communityAuthFlowMailer{err: errors.New("synthetic SMTP delivery failure")}
	var logs bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logs, nil))
	router := NewRouterWithCommunity(repository, logger, nil, "", CommunityOptions{
		PublicSiteURL: "https://gita.example", AuthSecret: testSecret, CookieSecure: true, Mailer: mailer,
	})
	request := httptest.NewRequest(http.MethodPost, "https://gita.example/api/v1/community/auth/email", strings.NewReader(`{"email":"Reader@Example.org","locale":"te"}`))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Origin", "https://gita.example")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusAccepted || !strings.Contains(response.Body.String(), magicLinkNeutralMessage) {
		t.Fatalf("failed magic-link delivery response = %d %q; want the neutral accepted response", response.Code, response.Body.String())
	}
	if repository.magicEmail != "reader@example.org" || repository.magicLocale != "te" || mailer.magicCalls != 1 ||
		mailer.recipient != "reader@example.org" || mailer.locale != "te" {
		t.Fatal("magic-link request did not normalize the address and make one delivery attempt")
	}
	link, err := url.Parse(mailer.link)
	if err != nil || link.Scheme != "https" || link.Host != "gita.example" || link.Path != "/te/community/verify" || link.RawQuery != "" || link.Fragment == "" {
		t.Fatal("magic link does not use the canonical HTTPS fragment route")
	}
	magicToken, hasTokenPrefix := strings.CutPrefix(link.Fragment, "token=")
	if !hasTokenPrefix || magicToken == "" || repository.magicTokenHash != community.HashToken(magicToken) {
		t.Fatal("database should receive only the digest of the single-use magic-link token")
	}
	if time.Until(repository.magicExpiresAt) < 14*time.Minute || time.Until(repository.magicExpiresAt) > 15*time.Minute {
		t.Fatalf("magic-link expiry = %s from now, want about 15 minutes", time.Until(repository.magicExpiresAt))
	}
	if strings.Contains(logs.String(), "reader@example.org") || strings.Contains(logs.String(), link.Fragment) || strings.Contains(logs.String(), mailer.link) || strings.Contains(logs.String(), mailer.err.Error()) {
		t.Fatal("magic-link address, token, URL, or SMTP response was written to logs")
	}
}

func beginGoogleOAuthForTest(t *testing.T, router http.Handler) *http.Cookie {
	t.Helper()
	request := httptest.NewRequest(http.MethodGet, "https://gita.example/api/v1/community/auth/google/start", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	if response.Code != http.StatusFound {
		t.Fatalf("OAuth start status = %d, want %d: %s", response.Code, http.StatusFound, response.Body.String())
	}
	return responseCookie(t, response, communityOAuthCookie)
}

func responseCookie(t *testing.T, response *httptest.ResponseRecorder, name string) *http.Cookie {
	t.Helper()
	for _, cookie := range response.Result().Cookies() {
		if cookie.Name == name {
			return cookie
		}
	}
	t.Fatalf("response did not set cookie %q", name)
	return nil
}
