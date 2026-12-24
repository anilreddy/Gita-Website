-- Amplify identities are mapped to the existing Community UUID namespace.
-- Existing users, suggestions, moderation events and audit history are untouched.
CREATE TABLE community_external_identities (
  identity_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer TEXT NOT NULL CHECK (length(trim(issuer)) BETWEEN 1 AND 512),
  subject TEXT NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 512),
  user_id UUID NOT NULL REFERENCES community_users(user_id) ON DELETE RESTRICT,
  email_at_link TEXT NOT NULL CHECK (email_at_link = lower(trim(email_at_link))),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_authenticated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject),
  UNIQUE (user_id, issuer)
);
CREATE INDEX community_external_identities_user_idx
  ON community_external_identities(user_id);

-- Short-lived assertion identifiers prevent a signed server assertion being replayed.
CREATE TABLE community_identity_assertion_replays (
  issuer TEXT NOT NULL,
  assertion_id TEXT NOT NULL CHECK (length(assertion_id) BETWEEN 16 AND 128),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (issuer, assertion_id)
);
CREATE INDEX community_identity_assertion_replays_expiry_idx
  ON community_identity_assertion_replays(expires_at);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gita_app') THEN
    GRANT SELECT, INSERT, UPDATE ON community_external_identities TO gita_app;
    GRANT SELECT, INSERT ON community_identity_assertion_replays TO gita_app;
    GRANT DELETE ON community_identity_assertion_replays TO gita_app;
  END IF;
END;
$$;
