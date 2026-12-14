package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestSecurityHeadersAreAppliedToAPIResponses(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	router := NewRouter(nil, logger, nil, "")

	request := httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d", http.StatusOK, response.Code)
	}

	expected := map[string]string{
		"X-Content-Type-Options":           "nosniff",
		"X-Frame-Options":                  "DENY",
		"Referrer-Policy":                  "strict-origin-when-cross-origin",
		"Permissions-Policy":               "camera=(), microphone=(), geolocation=(), payment=()",
		"Content-Security-Policy":          "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		"Cross-Origin-Resource-Policy":     "same-site",
		"Cross-Origin-Opener-Policy":       "same-origin",
		"X-DNS-Prefetch-Control":           "off",
		"X-Permitted-Cross-Domain-Policies": "none",
	}
	for name, value := range expected {
		if actual := response.Header().Get(name); actual != value {
			t.Errorf("%s: expected %q, got %q", name, value, actual)
		}
	}
}
