<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import type { Locale } from '$lib/types/locale';
  import { localizePath } from '$lib/types/locale';
  import { communityText } from '$lib/i18n/community';
  import PageContainer from '$lib/components/ui/PageContainer.svelte';
  import Seo from '$lib/components/layout/Seo.svelte';

  export let data: PageData;
  let token = '';
  let busy = false;
  let complete = false;
  let errorMessage = '';
  $: locale = data.locale as Locale;

  onMount(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    token = fragment.get('token') ?? '';
    // The capability stays in memory only; fragments are not sent in requests,
    // but clearing it also prevents accidental copy/paste or later referrer use.
    if (window.location.hash)
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname,
      );
  });

  async function finishSignIn() {
    if (!token || busy) return;
    busy = true;
    errorMessage = '';
    try {
      const response = await fetch('/api/v1/community/auth/email/verify', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500) token = '';
        errorMessage =
          response.status >= 500
            ? communityText(locale, 'providerUnavailable')
            : communityText(locale, 'invalidLink');
        return;
      }
      token = '';
      complete = true;
      await goto(localizePath(locale, '/community?auth=success'), {
        replaceState: true,
      });
    } catch {
      errorMessage = communityText(locale, 'providerUnavailable');
    } finally {
      busy = false;
    }
  }
</script>

<Seo
  title={communityText(locale, 'magicTitle')}
  description={communityText(locale, 'magicIntro')}
  {locale}
  path={`/${locale}/community/verify`}
/>
<svelte:head><meta name="robots" content="noindex, nofollow" /></svelte:head>
<main id="main-content" class="page-surface verify-page">
  <PageContainer narrow>
    <section class="verify-card" aria-labelledby="verify-title">
      <p class="eyebrow">{communityText(locale, 'signInTitle')}</p>
      <h1 id="verify-title">{communityText(locale, 'magicTitle')}</h1>
      <p>{communityText(locale, 'magicIntro')}</p>
      {#if errorMessage}<p class="feedback error" role="alert">
          {errorMessage}
        </p>{/if}
      {#if complete}<p class="feedback success" role="status">
          {communityText(locale, 'verified')}
        </p>{/if}
      {#if !complete}
        <button
          class="button button--primary"
          type="button"
          onclick={finishSignIn}
          disabled={busy || !token}
        >
          {busy
            ? communityText(locale, 'verifying')
            : communityText(locale, 'finishSignIn')}
        </button>
        {#if !token && !busy && !errorMessage}<p
            class="feedback note"
            role="status"
          >
            {communityText(locale, 'invalidLink')}
          </p>{/if}
      {/if}
      <a class="return-link" href={localizePath(locale, '/community')}>
        {communityText(locale, 'nav')}
      </a>
    </section>
  </PageContainer>
</main>

<style>
  .verify-page {
    min-height: 65vh;
    padding-block: clamp(3rem, 10vw, 7rem);
  }
  .verify-card {
    border: 1px solid var(--border);
    border-radius: 1.4rem;
    padding: clamp(1.4rem, 4vw, 2.6rem);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .verify-card .eyebrow {
    margin: 0 0 0.6rem;
  }
  h1 {
    margin: 0;
    color: var(--ink);
    font:
      500 clamp(2rem, 5vw, 3.3rem)/1.12 var(--font-display),
      Georgia,
      serif;
  }
  .verify-card > p:not(.eyebrow):not(.feedback) {
    max-width: 42rem;
    color: var(--ink-muted);
    line-height: 1.75;
  }
  .button {
    display: inline-flex;
    min-height: 2.9rem;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 999px;
    padding: 0.65rem 1.05rem;
    color: var(--button-foreground);
    background: var(--color-gold);
    font-size: 0.86rem;
    font-weight: 700;
    cursor: pointer;
  }
  .button:disabled {
    cursor: wait;
    opacity: 0.6;
  }
  .feedback {
    margin: 1rem 0;
    border-radius: 0.75rem;
    padding: 0.7rem 0.85rem;
    font-size: 0.85rem;
    line-height: 1.6;
  }
  .feedback.error {
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .feedback.success {
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .feedback.note {
    color: var(--ink-muted);
    background: var(--surface-highlight, rgba(230, 217, 193, 0.38));
  }
  .return-link {
    display: block;
    width: fit-content;
    margin-top: 1.3rem;
    color: var(--color-bronze);
    font-size: 0.86rem;
    font-weight: 700;
  }
</style>
