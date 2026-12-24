<script lang="ts">
  import { goto } from '$app/navigation';
  import type { PageData } from './$types';
  import Seo from '$lib/components/layout/Seo.svelte';
  import PageHero from '$lib/components/layout/PageHero.svelte';
  import PageContainer from '$lib/components/ui/PageContainer.svelte';
  import { communityText } from '$lib/i18n/community';
  import AmplifyCommunityAccount from '$lib/components/community/AmplifyCommunityAccount.svelte';
  import {
    LOCALE_NATIVE_NAMES,
    SUPPORTED_LOCALES,
    localizePath,
    type Locale,
  } from '$lib/types/locale';
  import type {
    CommunitySuggestion,
    CommunityUser,
    PublicComparison,
    PublicTranslation,
  } from './+page.server';

  export let data: PageData;

  let chapter = data.initialChapter;
  let verse = data.initialVerse;
  let comparison: PublicComparison | null = data.comparison;
  let comparisonLoading = false;
  let comparisonError = data.comparisonFailed
    ? communityText(data.locale, 'compareError')
    : '';
  let notPublic = data.comparisonNotPublic;
  let user: CommunityUser | null = data.user;
  let suggestions: CommunitySuggestion[] = data.suggestions;
  let selectedBase: PublicTranslation | null = null;
  let suggestedText = '';
  let rationale = '';
  let email = '';
  let emailNotice = '';
  let emailError = '';
  let actionNotice = '';
  let actionError = '';
  let profileName = data.user?.displayName ?? '';
  let profileLocale: Locale = data.user?.preferredLocale ?? data.locale;
  let submitting = false;
  let bridgeAttempted = false;

  $: locale = data.locale as Locale;
  $: authConfig = data.authConfig;
  $: if (
    data.authResult === 'success' &&
    !data.amplifyBridgeRequired &&
    !data.amplifyBridgeUnavailable
  ) actionNotice = communityText(locale, 'verified');
  $: if (data.authResult === 'error' && !data.amplifyBridgeUnavailable)
    actionError = communityText(locale, 'providerUnavailable');
  $: if (data.amplifyBridgeUnavailable)
    actionError = communityText(locale, 'amplifyBridgeUnavailable');
  $: if (
    data.amplifyBridgeRequired &&
    !bridgeAttempted &&
    typeof window !== 'undefined'
  ) {
    bridgeAttempted = true;
    void bridgeAmplifyIdentity();
  }
  $: if (data.authResult === 'required')
    actionError = communityText(locale, 'amplifyAuthRequired');

  function csrfToken(): string {
    if (typeof document === 'undefined') return '';
    const entry = document.cookie
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith('gita_community_csrf='));
    return entry
      ? decodeURIComponent(entry.slice('gita_community_csrf='.length))
      : '';
  }

  async function responseJSON(
    response: Response,
  ): Promise<Record<string, unknown>> {
    const value: unknown = await response.json().catch(() => null);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }

  function responseMessage(
    value: Record<string, unknown>,
    fallback: string,
  ): string {
    const error = value.error;
    if (error && typeof error === 'object' && !Array.isArray(error)) {
      const message = (error as Record<string, unknown>).message;
      if (typeof message === 'string' && message.trim()) return message;
    }
    return fallback;
  }

  async function loadSuggestions() {
    if (!user) return;
    try {
      const response = await fetch('/api/v1/community/suggestions', {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      const body = await responseJSON(response);
      const items = body.items;
      suggestions =
        response.ok && Array.isArray(items)
          ? (items as CommunitySuggestion[])
          : [];
    } catch {
      suggestions = [];
    }
  }

  async function bridgeAmplifyIdentity() {
    submitting = true;
    actionNotice = communityText(locale, 'amplifyBridgePending');
    actionError = '';
    try {
      const response = await fetch('/api/community/session/amplify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'x-community-locale': locale },
        cache: 'no-store',
      });
      const body = await responseJSON(response);
      const linkedUser = body.user as CommunityUser | undefined;
      if (!response.ok || !linkedUser?.id || !linkedUser.email) {
        const error = body.error;
        const code =
          error && typeof error === 'object' && !Array.isArray(error)
            ? (error as Record<string, unknown>).code
            : undefined;
        actionError =
          response.status === 409 || code === 'community_identity_conflict'
            ? communityText(locale, 'amplifyIdentityConflict')
            : code === 'verified_amplify_identity_required'
              ? communityText(locale, 'amplifyEmailUnverified')
              : code === 'identity_bridge_unavailable'
                ? communityText(locale, 'amplifyBridgeUnavailable')
                : communityText(locale, 'amplifyIdentityUnavailable');
        actionNotice = '';
        return;
      }

      user = linkedUser;
      profileName = linkedUser.displayName;
      profileLocale = linkedUser.preferredLocale;
      selectedBase = null;
      actionError = '';
      actionNotice = communityText(locale, 'verified');
      await loadSuggestions();
    } catch {
      actionNotice = '';
      actionError = communityText(locale, 'amplifyIdentityUnavailable');
    } finally {
      submitting = false;
      await clearAmplifyCallbackParameters();
    }
  }

  async function clearAmplifyCallbackParameters() {
    if (typeof window === 'undefined') return;
    const current = new URL(window.location.href);
    const hadCallback =
      current.searchParams.has('amplify_auth') ||
      current.searchParams.has('error') ||
      current.searchParams.has('error_description');
    if (!hadCallback) return;
    current.searchParams.delete('amplify_auth');
    current.searchParams.delete('error');
    current.searchParams.delete('error_description');
    const destination = `${current.pathname}${current.search}${current.hash}`;
    await goto(destination, { replace: true, reset: false });
  }

  async function compareVerse(event: SubmitEvent) {
    event.preventDefault();
    comparisonError = '';
    actionError = '';
    notPublic = false;
    if (
      !Number.isInteger(chapter) ||
      chapter < 1 ||
      chapter > 18 ||
      !Number.isInteger(verse) ||
      verse < 1 ||
      verse > 100
    ) {
      comparisonError = communityText(locale, 'compareError');
      return;
    }
    comparisonLoading = true;
    comparison = null;
    try {
      const response = await fetch(
        `/api/v1/community/translations/compare/${chapter}/${verse}`,
        {
          headers: { accept: 'application/json' },
          cache: 'no-store',
        },
      );
      const body = await responseJSON(response);
      if (!response.ok) {
        notPublic = response.status === 404;
        if (!notPublic)
          comparisonError = responseMessage(
            body,
            communityText(locale, 'compareError'),
          );
      } else {
        comparison = body as unknown as PublicComparison;
        await goto(
          localizePath(locale, `/community?chapter=${chapter}&verse=${verse}`),
          { replace: true, reset: false },
        );
      }
    } catch {
      comparisonError = communityText(locale, 'compareError');
    } finally {
      comparisonLoading = false;
    }
  }

  function chooseSuggestion(translation: PublicTranslation) {
    actionError = '';
    actionNotice = '';
    if (!user) {
      document.getElementById('community-sign-in')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    selectedBase = translation;
    suggestedText = translation.text;
    rationale = '';
    requestAnimationFrame(() => document.getElementById('suggestion-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  function chooseProvisionalSuggestion(target: NonNullable<PageData['provisionalTarget']>) {
    chooseSuggestion({
      contentId: '',
      chapter: target.chapter,
      verse: target.verse,
      language: target.language,
      text: target.text,
      version: 0,
      translator: 'Provisional AI-assisted draft',
      isAiAssisted: true,
      licenseReference: target.sourceLicense,
      source: {
        id: 0,
        name: target.sourceTitle,
        license: target.sourceLicense,
        attribution: 'Source rights review is pending; this draft is not a verified edition.',
        url: target.sourceUrl,
      },
      publishedAt: '',
    });
  }

  async function requestMagicLink(event: SubmitEvent) {
    event.preventDefault();
    emailNotice = '';
    emailError = '';
    submitting = true;
    try {
      const response = await fetch('/api/v1/community/auth/email', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({ email, locale }),
      });
      const body = await responseJSON(response);
      if (response.status === 202) {
        emailNotice = communityText(locale, 'linkSent');
        return;
      }
      emailError = responseMessage(
        body,
        communityText(locale, 'providerUnavailable'),
      );
    } catch {
      emailError = communityText(locale, 'providerUnavailable');
    } finally {
      submitting = false;
    }
  }

  async function saveProfile(event: SubmitEvent) {
    event.preventDefault();
    actionError = '';
    actionNotice = '';
    submitting = true;
    try {
      const response = await fetch('/api/v1/community/profile', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'x-csrf-token': csrfToken(),
        },
        body: JSON.stringify({
          displayName: profileName,
          locale: profileLocale,
        }),
      });
      const body = await responseJSON(response);
      const updated = body.user as CommunityUser | undefined;
      if (!response.ok || !updated) {
        actionError = responseMessage(
          body,
          communityText(locale, 'providerUnavailable'),
        );
        return;
      }
      user = updated;
      actionNotice = communityText(locale, 'profileSaved');
    } catch {
      actionError = communityText(locale, 'providerUnavailable');
    } finally {
      submitting = false;
    }
  }

  async function signOut() {
    actionError = '';
    try {
      const response = await fetch('/api/v1/community/auth/logout', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken(),
        },
        body: '{}',
      });
      if (!response.ok) {
        const body = await responseJSON(response);
        actionError = responseMessage(
          body,
          communityText(locale, 'providerUnavailable'),
        );
        return;
      }
      user = null;
      suggestions = [];
      selectedBase = null;
      actionNotice = '';
    } catch {
      actionError = communityText(locale, 'providerUnavailable');
    }
  }

  async function submitSuggestion(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedBase || !user) return;
    actionError = '';
    actionNotice = '';
    submitting = true;
    try {
      const response = await fetch('/api/v1/community/suggestions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'x-csrf-token': csrfToken(),
        },
        body: JSON.stringify({
          ...(selectedBase.contentId
            ? { baseContentId: selectedBase.contentId }
            : { chapter: selectedBase.chapter, verse: selectedBase.verse, language: selectedBase.language }),
          suggestedText,
          rationale,
        }),
      });
      const body = await responseJSON(response);
      if (!response.ok) {
        actionError = responseMessage(
          body,
          communityText(locale, 'providerUnavailable'),
        );
        return;
      }
      actionNotice = communityText(locale, 'suggestionSaved');
      selectedBase = null;
      suggestedText = '';
      rationale = '';
      await loadSuggestions();
    } catch {
      actionError = communityText(locale, 'providerUnavailable');
    } finally {
      submitting = false;
    }
  }

  async function withdrawSuggestion(item: CommunitySuggestion) {
    actionError = '';
    actionNotice = '';
    try {
      const response = await fetch(
        `/api/v1/community/suggestions/${item.id}/withdraw`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': csrfToken(),
          },
          body: '{}',
        },
      );
      const body = await responseJSON(response);
      if (!response.ok) {
        actionError = responseMessage(
          body,
          communityText(locale, 'providerUnavailable'),
        );
        return;
      }
      actionNotice = communityText(locale, 'withdrawSuccess');
      await loadSuggestions();
    } catch {
      actionError = communityText(locale, 'providerUnavailable');
    }
  }

  function statusLabel(status: CommunitySuggestion['status']): string {
    switch (status) {
      case 'pending':
        return communityText(locale, 'statusPending');
      case 'in_review':
        return communityText(locale, 'statusReview');
      case 'accepted':
        return communityText(locale, 'statusAccepted');
      case 'rejected':
        return communityText(locale, 'statusRejected');
      case 'withdrawn':
        return communityText(locale, 'statusWithdrawn');
    }
  }

  function formatDate(value: string): string {
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
        new Date(value),
      );
    } catch {
      return value;
    }
  }
