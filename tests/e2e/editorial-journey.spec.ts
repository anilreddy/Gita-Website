import { expect, test } from '@playwright/test';

/**
 * Contributor -> reviewer -> publisher journey.
 *
 * SKIPPED: this journey cannot run locally. It needs all of the following,
 * none of which exists in this repo's Playwright environment:
 * - a running backend with a Postgres database (the publish decision and
 *   separation-of-duties rules live in database workflow rules enforced by
 *   repository.PublishEditorialDraft, not in the frontend);
 * - seeded editorial accounts with distinct writer, language_reviewer /
 *   scriptural_reviewer, and publisher roles, plus a community account;
 * - a way to complete community sign-in (magic-link email) and to obtain
 *   editorial API keys for the desk sign-in form.
 *
 * What IS proven without that backend (and runs in CI):
 * - tests/e2e/site.spec.ts: editorial desks fail closed without a
 *   configured session, and the community page requires sign-in to
 *   contribute.
 * - src/lib/server/publish-gate.test.ts: the frontend only ever surfaces
 *   content whose chapter, verse, and locale exactly match the request;
 *   mismatched (draft) payloads fail closed to null.
 * - backend/internal/httpapi/community_handlers_test.go:
 *   TestEditorialModerationQueueRejectsNonReviewerRoles proves writers and
 *   publishers get 403 on the moderation queue and moderation endpoints,
 *   and TestAcceptingCommunitySuggestionDoesNotPublishCanonicalContent
 *   proves accepting a suggestion publishes nothing.
 *
 * To run this spec: start the backend against a seeded database, set
 * EDITORIAL_SESSION_SECRET and API_INTERNAL_URL for the web server, remove
 * the `.skip` below, and provide the seeded credentials via environment
 * variables instead of hard-coding them. Until then it must stay skipped:
 * a test that pretends to walk the journey without those services would
 * pass while proving nothing.
 */
test.describe.skip('contributor -> reviewer -> publisher journey', () => {
  test('a contributor suggestion is reviewed, published, and then publicly visible', async ({
    page,
  }) => {
    // 1. Contributor: sign in on /en/community (magic link) and submit a
    //    suggestion against the published translation of 2:47. Assert the
    //    suggestion appears in the contributor's own list with status
    //    "pending", and that the public verse page is unchanged.
    // 2. Reviewer: sign in to /en/editorial/community-suggestions with a
    //    language_reviewer API key, accept the suggestion with a review
    //    note. Assert the acceptance response states nothing was
    //    published, and that the draft is still not on the public verse
    //    page.
    // 3. Publisher: as a separate publisher account, publish the reviewed
    //    draft from the editorial desk. Assert the publish response
    //    reports status "published".
    // 4. Public: open /en/gita/chapter-2/verse-47 with no session and
    //    assert the published content is now visible.
    await page.goto('/en/community');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('a writer cannot moderate and a reviewer cannot publish', async ({ page }) => {
    // Negative RBAC matrix, end to end:
    // - sign in to the moderation queue as a writer -> 403 / desk refuses.
    // - sign in as a language_reviewer and attempt the publish action ->
    //   403; the draft stays unpublished.
    // - sign in as a publisher and attempt to moderate a suggestion ->
    //   403.
    // The HTTP-level half of this matrix is already covered without a
    // database by TestEditorialModerationQueueRejectsNonReviewerRoles in
    // backend/internal/httpapi/community_handlers_test.go.
    await page.goto('/en/editorial/community-suggestions');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('a draft is never visible on the public verse page before publication', async ({
    page,
  }) => {
    // Submit a suggestion / draft for an unpublished verse, then open the
    // public verse page unauthenticated and assert the draft text does not
    // appear and the page shows only its provisional/reviewed state.
    await page.goto('/en/gita/chapter-2/verse-47');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
