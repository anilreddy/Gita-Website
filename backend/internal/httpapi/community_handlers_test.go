package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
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
