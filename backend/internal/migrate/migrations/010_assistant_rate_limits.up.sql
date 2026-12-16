-- Anonymous assistant quotas retain only HMAC fingerprints and short-lived
-- counters. Chat text, prompts, and provider responses are never persisted.
CREATE TABLE assistant_rate_limit_buckets (
  scope TEXT NOT NULL CHECK (scope IN ('assistant_ip', 'assistant_session')),
  identifier_hmac CHAR(64) NOT NULL CHECK (identifier_hmac ~ '^[a-f0-9]{64}$'),
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, identifier_hmac)
);
CREATE INDEX assistant_rate_limit_expiry_idx ON assistant_rate_limit_buckets(expires_at);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    GRANT SELECT (scope, identifier_hmac, window_started_at, request_count, expires_at),
      INSERT, DELETE ON assistant_rate_limit_buckets TO gita_app;
    GRANT UPDATE (window_started_at, request_count, expires_at, updated_at)
      ON assistant_rate_limit_buckets TO gita_app;
  END IF;
END;
$$;
