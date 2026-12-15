package community

import (
	"strings"
	"testing"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

func TestNewSMTPMailerValidatesTransportConfiguration(t *testing.T) {
	valid := SMTPConfig{Host: "smtp.example.org", Port: 587, From: "GITA <noreply@example.org>"}
	if _, err := NewSMTPMailer(valid); err != nil {
		t.Fatalf("valid STARTTLS configuration rejected: %v", err)
	}

	invalid := []SMTPConfig{
		{Port: 587, From: "noreply@example.org"},
		{Host: "smtp.example.org", Port: 0, From: "noreply@example.org"},
		{Host: "smtp.example.org", Port: 587, Username: "user", From: "noreply@example.org"},
		{Host: "smtp.example.org", Port: 587, Password: "secret", From: "noreply@example.org"},
		{Host: "smtp.example.org", Port: 587, From: "noreply@example.org\r\nBcc:attacker@example.org"},
	}
	for _, config := range invalid {
		if _, err := NewSMTPMailer(config); err == nil {
			t.Errorf("invalid SMTP config unexpectedly accepted: %+v", config)
		}
	}
}

func TestSuggestionNotificationCopyPreservesPublicationBoundary(t *testing.T) {
	for _, locale := range []string{"en", "te", "hi", "kn", "ta", "ml"} {
		subject, greeting, message, note, reference := suggestionCopy(
			locale, content.SuggestionAccepted, 2, 47, "te",
		)
		for label, value := range map[string]string{
			"subject": subject, "greeting": greeting, "message": message, "note": note, "reference": reference,
		} {
			if strings.TrimSpace(value) == "" {
				t.Errorf("%s copy for locale %s must not be blank", label, locale)
			}
		}
		if !strings.Contains(strings.ToLower(note), "publish") && locale == "en" {
			t.Errorf("English acceptance notice must explain that acceptance is not publication: %q", note)
		}
	}
}

func TestMagicLinkCopyExistsForEveryLocale(t *testing.T) {
	for _, locale := range []string{"en", "te", "hi", "kn", "ta", "ml", "unsupported"} {
		subject, opening, instructions, ignore := magicCopy(locale)
		if subject == "" || opening == "" || instructions == "" || ignore == "" {
			t.Errorf("magic-link copy for %s must be complete", locale)
		}
	}
}
