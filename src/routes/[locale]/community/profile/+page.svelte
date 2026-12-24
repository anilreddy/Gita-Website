<script lang="ts">
  import type { PageData } from './$types';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageContainer from '$lib/components/ui/PageContainer.svelte';
  import { communityText } from '$lib/i18n/community';
  import {
    LOCALE_NATIVE_NAMES,
    SUPPORTED_LOCALES,
    type Locale,
  } from '$lib/types/locale';

  export let data: PageData;

  let displayName = data.profile?.display_name ?? '';
  let preferredLocale = (data.profile?.preferred_locale ?? data.locale) as Locale;
  let saving = false;
  let notice = '';
  let errorMessage = '';

  $: locale = data.locale as Locale;

  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !data.profileAvailable) return;

    saving = true;
    notice = '';
    errorMessage = '';
    try {
      const response = await fetch('/api/community/profile', {
        method: 'PUT',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
        },
        cache: 'no-store',
        body: JSON.stringify({ displayName, preferredLocale }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        errorMessage =
          response.status === 401
            ? communityText(locale, 'amplifyAuthRequired')
            : communityText(locale, 'amplifyProfileUnavailable');
        return;
      }

      const record =
        result && typeof result === 'object' && !Array.isArray(result)
          ? (result as { account?: { displayName?: unknown; preferredLocale?: unknown } })
          : {};
      if (
        typeof record.account?.displayName !== 'string' ||
        typeof record.account.preferredLocale !== 'string'
      ) {
        errorMessage = communityText(locale, 'amplifyProfileUnavailable');
        return;
      }

      displayName = record.account.displayName;
      preferredLocale = record.account.preferredLocale as Locale;
      notice = communityText(locale, 'profileSaved');
    } catch {
      errorMessage = communityText(locale, 'amplifyProfileUnavailable');
    } finally {
      saving = false;
    }
  }
</script>

<Seo
  title={communityText(locale, 'amplifyProfileTitle')}
  description={communityText(locale, 'amplifyProfileIntro')}
  {locale}
  path={`/${locale}/community/profile`}
/>
<svelte:head><meta name="robots" content="noindex, nofollow" /></svelte:head>
<main id="main-content" class="page-surface profile-page">
  <PageContainer narrow>
    <section class="profile-card" aria-labelledby="profile-title">
      <p class="eyebrow">{communityText(locale, 'amplifyAccountTitle')}</p>
      <h1 id="profile-title">{communityText(locale, 'amplifyProfileTitle')}</h1>
      <p class="intro">{communityText(locale, 'amplifyProfileIntro')}</p>

      {#if data.profileAvailable}
        <form class="profile-form" onsubmit={saveProfile}>
          <label for="community-profile-name">
            {communityText(locale, 'profileName')}
          </label>
          <input
            id="community-profile-name"
            type="text"
            autocomplete="nickname"
            bind:value={displayName}
            minlength="1"
            maxlength="80"
            required
          />

          <label for="community-profile-locale">
            {communityText(locale, 'locale')}
          </label>
          <select id="community-profile-locale" bind:value={preferredLocale}>
            {#each SUPPORTED_LOCALES as option (option)}
              <option value={option}>{LOCALE_NATIVE_NAMES[option]}</option>
            {/each}
          </select>

          <button class="button button--primary" type="submit" disabled={saving}>
            {communityText(locale, 'saveProfile')}
          </button>
        </form>
      {:else}
        <p class="feedback note" role="status">
          {communityText(locale, 'amplifyProfileUnavailable')}
        </p>
      {/if}

      {#if notice}
        <p class="feedback success" role="status">{notice}</p>
      {/if}
      {#if errorMessage}
        <p class="feedback error" role="alert">{errorMessage}</p>
      {/if}

      <a class="return-link" href={`/${locale}/community`}>
        {communityText(locale, 'nav')}
      </a>
    </section>
  </PageContainer>
</main>

<style>
  .profile-page {
    min-height: 65vh;
    padding-block: clamp(3rem, 10vw, 7rem);
  }
  .profile-card {
    border: 1px solid var(--border);
    border-radius: 1.4rem;
    padding: clamp(1.4rem, 4vw, 2.6rem);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .eyebrow {
    margin: 0 0 0.6rem;
    color: var(--color-bronze);
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }
  h1 {
    margin: 0;
    color: var(--ink);
    font: 500 clamp(2rem, 5vw, 3.3rem)/1.12 var(--font-display), Georgia, serif;
  }
  .intro {
    max-width: 42rem;
    color: var(--ink-muted);
    line-height: 1.75;
  }
  .profile-form {
    display: grid;
    max-width: 34rem;
    gap: 0.65rem;
    margin-top: 1.5rem;
  }
  .profile-form label {
    margin-top: 0.45rem;
    color: var(--ink);
    font-size: 0.86rem;
    font-weight: 700;
  }
  .profile-form input,
  .profile-form select {
    width: 100%;
    min-height: 2.9rem;
    border: 1px solid var(--border-strong, var(--border));
    border-radius: 0.7rem;
    padding: 0.65rem 0.8rem;
    color: var(--ink);
    background: var(--surface);
    font: inherit;
  }
  .button {
    display: inline-flex;
    width: fit-content;
    min-height: 2.9rem;
    align-items: center;
    justify-content: center;
    margin-top: 0.6rem;
    border: 0;
    border-radius: 999px;
    padding: 0.65rem 1.05rem;
    color: var(--button-foreground);
    background: var(--color-gold);
    font-size: 0.86rem;
    font-weight: 750;
    cursor: pointer;
  }
  .button:disabled {
    cursor: wait;
    opacity: 0.6;
  }
  .feedback {
    margin: 1rem 0 0;
    border-radius: 0.75rem;
    padding: 0.7rem 0.85rem;
    font-size: 0.85rem;
    line-height: 1.6;
  }
  .feedback.note {
    color: var(--ink-muted);
    background: var(--surface-highlight);
  }
  .feedback.error {
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .feedback.success {
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .return-link {
    display: block;
    width: fit-content;
    margin-top: 1.4rem;
    color: var(--color-bronze);
    font-size: 0.86rem;
    font-weight: 700;
  }
</style>
