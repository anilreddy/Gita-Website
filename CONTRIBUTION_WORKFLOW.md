# Contribution and Editorial Workflow

## Purpose and boundaries

The community contribution feature creates suggestions against either (a) a currently public, rights-cleared translation or (b) a separately labelled provisional English, Hindi, or Telugu draft shown in the reader. Provisional drafts are AI-assisted and remain unverified with source-rights review pending. A suggestion is not canonical content and cannot publish itself. Community identities are stored separately from editorial identities and role assignments. The app UI/API must preserve the distinction between a contribution, editorial acceptance, and explicit publication.

## User journey

1. A visitor selects a currently public verse/translation or follows the correction link on a provisional reader draft, then starts community sign-in by email magic link or configured Google OAuth.
2. The API validates origin, rate limits the request, and issues a short-lived single-use auth flow. Email delivery uses the transactional outbox. Google OAuth uses state and PKCE.
3. The authenticated community user submits a language-specific translation suggestion and rationale through the same-origin API. Published targets use their content UUID; provisional targets use a chapter/verse reference and one of the draft languages (`en`, `hi`, `te`).
4. The API checks session, CSRF token, request origin, language/verse validity, and the selected target mode. Published targets must still pass the existing rights-cleared publication query. Provisional targets must use an allowed draft language and an existing canonical verse reference; the database independently enforces the target and verified community account. A user can view and withdraw only their own pending proposal. Duplicate open proposals are prevented by database constraints for both target modes.
5. A reviewer/editor with an active editorial identity and the required role sees the queue and reviews the suggestion. The review action records an append-only status event and an audited decision.
6. A moderation decision of **accepted** means the suggestion is suitable for a separate editorial follow-up. It does not copy text into the canonical translation, update a published revision, or expose the suggestion publicly.
7. A qualified editor separately prepares/edits a canonical content revision. Copy editing, source/license review, language/verse validation, and provenance must be complete.
8. A distinct authorized publisher explicitly publishes the canonical revision through the publication workflow. Rights approval and publication remain independent decisions.
9. The published-content reading/search APIs return only content that satisfies publication, verification, and source-rights filters. The reader has a separate, explicitly labelled local-bundle path for provisional AI-assisted drafts; those drafts are not returned by the published-content API or public comparison API. Private suggestions, notes, and audit events remain unavailable to anonymous users.

## Status vocabulary

Community suggestion status and canonical publication status are separate state machines. Do not infer `published` from `accepted`, `approved`, or a notification being sent. A suggestion may be accepted, rejected, or withdrawn without any canonical publication. Only an explicit canonical publication operation changes public content.

## Roles and separation of duties

The stored editorial roles are `writer`, `language_reviewer`, `scriptural_reviewer`, `publisher`, and `administrator`. Writing/copy editing is handled through the writer workflow; source and edition rights/verification decisions use the scriptural-reviewer authority rather than a separate source-rights role. The moderator endpoint requires an active editorial key and reviewer authorization; publication endpoints use publisher-specific role checks. Provision editorial roles through the administrative process, not community sign-up. For stronger separation, assign proposal review and final publication to different people and record the publisher/action in the audit trail.

The current language-review role is global rather than locale-scoped. If operating policy requires a reviewer to be limited to particular languages, treat this as a release blocker and add locale-scoped authorization before granting editorial access.

## Privacy and access control

- Anonymous callers must not list community submissions, editorial notes, users, audit history, auth tokens, or outbox records.
- Community sessions and CSRF tokens must not appear in logs or analytics.
- Owners can see/withdraw only their pending suggestions; IDs are not authorization.
- Editorial handlers revalidate active user/roles in the database and use transactions for mutation checks.
- Event history is append-only; notification rows are written by the database trigger, not directly by the API runtime role after migration 008.
- Origin/CORS checks are defense in depth. They do not replace session/CSRF or role checks.

## Test checklist

- Anonymous submission, queue, details, moderation, and publication attempts are rejected.
- A community account cannot call editorial endpoints or change roles.
- An owner can retrieve/withdraw only their own pending item; another user cannot infer private content.
- A stale/expired/revoked session, missing CSRF, wrong origin, invalid payload, and rate-limit excess fail closed.
- A reviewer can moderate only with an active authorized editorial key.
- Provisional suggestions can be created only for `en`, `hi`, or `te` and an existing canonical verse reference; published suggestions continue to require a currently public, rights-cleared content UUID.
- Provisional suggestion insert and subsequent moderation/withdrawal transitions preserve immutable target/content fields and append-only audit events.
- Accepted suggestion response explicitly states that nothing was published and returns `published: false`.
- Acceptance does not alter canonical text, published revision, or anonymous search results.
- A separate publisher with required rights checks can publish a prepared canonical revision; other roles cannot.
- Public read/search can see the new content only after explicit publication and required verification/provenance are complete.
- Audit events are append-only and outbox/event table direct inserts are denied to `gita_app`.

Automated API unit/handler tests cover selected boundaries. Full browser journey, live PostgreSQL trigger behavior, and production editorial role provisioning remain unverified in this audit.
