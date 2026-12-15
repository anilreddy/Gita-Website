package community

import (
	"context"
	"log/slog"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type notificationStore interface {
	ClaimCommunityNotifications(context.Context, int) ([]content.CommunityNotification, error)
	CompleteCommunityNotification(context.Context, string) error
	RetryCommunityNotification(context.Context, string) error
}

// RunNotificationWorker dispatches editorial status mail from a database-backed
// outbox. Delivery is retried with backoff; log entries contain no addresses or
// message bodies.
func RunNotificationWorker(ctx context.Context, repository notificationStore, mailer Mailer, siteURL string, logger *slog.Logger) {
	if logger == nil {
		logger = slog.Default()
	}
	siteURL = PublicOrigin(siteURL)
	if siteURL == "" {
		logger.Error("community notification worker disabled: PUBLIC_SITE_URL must be a valid origin")
		return
	}
	ticker := time.NewTicker(10 * time.Second)
	defer ticker.Stop()
	for {
		if ctx.Err() != nil {
			return
		}
		items, err := repository.ClaimCommunityNotifications(ctx, 10)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			logger.Warn("community notification batch could not be claimed")
		} else if len(items) > 0 {
			for _, item := range items {
				if ctx.Err() != nil {
					return
				}
				deliveryCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
				link := siteURL + "/" + item.PreferredLocale + "/community"
				err := mailer.SendSuggestionUpdate(deliveryCtx, item, link)
				cancel()
				if err != nil {
					if retryErr := repository.RetryCommunityNotification(ctx, item.ID); retryErr != nil {
						logger.Warn("community notification retry could not be scheduled", "notification_id", item.ID)
					} else {
						logger.Warn("community notification delivery failed", "notification_id", item.ID)
					}
					continue
				}
				if err := repository.CompleteCommunityNotification(ctx, item.ID); err != nil {
					logger.Warn("community notification delivery receipt could not be recorded", "notification_id", item.ID)
				}
			}
			continue
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
