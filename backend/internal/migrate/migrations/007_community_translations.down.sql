DROP TABLE community_notification_outbox;
DROP TABLE community_translation_suggestion_events;
DROP TABLE community_translation_suggestions;
DROP TABLE community_sessions;
DROP TABLE community_rate_limit_buckets;
DROP TABLE community_oauth_states;
DROP TABLE community_magic_link_tokens;
DROP TABLE community_identities;
DROP TABLE community_users;

DROP FUNCTION prevent_community_suggestion_event_mutation();
DROP FUNCTION audit_community_translation_suggestion();
DROP FUNCTION validate_community_translation_suggestion();

DROP TYPE translation_suggestion_status;
DROP TYPE community_auth_provider;
