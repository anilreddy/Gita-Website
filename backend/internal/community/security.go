package community

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"strings"
	"unicode/utf8"
)

var ErrInvalidEmail = errors.New("invalid email address")

func PublicOrigin(value string) string {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || parsed.Path != "" {
		return ""
	}
	scheme := strings.ToLower(parsed.Scheme)
	if scheme == "https" {
		return scheme + "://" + parsed.Host
	}
	host := strings.ToLower(parsed.Hostname())
	if scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "::1") {
		return scheme + "://" + parsed.Host
	}
	return ""
}

func RandomToken(bytes int) (string, error) {
	if bytes < 16 || bytes > 128 {
		return "", errors.New("random token length is outside the supported range")
	}
	value := make([]byte, bytes)
	if _, err := rand.Read(value); err != nil {
		return "", fmt.Errorf("generate community token: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(value), nil
}

func HashToken(value string) string {
	digest := sha256.Sum256([]byte(value))
	return hex.EncodeToString(digest[:])
}

func Fingerprint(secret, scope, value string) (string, error) {
	if len(secret) < 32 || strings.TrimSpace(scope) == "" || value == "" {
		return "", errors.New("community fingerprint secret or input is invalid")
	}
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(scope))
	_, _ = mac.Write([]byte{0})
	_, _ = mac.Write([]byte(value))
	return hex.EncodeToString(mac.Sum(nil)), nil
}

func EncryptOAuthVerifier(secret, verifier string) ([]byte, error) {
	key, err := derivedKey(secret)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, fmt.Errorf("create OAuth verifier cipher: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("create OAuth verifier authenticator: %w", err)
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return nil, fmt.Errorf("generate OAuth verifier nonce: %w", err)
	}
	sealed := gcm.Seal(nonce, nonce, []byte(verifier), []byte("gita-community-google-pkce-v1"))
	return sealed, nil
}

func DecryptOAuthVerifier(secret string, sealed []byte) (string, error) {
	key, err := derivedKey(secret)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", fmt.Errorf("create OAuth verifier cipher: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", fmt.Errorf("create OAuth verifier authenticator: %w", err)
	}
	if len(sealed) < gcm.NonceSize()+gcm.Overhead()+1 {
		return "", errors.New("OAuth verifier ciphertext is malformed")
	}
	nonce := sealed[:gcm.NonceSize()]
	plaintext, err := gcm.Open(nil, nonce, sealed[gcm.NonceSize():], []byte("gita-community-google-pkce-v1"))
	if err != nil {
		return "", errors.New("OAuth verifier could not be decrypted")
	}
	return string(plaintext), nil
}

func derivedKey(secret string) ([]byte, error) {
	if len(secret) < 32 {
		return nil, errors.New("community auth secret must contain at least 32 characters")
	}
	digest := sha256.Sum256(append([]byte("gita-community-auth-v1\x00"), []byte(secret)...))
	return digest[:], nil
}

func NormalizeEmail(value string) (string, error) {
	normalized := strings.ToLower(strings.TrimSpace(value))
	if normalized == "" || len(normalized) > 254 || !utf8.ValidString(normalized) ||
		strings.ContainsAny(normalized, "\r\n\x00") || strings.Count(normalized, "@") != 1 {
		return "", ErrInvalidEmail
	}
	parsed, err := mail.ParseAddress(normalized)
	if err != nil || parsed.Address != normalized {
		return "", ErrInvalidEmail
	}
	domain := strings.SplitN(normalized, "@", 2)[1]
	if !strings.Contains(domain, ".") || strings.HasPrefix(domain, ".") || strings.HasSuffix(domain, ".") {
		return "", ErrInvalidEmail
	}
	return normalized, nil
}

func ValidLocale(locale string) bool {
	switch locale {
	case "en", "te", "hi", "kn", "ta", "ml":
		return true
	default:
		return false
	}
}

func DefaultDisplayName(email string) string {
	name := strings.SplitN(email, "@", 2)[0]
	name = strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(name, "\r", " "), "\n", " "))
	if name == "" {
		return "Gita reader"
	}
	if utf8.RuneCountInString(name) > 80 {
		name = string([]rune(name)[:80])
	}
	return name
}

func ValidProfileName(value string) bool {
	value = strings.TrimSpace(value)
	return utf8.ValidString(value) && utf8.RuneCountInString(value) >= 1 &&
		utf8.RuneCountInString(value) <= 80 && !strings.ContainsAny(value, "\r\n\x00")
}
