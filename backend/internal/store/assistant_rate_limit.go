package store

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"time"
)

var assistantRateLimitFingerprint = regexp.MustCompile(`^[a-f0-9]{64}$`)

// AllowAssistantAction stores only HMAC fingerprints and short-lived counters.
// Expired buckets are removed on each assistant request; message content is
// never accepted by this method or written to PostgreSQL.
func (p *Postgres) AllowAssistantAction(ctx context.Context, scope, identifierHash string, maximum int, window time.Duration) (bool, error) {
	if (scope != "assistant_ip" && scope != "assistant_session") ||
		!assistantRateLimitFingerprint.MatchString(identifierHash) || maximum < 1 || maximum > 1000 ||
		window < time.Second || window > 24*time.Hour {
		return false, errors.New("assistant rate-limit parameters are invalid")
	}
	if _, err := p.pool.Exec(ctx, `DELETE FROM assistant_rate_limit_buckets WHERE expires_at <= now()`); err != nil {
		return false, fmt.Errorf("prune expired assistant rate-limit buckets: %w", err)
	}
	var allowed bool
	err := p.pool.QueryRow(ctx, `
		INSERT INTO assistant_rate_limit_buckets(scope, identifier_hmac, window_started_at, request_count, expires_at)
		VALUES ($1, $2, now(), 1, now() + interval '24 hours')
		ON CONFLICT (scope, identifier_hmac) DO UPDATE SET
			window_started_at = CASE
				WHEN assistant_rate_limit_buckets.window_started_at <= now() - make_interval(secs => $4::double precision)
				THEN now() ELSE assistant_rate_limit_buckets.window_started_at END,
			request_count = CASE
				WHEN assistant_rate_limit_buckets.window_started_at <= now() - make_interval(secs => $4::double precision)
				THEN 1 ELSE assistant_rate_limit_buckets.request_count + 1 END,
			expires_at = now() + interval '24 hours',
			updated_at = now()
		RETURNING request_count <= $3`, scope, identifierHash, maximum, window.Seconds()).Scan(&allowed)
	if err != nil {
		return false, fmt.Errorf("apply assistant rate limit: %w", err)
	}
	return allowed, nil
}