</script>

<Seo
  title={communityText(locale, 'title')}
  description={communityText(locale, 'intro')}
  {locale}
  path={`/${locale}/community`}
/>
<main id="main-content" class="page-surface community-page">
  <PageHero
    className="community-hero"
    eyebrow={communityText(locale, 'eyebrow')}
    title={communityText(locale, 'title')}
    description={communityText(locale, 'intro')}
  />

  <PageContainer className="community-content">
    <AmplifyCommunityAccount
      locale={data.locale as Locale}
      account={data.amplifyAccount}
      configured={data.amplifyConfigured}
    />

    <div class="notice-bar">
      <span aria-hidden="true">✦</span>
      <p>{communityText(locale, 'sourceRights')}</p>
    </div>

    <section class="compare-panel panel" aria-labelledby="compare-title">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">{communityText(locale, 'compareTitle')}</p>
          <h2 id="compare-title">{chapter}:{verse}</h2>
        </div>
        <span class="chapter-mark">
          {communityText(locale, 'chapter')}
          {chapter}
        </span>
      </div>
      <form class="reference-form" onsubmit={compareVerse}>
        <label>
          <span>{communityText(locale, 'chapter')}</span>
          <input type="number" min="1" max="18" bind:value={chapter} required />
        </label>
        <label>
          <span>{communityText(locale, 'verse')}</span>
          <input type="number" min="1" max="100" bind:value={verse} required />
        </label>
        <button
          class="button button--primary"
          type="submit"
          disabled={comparisonLoading}
        >
          {comparisonLoading
            ? communityText(locale, 'loading')
            : communityText(locale, 'compare')}
        </button>
      </form>
      {#if comparisonError}<p class="feedback error" role="alert">
          {comparisonError}
        </p>{/if}
      {#if notPublic}<p class="feedback note" role="status">
          {communityText(locale, 'notPublic')}
        </p>{/if}
      {#if data.provisionalTarget}
        <article class="translation-card provisional-target">
          <div class="translation-topline">
            <span class="language-badge" lang={data.provisionalTarget.language}>
              {LOCALE_NATIVE_NAMES[data.provisionalTarget.language as Locale] ?? data.provisionalTarget.language}
            </span>
            <span class="version">{communityText(locale, 'provisionalDraft')}</span>
          </div>
          <p class="translation-text" lang={data.provisionalTarget.language}>{data.provisionalTarget.text}</p>
          <p class="ai-note">{communityText(locale, 'provisionalNotice')} Source rights review: {data.provisionalTarget.sourceRightsReviewStatus}.</p>
          <div class="card-footer">
            <span class="subtle-copy">Draft reference {data.provisionalTarget.chapter}:{data.provisionalTarget.verse}</span>
            <button class="text-button" type="button" onclick={() => chooseProvisionalSuggestion(data.provisionalTarget!)}>
              {user ? communityText(locale, 'suggestCorrection') : communityText(locale, 'signInToSuggest')}
            </button>
          </div>
        </article>
      {/if}
      {#if comparison}
        <div class="verse-context">
          <div class="verse-copy">
            <h3>
              {communityText(locale, 'verseText')} · {comparison.verse
                .chapter}:{comparison.verse.verse}
            </h3>
            <p class="sanskrit">{comparison.verse.sanskrit}</p>
            {#if comparison.verse.transliteration}<p class="transliteration">
                {comparison.verse.transliteration}
              </p>{/if}
          </div>
          {#if comparison.verse.provenance}
            <p class="provenance">
              {comparison.verse.provenance.edition.title} · {comparison.verse
                .provenance.edition.source.attribution}
            </p>
          {/if}
        </div>
        <div class="translations-heading">
          <h3>{communityText(locale, 'editions')}</h3>
          <span>{comparison.translations.length}</span>
        </div>
        {#if comparison.translations.length === 0}
          <p class="empty-state" role="status">
            {communityText(locale, 'noTranslations')}
          </p>
        {:else}
          <div class="translation-grid">
            {#each comparison.translations as item (item.contentId)}
              <article class="translation-card">
                <div class="translation-topline">
                  <span class="language-badge" lang={item.language}>
                    {LOCALE_NATIVE_NAMES[item.language as Locale] ??
                      item.language}
                  </span>
                  <span class="version">v{item.version}</span>
                </div>
                <p class="translation-text" lang={item.language}>{item.text}</p>
                <dl class="provenance-list">
                  <div>
                    <dt>{communityText(locale, 'translator')}</dt>
                    <dd>{item.translator || item.source.attribution}</dd>
                  </div>
                  <div>
                    <dt>{communityText(locale, 'source')}</dt>
                    <dd>
                      {#if item.source.url}<a
                          href={item.source.url}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {item.source.name}
                        </a>{:else}{item.source.name}{/if}
                    </dd>
                  </div>
                  <div>
                    <dt>{communityText(locale, 'license')}</dt>
                    <dd>
                      {#if item.source.licenseUrl}<a
                          href={item.source.licenseUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          {item.licenseReference || item.source.license}
                        </a>{:else}{item.licenseReference ||
                          item.source.license}{/if}
                    </dd>
                  </div>
                  <div>
                    <dt>{communityText(locale, 'attribution')}</dt>
                    <dd>{item.source.attribution}</dd>
                  </div>
                </dl>
                {#if item.isAiAssisted}<p class="ai-note">
                    {communityText(locale, 'aiAssisted')}
                  </p>{/if}
                <div class="card-footer">
                  <time datetime={item.publishedAt}>
                    {communityText(locale, 'published')} · {formatDate(
                      item.publishedAt,
                    )}
                  </time>
                  <button
                    class="text-button"
                    type="button"
                    onclick={() => chooseSuggestion(item)}
                  >
                    {user
                      ? communityText(locale, 'suggest')
                      : communityText(locale, 'signInToSuggest')}
                  </button>
                </div>
              </article>
            {/each}
          </div>
        {/if}
      {:else if !notPublic && !comparisonError}
        <p class="empty-state comparison-guidance">
          {communityText(locale, 'compareHint')}
        </p>
      {/if}
    </section>

    <div class="contribution-grid">
      <section
        id="community-sign-in"
        class="panel account-panel"
        aria-labelledby="account-title"
      >
        {#if user}
          <div class="panel-heading account-heading">
            <div>
              <p class="eyebrow">{communityText(locale, 'accountTitle')}</p>
              <h2 id="account-title">{user.displayName}</h2>
            </div>
            <button
              class="button button--quiet"
              type="button"
              onclick={signOut}
            >
              {communityText(locale, 'signOut')}
            </button>
          </div>
          <p class="account-email">
            {communityText(locale, 'signedIn')}: <strong>{user.email}</strong>
          </p>
          <p class="subtle-copy">{communityText(locale, 'accountIntro')}</p>
          <form class="profile-form" onsubmit={saveProfile}>
            <label>
              <span>{communityText(locale, 'profileName')}</span><input
                bind:value={profileName}
                minlength="1"
                maxlength="80"
                required
              />
            </label>
            <label>
              <span>{communityText(locale, 'locale')}</span>
              <select bind:value={profileLocale}>
                {#each SUPPORTED_LOCALES as option}<option value={option}>
                    {LOCALE_NATIVE_NAMES[option]}
                  </option>{/each}
              </select>
            </label>
            <button
              class="button button--outline"
              type="submit"
              disabled={submitting}
            >
              {communityText(locale, 'saveProfile')}
            </button>
          </form>
        {:else}
          <div class="panel-heading">
            <div>
              <p class="eyebrow">{communityText(locale, 'signInTitle')}</p>
              <h2 id="account-title">{communityText(locale, 'signInTitle')}</h2>
            </div>
          </div>
          <p class="subtle-copy">{communityText(locale, 'signInIntro')}</p>
          {#if !authConfig}
            <p class="feedback note" role="status">
              {communityText(locale, 'authUnavailable')}
            </p>
          {:else if !authConfig.submissionsEnabled && data.amplifyConfigured}
            <p class="feedback note" role="status">
              {communityText(locale, 'amplifyAuthRequired')}
            </p>
          {:else if !authConfig.submissionsEnabled}
            <p class="feedback note" role="status">
              {communityText(locale, 'providerUnavailable')}
            </p>
          {:else}
            {#if authConfig.googleEnabled}
              <a
                class="button button--google"
                href={`/api/v1/community/auth/google/start?locale=${locale}`}
              >
                <span class="google-mark" aria-hidden="true">
                  G
                </span>{communityText(locale, 'google')}
              </a>
            {/if}
            {#if authConfig.emailMagicLinkEnabled}
              <div class="divider">
                <span>{communityText(locale, 'email')}</span>
              </div>
              <form class="email-form" onsubmit={requestMagicLink}>
                <label for="community-email">
                  {communityText(locale, 'email')}
                </label>
                <input
                  id="community-email"
                  type="email"
                  autocomplete="email"
                  bind:value={email}
                  placeholder={communityText(locale, 'emailPlaceholder')}
                  maxlength="254"
                  required
                />
                <button
                  class="button button--primary"
                  type="submit"
                  disabled={submitting}
                >
                  {communityText(locale, 'sendLink')}
                </button>
              </form>
            {/if}
          {/if}
          {#if emailNotice}<p class="feedback success" role="status">
              {emailNotice}
            </p>{/if}
          {#if emailError}<p class="feedback error" role="alert">
              {emailError}
            </p>{/if}
        {/if}
      </section>

      <section
        class="panel suggestions-panel"
        aria-labelledby="suggestions-title"
      >
        <div class="panel-heading">
          <div>
            <p class="eyebrow">{communityText(locale, 'mySuggestions')}</p>
            <h2 id="suggestions-title">
              {communityText(locale, 'mySuggestions')}
            </h2>
          </div>
        </div>
        {#if user}
          {#if suggestions.length === 0}
            <p class="empty-state">{communityText(locale, 'emptyMine')}</p>
          {:else}
            <div class="my-suggestions">
              {#each suggestions as item (item.id)}
                <article class="my-suggestion">
                  <div class="suggestion-meta">
                    <strong>
                      {item.chapter}:{item.verse} · {LOCALE_NATIVE_NAMES[
                        item.language as Locale
                      ] ?? item.language}
                    </strong><span class={`status status--${item.status}`}>
                      {statusLabel(item.status)}
                    </span>
                  </div>
                  <p class="suggestion-preview" lang={item.language}>
                    {item.suggestedText}
                  </p>
                  <p class="rationale-preview">{item.rationale}</p>
                  {#if item.decisionNote}<p class="decision-note">
                      <strong>{communityText(locale, 'decisionNote')}:</strong>
                      {item.decisionNote}
                    </p>{/if}
                  {#if item.status === 'accepted'}<p class="decision-note">
                      {communityText(locale, 'acceptedNote')}
                    </p>{/if}
                  <div class="suggestion-bottom">
                    <time datetime={item.createdAt}>
                      {communityText(locale, 'submittedAt')} · {formatDate(
                        item.createdAt,
                      )}
                    </time>
                    {#if item.status === 'pending'}<button
                        class="text-button danger-link"
                        type="button"
                        onclick={() => withdrawSuggestion(item)}
                      >
                        {communityText(locale, 'withdraw')}
                      </button>{/if}
                  </div>
                </article>
              {/each}
            </div>
          {/if}
        {:else}
          <p class="empty-state">{communityText(locale, 'accountIntro')}</p>
        {/if}
      </section>
    </div>

    {#if selectedBase && user}
      <section
        id="suggestion-form"
        class="panel suggestion-form-panel"
        aria-labelledby="suggestion-form-title"
      >
        <div class="panel-heading">
          <div>
            <p class="eyebrow">{communityText(locale, 'suggest')}</p>
            <h2 id="suggestion-form-title">
              {selectedBase.chapter}:{selectedBase.verse} · {LOCALE_NATIVE_NAMES[
                selectedBase.language as Locale
              ] ?? selectedBase.language}
            </h2>
          </div>
          <button
            class="text-button"
            type="button"
            onclick={() => (selectedBase = null)}
          >
            {communityText(locale, 'cancel')}
          </button>
        </div>
        <div class="base-translation">
          <span>
            {communityText(locale, 'editions')} · {selectedBase.translator ||
              selectedBase.source.name}
          </span>
          <p lang={selectedBase.language}>{selectedBase.text}</p>
        </div>
        <form class="suggestion-form" onsubmit={submitSuggestion}>
          <label>
            <span>{communityText(locale, 'suggestionText')}</span><textarea
              bind:value={suggestedText}
              rows="5"
              minlength="1"
              maxlength="5000"
              required></textarea>
          </label>
          <label>
            <span>{communityText(locale, 'rationale')}</span><textarea
              bind:value={rationale}
              rows="3"
              minlength="1"
              maxlength="1500"
              required></textarea>
          </label>
          <p class="subtle-copy">{communityText(locale, 'moderationNote')}</p>
          <button
            class="button button--primary"
            type="submit"
            disabled={submitting}
          >
            {communityText(locale, 'submitSuggestion')}
          </button>
        </form>
      </section>
    {/if}

    {#if actionNotice}<p class="feedback success page-feedback" role="status">
        {actionNotice}
      </p>{/if}
    {#if actionError}<p class="feedback error page-feedback" role="alert">
        {actionError}
      </p>{/if}
  </PageContainer>
</main>

<style>
  .community-page {
    min-height: 70vh;
    padding-bottom: 5rem;
  }
  :global(.community-content) {
    display: grid;
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
    padding-top: 1.25rem;
  }
  :global(body .community-page .community-hero.page-hero h1),
  :global(body .community-page .community-hero.page-hero .page-hero__eyebrow) {
    overflow-wrap: anywhere;
  }
  .notice-bar {
    display: flex;
    min-width: 0;
    align-items: flex-start;
    gap: 0.8rem;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 1rem;
    padding: 0.9rem 1rem;
    color: var(--ink-muted);
    background: var(--surface-highlight);
  }
  .notice-bar span {
    flex: 0 0 auto;
    margin-top: 0.08rem;
    color: var(--color-bronze);
    line-height: 1.65;
  }
  .notice-bar p {
    min-width: 0;
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  .panel {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: 1.25rem;
    padding: clamp(1.15rem, 3vw, 2rem);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .panel-heading {
    display: flex;
    min-width: 0;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }
  .panel-heading > div {
    min-width: 0;
  }
  .panel-heading .eyebrow {
    margin: 0 0 0.35rem;
    letter-spacing: 0.12em;
  }
  .panel-heading h2 {
    margin: 0;
    color: var(--ink);
    font:
      500 clamp(1.5rem, 3.5vw, 2.15rem)/1.2 var(--font-display),
      Georgia,
      serif;
    letter-spacing:0;
    overflow-wrap: anywhere;
  }
  .chapter-mark {
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.42rem 0.7rem;
    color: var(--ink-muted);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .reference-form {
    display: grid;
    min-width: 0;
    grid-template-columns: repeat(2, minmax(7rem, 8rem)) max-content;
    align-items: end;
    justify-content: start;
    gap: 0.8rem;
    margin: 1.75rem 0 0;
  }
  .reference-form label {
    min-width: 0;
  }
  .reference-form label > span {
    overflow-wrap: anywhere;
  }
  label {
    display: grid;
    gap: 0.4rem;
    color: var(--ink);
    font-size: 0.84rem;
    font-weight: 650;
  }
  input,
  select,
  textarea {
    width: 100%;
    min-height: 2.9rem;
    border: 1px solid var(--border-strong, var(--border));
    border-radius: 0.72rem;
    padding: 0.65rem 0.8rem;
    color: var(--ink);
    background: var(--surface-parchment);
  }
  input[type='number'] {
    max-width: none;
  }
  textarea {
    min-height: 7rem;
    resize: vertical;
    line-height: 1.65;
  }
  .button {
    display: inline-flex;
    min-width: 0;
    max-width: 100%;
    min-height: 2.9rem;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    border: 1px solid transparent;
    border-radius: 999px;
    padding: 0.65rem 1.05rem;
    font-size: 0.86rem;
    font-weight: 700;
    text-align: center;
    text-decoration: none;
    overflow-wrap: anywhere;
    cursor: pointer;
    transition:
      transform var(--motion-fast),
      background var(--motion-fast),
      border-color var(--motion-fast);
  }
  .button:hover:not(:disabled) {
    transform: translateY(-1px);
  }
  .button:disabled {
    cursor: wait;
    opacity: 0.65;
  }
  .button--primary {
    color: var(--button-foreground);
    background: var(--color-gold);
  }
  .button--primary:hover:not(:disabled) {
    background: #e3c57f;
  }
  .button--outline {
    border-color: var(--border-strong, var(--border));
    color: var(--ink);
    background: transparent;
  }
  .button--quiet {
    border-color: var(--border);
    color: var(--ink-muted);
    background: transparent;
  }
  .button--google {
    width: 100%;
    border-color: var(--border);
    color: var(--ink);
    background: var(--surface-parchment);
  }
  .google-mark {
    color: #4285f4;
    font:
      800 1.1rem/1 Arial,
      sans-serif;
  }
  .feedback {
    margin: 0.85rem 0 0;
    border-radius: 0.75rem;
    padding: 0.7rem 0.85rem;
    font-size: 0.85rem;
    line-height: 1.6;
    overflow-wrap: anywhere;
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
  .verse-context {
    margin-top: 1.4rem;
    border-top: 1px solid var(--border);
    padding-top: 1.2rem;
  }
  .verse-copy h3,
  .translations-heading h3 {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  .sanskrit {
    margin: 0.65rem 0 0;
    color: var(--ink);
    font:
      1.65rem/1.8 var(--font-sanskrit),
      serif;
  }
  .transliteration {
    margin: 0.1rem 0 0;
    color: var(--ink-muted);
    font-family: var(--font-display), Georgia, serif;
    font-size: 1rem;
  }
  .provenance {
    margin: 0.55rem 0 0;
    color: var(--ink-muted);
    font-size: 0.76rem;
  }
  .translations-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 1.5rem 0 0.8rem;
  }
  .translations-heading span {
    display: inline-grid;
    min-width: 1.7rem;
    min-height: 1.7rem;
    place-items: center;
    border-radius: 50%;
    color: var(--accent);
    background: var(--surface-highlight, rgba(230, 217, 193, 0.5));
    font-size: 0.77rem;
    font-weight: 700;
  }
  .translation-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
    gap: 0.9rem;
  }
  .translation-card {
    display: flex;
    min-width: 0;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: 1rem;
    padding: 1rem;
    background: var(--surface-parchment);
  }
  .translation-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }
  .language-badge {
    border-radius: 999px;
    padding: 0.25rem 0.6rem;
    color: var(--accent);
    background: var(--surface-highlight, rgba(230, 217, 193, 0.55));
    font-size: 0.75rem;
    font-weight: 700;
  }
  .version {
    color: var(--ink-muted);
    font-size: 0.74rem;
  }
  .translation-text {
    min-height: 5.2rem;
    margin: 0.8rem 0 1rem;
    color: var(--ink);
    font-size: 1rem;
    line-height: 1.8;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .provenance-list {
    display: grid;
    gap: 0.55rem;
    margin: 0;
  }
  .provenance-list div {
    display: grid;
    grid-template-columns: 5.3rem minmax(0, 1fr);
    gap: 0.55rem;
    font-size: 0.74rem;
    line-height: 1.5;
  }
  .provenance-list dt {
    color: var(--ink-muted);
    font-weight: 700;
  }
  .provenance-list dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .provenance-list a {
    color: var(--color-bronze);
  }
  .ai-note {
    margin: 0.75rem 0 0;
    color: var(--ink-muted);
    font-size: 0.72rem;
  }
  .card-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: auto;
    border-top: 1px solid var(--border);
    padding-top: 0.8rem;
  }
  .card-footer time,
  .suggestion-bottom time {
    color: var(--ink-muted);
    font-size: 0.72rem;
  }
  .text-button {
    border: 0;
    padding: 0.3rem 0;
    color: var(--color-bronze);
    background: transparent;
    font-size: 0.8rem;
    font-weight: 700;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 0.18em;
    cursor: pointer;
  }
  .empty-state {
    margin: 0;
    border: 1px dashed var(--border-strong, var(--border));
    border-radius: 0.9rem;
    padding: 1rem;
    color: var(--ink-muted);
    font-size: 0.88rem;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  .comparison-guidance {
    margin-top: 1.1rem;
  }
  .contribution-grid {
    display: grid;
    min-width: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: stretch;
    gap: 1.25rem;
  }
  .account-panel,
  .suggestions-panel {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 1.25rem;
  }
  .account-panel .feedback,
  .account-panel > .subtle-copy {
    margin: 0;
  }
  .account-heading {
    align-items: center;
  }
  .account-email {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.84rem;
    overflow-wrap: anywhere;
  }
  .subtle-copy {
    color: var(--ink-muted);
    font-size: 0.82rem;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  .profile-form {
    display: grid;
    gap: 0.75rem;
    margin-top: 0;
  }
  .profile-form .button {
    justify-self: start;
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.72rem;
  }
  .divider::before,
  .divider::after {
    height: 1px;
    flex: 1;
    content: '';
    background: var(--border);
  }
  .email-form {
    display: grid;
    gap: 0.55rem;
  }
  .email-form label {
    font-size: 0.8rem;
  }
  .email-form .button {
    width: 100%;
    margin-top: 0.15rem;
  }
  .my-suggestions {
    display: grid;
    gap: 0.7rem;
  }
  .my-suggestion {
    border-top: 1px solid var(--border);
    padding-top: 0.8rem;
  }
  .suggestion-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.82rem;
  }
  .status {
    border-radius: 999px;
    padding: 0.2rem 0.6rem;
    color: var(--ink-muted);
    background: var(--surface-highlight, rgba(230, 217, 193, 0.5));
    font-size: 0.7rem;
    font-weight: 700;
  }
  .status--accepted {
    color: var(--status-success-ink);
    background: var(--surface-status-success);
  }
  .status--rejected {
    color: var(--status-error-ink);
    background: var(--surface-status-error);
  }
  .status--withdrawn {
    opacity: 0.75;
  }
  .suggestion-preview {
    margin: 0.6rem 0 0.2rem;
    font-size: 0.92rem;
    line-height: 1.7;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .rationale-preview,
  .decision-note {
    margin: 0.35rem 0;
    color: var(--ink-muted);
    font-size: 0.78rem;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .suggestion-bottom {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
    margin-top: 0.5rem;
  }
  .danger-link {
    color: var(--status-error-ink);
  }
  .suggestion-form-panel {
    min-width: 0;
  }
  .base-translation {
    margin-top: 0.9rem;
    border-left: 3px solid var(--color-gold);
    padding: 0.2rem 0 0.2rem 0.9rem;
    color: var(--ink-muted);
    font-size: 0.78rem;
  }
  .base-translation p {
    margin: 0.3rem 0 0;
    color: var(--ink);
    font-size: 0.9rem;
    white-space: pre-wrap;
  }
  .suggestion-form {
    display: grid;
    gap: 0.85rem;
    margin-top: 1rem;
  }
  .suggestion-form .subtle-copy {
    margin: 0;
  }
  .suggestion-form .button {
    justify-self: start;
  }
  .page-feedback {
    margin: 0;
  }
  @media (max-width: 850px) {
    .contribution-grid {
      grid-template-columns: 1fr;
    }
  }
  @media (max-width: 680px) {
    .reference-form {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: stretch;
      gap: 0.75rem;
    }
    .reference-form .button {
      grid-column: 1 / -1;
      width: 100%;
    }
  }
  @media (max-width: 560px) {
    .panel-heading {
      align-items: center;
    }
    .chapter-mark {
      display: none;
    }
    .provenance-list div {
      grid-template-columns: 4.6rem minmax(0, 1fr);
    }
    .translation-text {
      min-height: 0;
    }
    .account-heading {
      align-items: flex-start;
    }
  }
</style>
