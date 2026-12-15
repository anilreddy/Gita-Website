<script lang="ts">
  import type { PageData } from './$types';
  import {
    SUPPORTED_LOCALES,
    LOCALE_NATIVE_NAMES,
    localizePath,
  } from '$lib/types/locale';
  import type { Locale } from '$lib/types/locale';
  import { communityText } from '$lib/i18n/community';
  import Seo from '$lib/components/layout/Seo.svelte';

  export let data: PageData;
  $: locale = data.locale as Locale;
  $: queue = data.queue;
</script>

<Seo
  title="Community translation suggestions · GITA editorial"
  description="Private editorial moderation queue for community translation suggestions."
  {locale}
  path={`/${locale}/editorial/community-suggestions`}
/>
<svelte:head><meta name="robots" content="noindex, nofollow" /></svelte:head>
<main id="main-content" class="page-surface moderation-page">
  <div class="page-width">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <a href={localizePath(locale, '/editorial/translations')}>
        Editorial
      </a><span aria-hidden="true">/</span><span>Community suggestions</span>
    </nav>
    <header class="page-heading">
      <p class="eyebrow">Private editorial desk</p>
      <h1>Community translation suggestions</h1>
      <p>
        Review proposals from verified community contributors. A decision here
        does not change canonical translations, approve source rights, or
        publish content.
      </p>
    </header>

    {#if !data.sessionConfigured}
      <section class="notice warning">
        <h2>Editorial access is not configured</h2>
        <p>
          Set a strong server-side <code>EDITORIAL_SESSION_SECRET</code> before enabling
          this private desk. Editorial API keys are never rendered into the page.
        </p>
      </section>
    {:else if !data.authenticated}
      <section class="login-card" aria-labelledby="login-title">
        <h2 id="login-title">Sign in with an editorial API key</h2>
        <p>
          This private queue uses the existing editorial authentication system.
          Community accounts do not have editorial roles.
        </p>
        {#if data.loadError}<p class="error" role="alert">
            {data.loadError}
          </p>{/if}
        <form method="POST" action="?/login">
          <label for="editorial-token">Editorial API key</label>
          <input
            id="editorial-token"
            type="password"
            name="token"
            minlength="32"
            maxlength="512"
            autocomplete="current-password"
            required
          />
          <button type="submit">Sign in</button>
        </form>
      </section>
    {:else}
      <section class="identity-bar" aria-label="Editorial identity">
        <div>
          <strong>{data.identity?.displayName}</strong><span>
            {data.identity?.email}
          </span><small>Roles: {data.identity?.roles.join(', ')}</small>
        </div>
        <form method="POST" action="?/logout">
          <button class="quiet-button" type="submit">Sign out</button>
        </form>
      </section>
      <section class="queue-panel" aria-labelledby="queue-title">
        <div class="queue-header">
          <div>
            <p class="eyebrow">Moderation queue</p>
            <h2 id="queue-title">
              {data.status === 'pending'
                ? 'Pending suggestions'
                : data.status.replace('_', ' ')}
            </h2>
          </div>
          <a href={localizePath(locale, '/editorial/translations')}>
            Translation intake desk
          </a>
        </div>
        <form class="filters" method="GET">
          <label>
            Status
            <select name="status" value={data.status}>
              <option value="pending">Pending</option>
              <option value="in_review">In review</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
            </select>
          </label>
          <label>
            Language
            <select name="language" value={data.language}>
              <option value="">All languages</option>
              {#each SUPPORTED_LOCALES as option}<option value={option}>
                  {LOCALE_NATIVE_NAMES[option]}
                </option>{/each}
            </select>
          </label>
          <button type="submit">Filter</button>
        </form>
        {#if data.loadError}<p class="error" role="alert">
            {data.loadError}
          </p>{/if}
        {#if queue && queue.items.length > 0}
          <div class="queue-list">
            {#each queue.items as item (item.id)}
              <article class="suggestion-card">
                <div class="suggestion-header">
                  <div>
                    <p class="eyebrow">
                      {LOCALE_NATIVE_NAMES[item.language as Locale] ??
                        item.language} · {item.chapter}:{item.verse}
                    </p>
                    <h3>
                      Suggestion by {item.contributorName ||
                        'Community contributor'}
                    </h3>
                  </div>
                  <span class={`status status--${item.status}`}>
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
                <div class="suggestion-copy">
                  <h4>Proposed translation</h4>
                  <p lang={item.language}>{item.suggestedText}</p>
                  <h4>Contributor rationale</h4>
                  <p>{item.rationale}</p>
                </div>
                <dl class="metadata">
                  <div>
                    <dt>Public translation target</dt>
                    <dd><code>{item.baseContentId}</code></dd>
                  </div>
                  <div>
                    <dt>Submitted</dt>
                    <dd>
                      <time datetime={item.createdAt}>
                        {new Date(item.createdAt).toLocaleString(locale)}
                      </time>
                    </dd>
                  </div>
                </dl>
                {#if item.decisionNote}<p class="review-note">
                    <strong>Previous decision note:</strong>
                    {item.decisionNote}
                  </p>{/if}
                {#if item.status === 'pending' || item.status === 'in_review'}
                  <form class="decision-form" method="POST" action="?/moderate">
                    <input type="hidden" name="suggestionId" value={item.id} />
                    <label>
                      Editorial note <textarea
                        name="note"
                        minlength="3"
                        maxlength="1000"
                        rows="2"
                        required
                        placeholder="Record the review basis or next step"
                      ></textarea>
                    </label>
                    <div class="decision-actions">
                      {#if item.status === 'pending'}<button
                          name="decision"
                          value="in_review"
                          type="submit"
                          class="secondary-button"
                        >
                          Move to review
                        </button>{/if}
                      <button
                        name="decision"
                        value="accepted"
                        type="submit"
                        class="accept-button"
                      >
                        Accept for follow-up
                      </button>
                      <button
                        name="decision"
                        value="rejected"
                        type="submit"
                        class="reject-button"
                      >
                        Decline
                      </button>
                    </div>
                  </form>
                {/if}
              </article>
            {/each}
          </div>
        {:else if !data.loadError}
          <p class="empty">No suggestions in this queue.</p>
        {/if}
      </section>
      <aside class="governance-note">
        <strong>Governance boundary:</strong>
        {communityText(locale, 'moderationNote')} Pending or rejected source-rights
        material remains unavailable to public comparison.
      </aside>
    {/if}
  </div>
</main>

<style>
  .moderation-page {
    min-height: 70vh;
    padding: 1rem 0 5rem;
  }
  .breadcrumbs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
    padding: 0.2rem 0 1.3rem;
    color: var(--ink-muted);
    font-size: 0.82rem;
  }
  .breadcrumbs a {
    color: var(--color-bronze);
  }
  .page-heading {
    max-width: 58rem;
    margin-bottom: 2rem;
  }
  .eyebrow {
    margin: 0 0 0.5rem;
    color: var(--color-bronze);
    font-size: 0.72rem;
    font-weight: 750;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  h1 {
    margin: 0;
    color: var(--ink);
    font:
      500 clamp(2.1rem, 5vw, 3.6rem)/1.1 var(--font-display),
      Georgia,
      serif;
    letter-spacing: -0.04em;
  }
  .page-heading > p:not(.eyebrow) {
    max-width: 50rem;
    color: var(--ink-muted);
    line-height: 1.75;
  }
  .notice,
  .login-card,
  .queue-panel {
    border: 1px solid var(--border);
    border-radius: 1rem;
    padding: clamp(1rem, 3vw, 1.8rem);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .notice h2,
  .login-card h2,
  .queue-panel h2 {
    margin: 0;
    font:
      500 1.6rem/1.2 var(--font-display),
      Georgia,
      serif;
  }
  .notice p,
  .login-card p {
    color: var(--ink-muted);
    line-height: 1.7;
  }
  .login-card {
    max-width: 40rem;
  }
  .login-card form {
    display: grid;
    gap: 0.65rem;
    margin-top: 1rem;
  }
  .login-card label,
  .filters label,
  .decision-form label {
    display: grid;
    gap: 0.4rem;
    font-size: 0.82rem;
    font-weight: 700;
  }
  input,
  select,
  textarea {
    width: 100%;
    min-height: 2.8rem;
    border: 1px solid var(--border);
    border-radius: 0.7rem;
    padding: 0.6rem 0.75rem;
    color: var(--ink);
    background: var(--surface-parchment);
    font: inherit;
  }
  textarea {
    resize: vertical;
    line-height: 1.6;
  }
  button {
    min-height: 2.75rem;
    border: 0;
    border-radius: 999px;
    padding: 0.55rem 0.95rem;
    color: var(--button-foreground);
    background: var(--color-gold);
    font-weight: 700;
    cursor: pointer;
  }
  .error {
    border-radius: 0.6rem;
    padding: 0.7rem 0.8rem;
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .identity-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    padding: 0.8rem 1rem;
    background: var(--surface-raised);
  }
  .identity-bar > div {
    display: grid;
    gap: 0.1rem;
  }
  .identity-bar span,
  .identity-bar small {
    color: var(--ink-muted);
    font-size: 0.78rem;
    overflow-wrap: anywhere;
  }
  .identity-bar form {
    margin: 0;
  }
  .quiet-button,
  .secondary-button {
    border: 1px solid var(--border);
    color: var(--ink);
    background: transparent;
  }
  .queue-header {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    justify-content: space-between;
    gap: 0.8rem;
  }
  .queue-header a {
    color: var(--color-bronze);
    font-size: 0.83rem;
    font-weight: 700;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.7rem;
    margin: 1.2rem 0;
  }
  .filters label {
    min-width: 10rem;
  }
  .queue-list {
    display: grid;
    gap: 0.85rem;
  }
  .suggestion-card {
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    padding: 1rem;
    background: var(--surface-parchment);
  }
  .suggestion-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.7rem;
  }
  .suggestion-header .eyebrow {
    margin-bottom: 0.3rem;
  }
  h3 {
    margin: 0;
    color: var(--ink);
    font:
      500 1.25rem/1.25 var(--font-display),
      Georgia,
      serif;
  }
  .status {
    border-radius: 999px;
    padding: 0.25rem 0.65rem;
    color: var(--ink-muted);
    background: var(--surface-highlight, rgba(230, 217, 193, 0.5));
    font-size: 0.7rem;
    font-weight: 750;
    text-transform: capitalize;
  }
  .status--accepted {
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .status--rejected {
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .suggestion-copy {
    margin-top: 0.9rem;
    border-top: 1px solid var(--border);
    padding-top: 0.8rem;
  }
  h4 {
    margin: 0.6rem 0 0.2rem;
    color: var(--ink-muted);
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .suggestion-copy p {
    margin: 0.2rem 0 0.8rem;
    font-size: 0.9rem;
    line-height: 1.75;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .metadata {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    margin: 0.8rem 0;
    color: var(--ink-muted);
    font-size: 0.74rem;
  }
  .metadata div {
    display: grid;
    gap: 0.2rem;
  }
  .metadata dt {
    font-weight: 750;
  }
  .metadata dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .review-note {
    border-left: 3px solid var(--color-gold);
    padding-left: 0.75rem;
    color: var(--ink-muted);
    font-size: 0.8rem;
  }
  .decision-form {
    display: grid;
    gap: 0.65rem;
    margin-top: 1rem;
    border-top: 1px solid var(--border);
    padding-top: 0.9rem;
  }
  .decision-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.55rem;
  }
  .decision-actions .accept-button {
    color: #fff;
    background: #347850;
  }
  .decision-actions .reject-button {
    color: #fff;
    background: #9b3e3e;
  }
  .decision-actions .secondary-button {
    color: var(--ink);
    background: transparent;
  }
  .empty {
    border: 1px dashed var(--border);
    border-radius: 0.75rem;
    padding: 1rem;
    color: var(--ink-muted);
  }
  .governance-note {
    margin-top: 1rem;
    border: 1px solid rgba(159, 118, 55, 0.22);
    border-radius: 0.9rem;
    padding: 0.9rem 1rem;
    color: var(--ink-muted);
    background: rgba(230, 217, 193, 0.38);
    font-size: 0.82rem;
    line-height: 1.7;
  }
  @media (max-width: 600px) {
    .identity-bar {
      align-items: flex-start;
    }
    .filters {
      align-items: stretch;
      flex-direction: column;
    }
    .filters label {
      min-width: 0;
    }
    .filters button {
      align-self: flex-start;
    }
  }
</style>
