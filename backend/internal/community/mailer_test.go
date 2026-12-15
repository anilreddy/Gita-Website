package community

import (
	"bufio"
	"context"
	"io"
	"net"
	"strings"
	"testing"
	"time"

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

func TestSMTPMailerRefusesPlaintextWhenSTARTTLSIsUnavailable(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("start local SMTP test server: %v", err)
	}
	defer listener.Close()

	commands := make(chan string, 8)
	serverDone := make(chan error, 1)
	go func() {
		connection, err := listener.Accept()
		if err != nil {
			serverDone <- err
			return
		}
		defer connection.Close()
		if _, err := io.WriteString(connection, "220 smtp.test ESMTP\r\n"); err != nil {
			serverDone <- err
			return
		}
		scanner := bufio.NewScanner(connection)
		for scanner.Scan() {
			command := scanner.Text()
			commands <- command
			switch {
			case strings.HasPrefix(strings.ToUpper(command), "EHLO "):
				if _, err := io.WriteString(connection, "250-smtp.test\r\n250 SIZE 4096\r\n"); err != nil {
					serverDone <- err
					return
				}
			case strings.HasPrefix(strings.ToUpper(command), "HELO "):
				if _, err := io.WriteString(connection, "250 smtp.test\r\n"); err != nil {
					serverDone <- err
					return
				}
			case strings.EqualFold(command, "QUIT"):
				_, err := io.WriteString(connection, "221 closing connection\r\n")
				serverDone <- err
				return
			default:
				_, _ = io.WriteString(connection, "502 command not expected\r\n")
			}
		}
		serverDone <- scanner.Err()
	}()

	port := listener.Addr().(*net.TCPAddr).Port
	mailer, err := NewSMTPMailer(SMTPConfig{
		Host: "127.0.0.1", Port: port, Username: "test-user", Password: "test-password",
		From: "GITA <noreply@example.org>",
	})
	if err != nil {
		t.Fatalf("create SMTP test client: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	err = mailer.SendMagicLink(ctx, "reader@example.org", "en", "https://gita.example/en/community/verify#test-token")
	if err == nil || !strings.Contains(err.Error(), "does not offer STARTTLS") {
		t.Fatalf("SMTP send error = %v, want a STARTTLS-required error", err)
	}

	select {
	case serverErr := <-serverDone:
		if serverErr != nil {
			t.Fatalf("local SMTP test server: %v", serverErr)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("SMTP client did not close the connection after rejecting plaintext transport")
	}
	for len(commands) > 0 {
		command := <-commands
		upper := strings.ToUpper(command)
		if strings.HasPrefix(upper, "AUTH ") || strings.HasPrefix(upper, "MAIL FROM:") ||
			strings.HasPrefix(upper, "RCPT TO:") || strings.EqualFold(upper, "DATA") {
			t.Fatalf("SMTP client sent %q before establishing TLS", command)
		}
	}
}
