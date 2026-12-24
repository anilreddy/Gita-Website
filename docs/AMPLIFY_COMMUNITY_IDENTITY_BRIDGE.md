# Amplify Community identity bridge

## Scope of this change

This change adds the persistence foundation for linking a verified Amplify identity
to the existing Community UUID namespace. It does not migrate or rewrite any
Community users, suggestions, moderation events, editorial users, or audit records.

The mapping key is the exact pair `(issuer, subject)`; email is retained only as
the verified address observed when the mapping is created. Existing Community
UUIDs remain the foreign-key target for suggestions and history.

## Security contract

`Postgres.ResolveAmplifyCommunityIdentity` is an internal repository operation.
Its caller MUST first validate a server-authenticated Amplify identity and a
short-lived, signed assertion, including issuer, audience, subject, verified
email, issued-at, expiry and a unique assertion ID. The method does not verify
signatures and MUST NOT be exposed directly as an unauthenticated HTTP handler.

Assertion IDs are consumed transactionally and uniquely per issuer. A replay
returns a conflict. The assertion expiry is limited to two minutes. An existing
Community account is linked only by an exact normalized email match from a
verified assertion; disabled accounts are rejected. A subject already mapped
to a different account or an identity whose verified email changes is rejected
rather than silently relinked.

## Editorial separation

The mapping references only `community_users`. It does not grant or copy any
editorial role, create editorial users, or alter editorial API-key/session
authorization. Moderation continues to use the existing editorial identity
and database-enforced reviewer-role checks.

## Migration and rollout

- Migration 011 is additive and leaves migrations 001–010 untouched.
- Legacy Google and email magic-link routes remain enabled and unchanged.
- Existing suggestion and moderation records remain attached to their original
  Community UUIDs.
- Do not switch Community routes to Amplify until a server-side assertion
  issuer/verifier, end-to-end route integration, replay/forgery tests, and
  preview database verification have been completed.
- Do not remove legacy authentication until workflow parity is demonstrated.

## Remaining integration work

The HTTP assertion verifier and SvelteKit server-side assertion issuer are
intentionally not included in this persistence slice. The preview backend must
be used to verify migration application and database grants before rollout.
