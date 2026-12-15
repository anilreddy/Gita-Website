package community

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type notificationWorkerTestStore struct {
	items     []content.CommunityNotification
	claims    int
	retried   []string
	completed []string
	cancel    context.CancelFunc
}

func (store *notificationWorkerTestStore) ClaimCommunityNotifications(_ context.Context, _ int) ([]content.CommunityNotification, error) {
	store.claims++
	if store.claims == 1 {
		return store.items, nil
	}
	return nil, nil
}

func (store *notificationWorkerTestStore) CompleteCommunityNotification(_ context.Context, id string) error {
	store.completed = append(store.completed, id)
	store.cancel()
	return nil
}

func (store *notificationWorkerTestStore) RetryCommunityNotification(_ context.Context, id string) error {
	store.retried = append(store.retried, id)
	store.cancel()
	return nil
}

type notificationWorkerTestMailer struct {
	err   error
	calls int
	item  content.CommunityNotification
	link  string
}

func (*notificationWorkerTestMailer) SendMagicLink(context.Context, string, string, string) error {
	return nil
}

func (mailer *notificationWorkerTestMailer) SendSuggestionUpdate(_ context.Context, item content.CommunityNotification, link string) error {
	mailer.calls++
	mailer.item = item
	mailer.link = link
	return mailer.err
}

func TestNotificationWorkerRetriesFailureWithoutLoggingRecipientOrMessage(t *testing.T) {
	const notificationID = "notification-test-1"
	store := &notificationWorkerTestStore{
		items: []content.CommunityNotification{{
			ID: notificationID, Email: "private-reader@example.org", DisplayName: "Private Reader",
			PreferredLocale: "te", Chapter: 2, Verse: 47, Language: "te",
			Status: content.SuggestionAccepted,
		}},
	}
	mailer := &notificationWorkerTestMailer{err: errors.New("synthetic SMTP sink failure")}
	var logs bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logs, nil))
	ctx, cancel := context.WithCancel(context.Background())
	store.cancel = cancel
	done := make(chan struct{})
	go func() {
		RunNotificationWorker(ctx, store, mailer, "https://gita.example", logger)
		close(done)
	}()

	select {
	case <-done:
	case <-time.After(2 * time.Second):
		cancel()
		t.Fatal("notification worker did not stop after scheduling a retry")
	}
	cancel()
	if mailer.calls != 1 || mailer.item.ID != notificationID || mailer.link != "https://gita.example/te/community" {
		t.Fatalf("notification delivery attempts=%d item=%q link=%q", mailer.calls, mailer.item.ID, mailer.link)
	}
	if len(store.retried) != 1 || store.retried[0] != notificationID || len(store.completed) != 0 {
		t.Fatalf("failed delivery must be retried, not completed: retried=%v completed=%v", store.retried, store.completed)
	}
	if strings.Contains(logs.String(), "private-reader@example.org") || strings.Contains(logs.String(), "Private Reader") || strings.Contains(logs.String(), "synthetic SMTP sink failure") {
		t.Fatal("notification logs must not contain the recipient, display name, or SMTP response")
	}
}
