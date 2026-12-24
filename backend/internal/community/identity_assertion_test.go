package community

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"testing"
	"time"
)

const testAmplifyBridgeSecret = "0123456789abcdef0123456789abcdef"

func TestVerifyAmplifyIdentityAssertionAcceptsOnlyPinnedVerifiedIdentity(t *testing.T) {
	now := time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC)
	claims := validAmplifyAssertionClaims(now)
	token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)

	verified, err := VerifyAmplifyIdentityAssertion(token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	if err != nil {
		t.Fatalf("verify valid assertion: %v", err)
	}
	if verified.Issuer != "https://auth.example.test" || verified.Subject != "amplify-user-123" ||
		verified.Email != "reader@example.test" || verified.DisplayName != "Verified Reader" ||
		verified.Locale != "te" || verified.AssertionID != claims["jti"] ||
		!verified.ExpiresAt.Equal(time.Unix(claims["exp"].(int64), 0).UTC()) {
		t.Fatalf("unexpected verified identity: %+v", verified)
	}
}

func TestVerifyAmplifyIdentityAssertionRejectsForgeryAndUnverifiedEmail(t *testing.T) {
	now := time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC)
	valid := validAmplifyAssertionClaims(now)

	t.Run("forged signature", func(t *testing.T) {
		token := signAmplifyAssertionForTest(t, "attacker-controlled-key-that-is-long-enough", nil, valid)
		assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	})
	t.Run("email is not verified", func(t *testing.T) {
		claims := cloneAmplifyAssertionClaims(valid)
		claims["email_verified"] = false
		token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)
		assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	})
}

func TestVerifyAmplifyIdentityAssertionRejectsExpiredAndOverlongAssertions(t *testing.T) {
	now := time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC)

	t.Run("expired", func(t *testing.T) {
		claims := validAmplifyAssertionClaims(now)
		claims["iat"] = now.Unix() - 121
		claims["exp"] = now.Unix() - 1
		token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)
		assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	})
	t.Run("lifetime exceeds two minutes", func(t *testing.T) {
		claims := validAmplifyAssertionClaims(now)
		claims["exp"] = now.Unix() + 121
		token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)
		assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	})
	t.Run("issued too far in the future", func(t *testing.T) {
		claims := validAmplifyAssertionClaims(now)
		claims["iat"] = now.Unix() + 31
		claims["exp"] = now.Unix() + 90
		token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)
		assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
	})
}

func TestVerifyAmplifyIdentityAssertionRequiresIssuerAudienceAndConfiguredBackend(t *testing.T) {
	now := time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC)
	for name, mutate := range map[string]func(map[string]any){
		"wrong assertion issuer": func(claims map[string]any) { claims["iss"] = "attacker" },
		"wrong audience":         func(claims map[string]any) { claims["aud"] = "another-api" },
		"wrong Amplify backend":  func(claims map[string]any) { claims["identity_issuer"] = "https://other-auth.example.test" },
		"invalid email":          func(claims map[string]any) { claims["email"] = "not-an-email" },
		"malformed assertion id": func(claims map[string]any) { claims["jti"] = "short" },
		"unapproved locale":      func(claims map[string]any) { claims["locale"] = "xx" },
	} {
		t.Run(name, func(t *testing.T) {
			claims := validAmplifyAssertionClaims(now)
			mutate(claims)
			token := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims)
			assertAmplifyAssertionRejected(t, token, testAmplifyBridgeSecret, "https://auth.example.test", now)
		})
	}
}

func TestVerifyAmplifyIdentityAssertionRejectsWrongAlgorithmMalformedAndShortKeys(t *testing.T) {
	now := time.Date(2026, time.December, 24, 12, 0, 0, 0, time.UTC)
	claims := validAmplifyAssertionClaims(now)

	badAlgorithm := signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, map[string]any{"alg": "none", "typ": "JWT"}, claims)
	assertAmplifyAssertionRejected(t, badAlgorithm, testAmplifyBridgeSecret, "https://auth.example.test", now)
	assertAmplifyAssertionRejected(t, "not.a.jwt", testAmplifyBridgeSecret, "https://auth.example.test", now)
	assertAmplifyAssertionRejected(t, signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims), "short", "https://auth.example.test", now)
	assertAmplifyAssertionRejected(t, signAmplifyAssertionForTest(t, testAmplifyBridgeSecret, nil, claims), testAmplifyBridgeSecret, "http://auth.example.test", now)
}

func TestValidAmplifyIdentityIssuerRequiresNormalizedSecureOrigin(t *testing.T) {
	for _, value := range []string{
		"https://auth.example.test",
		"https://auth.example.test:8443",
		"http://localhost:5431",
		"http://127.0.0.1:5431",
		"http://[::1]:5431",
	} {
		if !ValidAmplifyIdentityIssuer(value) {
			t.Errorf("expected valid normalized Amplify issuer %q", value)
		}
	}
	for _, value := range []string{
		"",
		"https://auth.example.test/",
		"https://auth.example.test/auth",
		"https://user:pass@auth.example.test",
		"https://auth.example.test?next=/",
		"http://auth.example.test",
		"file:///tmp/auth",
		"https://auth.example.test:99999",
		"HTTPS://auth.example.test",
	} {
		if ValidAmplifyIdentityIssuer(value) {
			t.Errorf("expected invalid Amplify issuer %q", value)
		}
	}
}

func validAmplifyAssertionClaims(now time.Time) map[string]any {
	return map[string]any{
		"iss":             AmplifyBridgeIssuer,
		"aud":             AmplifyBridgeAudience,
		"sub":             "amplify-user-123",
		"identity_issuer": "https://auth.example.test",
		"email":           "Reader@Example.Test",
		"email_verified":  true,
		"name":            "Verified Reader",
		"locale":          "te",
		"iat":             now.Unix(),
		"exp":             now.Add(time.Minute).Unix(),
		"jti":             "0123456789abcdefghijklmnopqrstuv",
	}
}

func cloneAmplifyAssertionClaims(source map[string]any) map[string]any {
	copy := make(map[string]any, len(source))
	for key, value := range source {
		copy[key] = value
	}
	return copy
}

func signAmplifyAssertionForTest(t *testing.T, secret string, header, claims map[string]any) string {
	t.Helper()
	if header == nil {
		header = map[string]any{"alg": "HS256", "typ": "JWT"}
	}
	headerJSON, err := json.Marshal(header)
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
	return fmt.Sprintf("%s.%s", message, base64.RawURLEncoding.EncodeToString(mac.Sum(nil)))
}

func assertAmplifyAssertionRejected(t *testing.T, token, secret, expectedIssuer string, now time.Time) {
	t.Helper()
	if _, err := VerifyAmplifyIdentityAssertion(token, secret, expectedIssuer, now); !errors.Is(err, ErrInvalidAmplifyIdentityAssertion) {
		t.Fatalf("VerifyAmplifyIdentityAssertion error = %v, want ErrInvalidAmplifyIdentityAssertion", err)
	}
}
