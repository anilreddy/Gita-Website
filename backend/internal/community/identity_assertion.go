package community

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	AmplifyBridgeIssuer    = "urn:gita:community:amplify-bridge"
	AmplifyBridgeAudience  = "urn:gita:community:api"
	AmplifyBridgeMaxAge    = 2 * time.Minute
	amplifyBridgeClockSkew = 30 * time.Second
	maxAmplifyAssertionLen = 8 * 1024
)

var (
	ErrInvalidAmplifyIdentityAssertion = errors.New("invalid Amplify community identity assertion")
	amplifyAssertionIDPattern          = regexp.MustCompile(`^[A-Za-z0-9_-]{16,128}$`)
)

type VerifiedAmplifyIdentity struct {
	Issuer      string
	Subject     string
	Email       string
	DisplayName string
	Locale      string
	AssertionID string
	ExpiresAt   time.Time
}

type amplifyIdentityAssertionClaims struct {
	Issuer         string `json:"iss"`
	Audience       string `json:"aud"`
	Subject        string `json:"sub"`
	IdentityIssuer string `json:"identity_issuer"`
	Email          string `json:"email"`
	EmailVerified  bool   `json:"email_verified"`
	DisplayName    string `json:"name"`
	Locale         string `json:"locale"`
	IssuedAt       int64  `json:"iat"`
	ExpiresAt      int64  `json:"exp"`
	AssertionID    string `json:"jti"`
}

type amplifyIdentityAssertionHeader struct {
	Algorithm string `json:"alg"`
	Type      string `json:"typ"`
}

// ValidAmplifyIdentityIssuer accepts only a normalized HTTPS origin, with HTTP
// limited to loopback development backends. The configured value is compared
// exactly with the issuer embedded by SvelteKit.
func ValidAmplifyIdentityIssuer(value string) bool {
	canonical, ok := canonicalAmplifyIdentityIssuer(value)
	return ok && canonical == value
}

func canonicalAmplifyIdentityIssuer(value string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Opaque != "" || parsed.Host == "" || parsed.User != nil ||
		(parsed.Path != "" && parsed.Path != "/") || parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", false
	}

	scheme := strings.ToLower(parsed.Scheme)
	if scheme != "https" && scheme != "http" {
		return "", false
	}
	hostname := strings.ToLower(parsed.Hostname())
	if hostname == "" || strings.ContainsAny(hostname, "\r\n\x00") {
		return "", false
	}
	if scheme == "http" && hostname != "localhost" && hostname != "127.0.0.1" && hostname != "::1" {
		return "", false
	}

	host := hostname
	if strings.Contains(hostname, ":") {
		host = "[" + hostname + "]"
	}
	port := parsed.Port()
	if port != "" {
		portNumber, err := strconv.Atoi(port)
		if err != nil || portNumber < 1 || portNumber > 65535 {
			return "", false
		}
		if !((scheme == "https" && portNumber == 443) || (scheme == "http" && portNumber == 80)) {
			host += ":" + strconv.Itoa(portNumber)
		}
	}
	return scheme + "://" + host, true
}

// VerifyAmplifyIdentityAssertion validates the private SvelteKit-to-Go HS256
// assertion before any Community account or session lookup. The external
// identity issuer is separately pinned to the configured Amplify backend URL.
func VerifyAmplifyIdentityAssertion(token, secret, expectedIdentityIssuer string, now time.Time) (VerifiedAmplifyIdentity, error) {
	invalid := func() (VerifiedAmplifyIdentity, error) {
		return VerifiedAmplifyIdentity{}, ErrInvalidAmplifyIdentityAssertion
	}
	if len([]byte(secret)) < 32 || !ValidAmplifyIdentityIssuer(expectedIdentityIssuer) ||
		len(token) == 0 || len(token) > maxAmplifyAssertionLen || strings.TrimSpace(token) != token {
		return invalid()
	}

	parts := strings.Split(token, ".")
	if len(parts) != 3 || parts[0] == "" || parts[1] == "" || parts[2] == "" {
		return invalid()
	}
	var header amplifyIdentityAssertionHeader
	if decodeAmplifyJWTPart(parts[0], &header) != nil || header.Algorithm != "HS256" || header.Type != "JWT" {
		return invalid()
	}

	signature, err := base64.RawURLEncoding.Strict().DecodeString(parts[2])
	if err != nil || len(signature) != sha256.Size {
		return invalid()
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(parts[0] + "." + parts[1]))
	if !hmac.Equal(signature, mac.Sum(nil)) {
		return invalid()
	}

	var claims amplifyIdentityAssertionClaims
	if decodeAmplifyJWTPart(parts[1], &claims) != nil {
		return invalid()
	}
	if now.IsZero() {
		now = time.Now().UTC()
	}
	nowUnix := now.Unix()
	if claims.Issuer != AmplifyBridgeIssuer || claims.Audience != AmplifyBridgeAudience ||
		claims.IdentityIssuer != expectedIdentityIssuer || !claims.EmailVerified ||
		claims.IssuedAt <= 0 || claims.ExpiresAt <= claims.IssuedAt ||
		claims.IssuedAt > nowUnix+int64(amplifyBridgeClockSkew.Seconds()) ||
		claims.ExpiresAt <= nowUnix ||
		claims.ExpiresAt-claims.IssuedAt > int64(AmplifyBridgeMaxAge.Seconds()) ||
		!amplifyAssertionIDPattern.MatchString(claims.AssertionID) || !validAmplifySubject(claims.Subject) ||
		!ValidLocale(claims.Locale) || !validAmplifyDisplayName(claims.DisplayName) {
		return invalid()
	}

	email, err := NormalizeEmail(claims.Email)
	if err != nil {
		return invalid()
	}
	return VerifiedAmplifyIdentity{
		Issuer:      claims.IdentityIssuer,
		Subject:     claims.Subject,
		Email:       email,
		DisplayName: strings.TrimSpace(claims.DisplayName),
		Locale:      claims.Locale,
		AssertionID: claims.AssertionID,
		ExpiresAt:   time.Unix(claims.ExpiresAt, 0).UTC(),
	}, nil
}

func decodeAmplifyJWTPart(part string, target any) error {
	data, err := base64.RawURLEncoding.Strict().DecodeString(part)
	if err != nil || len(data) == 0 {
		return ErrInvalidAmplifyIdentityAssertion
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		return ErrInvalidAmplifyIdentityAssertion
	}
	return nil
}

func validAmplifySubject(value string) bool {
	if value == "" || strings.TrimSpace(value) != value || !utf8.ValidString(value) || len([]byte(value)) > 512 {
		return false
	}
	for _, r := range value {
		if unicode.IsControl(r) {
			return false
		}
	}
	return true
}

func validAmplifyDisplayName(value string) bool {
	if !utf8.ValidString(value) || len([]rune(strings.TrimSpace(value))) > 80 || strings.TrimSpace(value) != value {
		return false
	}
	for _, r := range value {
		if unicode.IsControl(r) {
			return false
		}
	}
	return true
}
