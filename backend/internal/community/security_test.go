package community

import (
	"strings"
	"testing"
	"unicode/utf8"
)

func TestPublicOriginAcceptsHTTPSAndLocalHTTPOnly(t *testing.T) {
	for input, want := range map[string]string{
		"https://gita.example":  "https://gita.example",
		"HTTP://localhost:3000": "http://localhost:3000",
		"http://127.0.0.1:3000": "http://127.0.0.1:3000",
		"http://[::1]:3000":     "http://[::1]:3000",
	} {
		if got := PublicOrigin(input); got != want {
			t.Errorf("PublicOrigin(%q) = %q, want %q", input, got, want)
		}
	}
	for _, input := range []string{
		"http://gita.example",
		"https://gita.example/path",
		"https://gita.example?next=/community",
		"https://user@gita.example",
		"not a URL",
	} {
		if got := PublicOrigin(input); got != "" {
			t.Errorf("PublicOrigin(%q) = %q, want an empty origin", input, got)
		}
	}
}

func TestRandomTokenUsesURLSafeOpaqueEncoding(t *testing.T) {
	first, err := RandomToken(32)
	if err != nil {
		t.Fatalf("generate first token: %v", err)
	}
	second, err := RandomToken(32)
	if err != nil {
		t.Fatalf("generate second token: %v", err)
	}
	if len(first) != 43 || strings.Trim(first, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-") != "" {
		t.Fatalf("token is not the expected raw base64url encoding: %q", first)
	}
	if first == second {
		t.Fatal("independent random tokens must differ")
	}
	if _, err := RandomToken(8); err == nil {
		t.Fatal("short random token length should be rejected")
	}
}

func TestOAuthVerifierEncryptionAuthenticatesCiphertext(t *testing.T) {
	secret := strings.Repeat("s", 48)
	verifier := "pkce-verifier-that-must-not-be-stored-in-plaintext"
	sealed, err := EncryptOAuthVerifier(secret, verifier)
	if err != nil {
		t.Fatalf("encrypt verifier: %v", err)
	}
	if strings.Contains(string(sealed), verifier) {
		t.Fatal("ciphertext must not contain the verifier in plaintext")
	}
	opened, err := DecryptOAuthVerifier(secret, sealed)
	if err != nil {
		t.Fatalf("decrypt verifier: %v", err)
	}
	if opened != verifier {
		t.Fatalf("decrypted verifier = %q, want %q", opened, verifier)
	}

	sealed[len(sealed)-1] ^= 0xff
	if _, err := DecryptOAuthVerifier(secret, sealed); err == nil {
		t.Fatal("tampered OAuth verifier ciphertext should be rejected")
	}
	if _, err := EncryptOAuthVerifier("short", verifier); err == nil {
		t.Fatal("short encryption secret should be rejected")
	}
}

func TestNormalizeEmailAndDefaultNameBounds(t *testing.T) {
	valid, err := NormalizeEmail(" Reader+gita@Example.org ")
	if err != nil {
		t.Fatalf("normalize email: %v", err)
	}
	if valid != "reader+gita@example.org" {
		t.Fatalf("normalized email = %q", valid)
	}
	for _, value := range []string{"", "not-an-email", "a@localhost", "reader@example.org\r\nBcc:attacker@example.org", "<reader@example.org>"} {
		if _, err := NormalizeEmail(value); err == nil {
			t.Errorf("NormalizeEmail(%q) should fail", value)
		}
	}

	name := DefaultDisplayName(strings.Repeat("r", 100) + "@example.org")
	if !utf8.ValidString(name) || utf8.RuneCountInString(name) != 80 {
		t.Fatalf("default profile name must be valid and capped at 80 runes, got %d", utf8.RuneCountInString(name))
	}
}

func TestProfileNameAndLocaleValidation(t *testing.T) {
	if !ValidProfileName("गीता पाठक") || !ValidLocale("te") {
		t.Fatal("valid Unicode profile name and supported locale should be accepted")
	}
	if ValidProfileName("  \n  ") || ValidProfileName(strings.Repeat("x", 81)) {
		t.Fatal("blank and overlong profile names should be rejected")
	}
	if ValidLocale("xx") {
		t.Fatal("unsupported locale should be rejected")
	}
}
