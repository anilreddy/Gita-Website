<script lang="ts">
  import { onMount } from 'svelte';
  import type { AuthMethods } from '@aws-amplifygen3/backend-client-js';
  import { amplifyClient } from '$lib/amplify/client';
  import type { AmplifyCommunityAccount } from '$lib/amplify/types';
  import { communityText } from '$lib/i18n/community';
  import { localizePath, type Locale } from '$lib/types/locale';

  export let locale: Locale;
  export let account: AmplifyCommunityAccount | null;
  export let configured: boolean;

  let methods: AuthMethods | null = null;
  let methodsReady = false;
  let email = '';
  let password = '';
  let busy = false;
  let notice = '';
  let errorMessage = '';

  $: googleEnabled = Boolean(
    methods?.social.some((provider) => provider.id.toLowerCase() === 'google'),
  );
  $: emailPasswordEnabled = Boolean(methods?.emailAndPassword.enabled);
  $: emailMagicLinkEnabled = Boolean(methods?.magicLink);

  onMount(() => {
    let active = true;
    if (!amplifyClient || !configured) {
      methodsReady = true;
      return;
    }

    void amplifyClient.auth
      .getMethods()
      .then(({ data, error }) => {
        if (!active) return;
        methods = error ? null : data;
        methodsReady = true;
      })
      .catch(() => {
        if (!active) return;
        methods = null;
        methodsReady = true;
      });

    return () => {
      active = false;
    };
  });

  function callbackURL(path: string): string {
    return new URL(localizePath(locale, path), window.location.origin).toString();
  }

  async function requestMagicLink(event: SubmitEvent) {
    event.preventDefault();
    if (!amplifyClient || busy) return;
    notice = '';
    errorMessage = '';
    busy = true;
    try {
      const result = await amplifyClient.auth.signIn.magicLink({
        email: email.trim(),
        callbackURL: callbackURL('/community?amplify_auth=success'),
      });
      if (result.error) {
        errorMessage = communityText(locale, 'providerUnavailable');
        return;
      }
      notice = communityText(locale, 'linkSent');
    } catch {
      errorMessage = communityText(locale, 'providerUnavailable');
    } finally {
      busy = false;
    }
  }

  async function signInWithPassword(event: SubmitEvent) {
    event.preventDefault();
    if (!amplifyClient || busy) return;
    notice = '';
    errorMessage = '';
    busy = true;
    try {
      const result = await amplifyClient.auth.signIn.email({
        email: email.trim(),
        password,
      });
      if (result.error || !result.data.session) {
        errorMessage = communityText(locale, 'providerUnavailable');
        return;
      }
      password = '';
      window.location.assign(localizePath(locale, '/community?amplify_auth=success'));
    } catch {
      errorMessage = communityText(locale, 'providerUnavailable');
    } finally {
      busy = false;
    }
  }

  async function signInWithGoogle() {
    if (!amplifyClient || busy) return;
    notice = '';
    errorMessage = '';
    busy = true;
    try {
      const result = await amplifyClient.auth.signIn.social({
        provider: 'google',
        callbackURL: callbackURL('/community?amplify_auth=success'),
      });
      if (result.error || !result.data.url) {
        errorMessage = communityText(locale, 'providerUnavailable');
        return;
      }
      window.location.assign(result.data.url);
    } catch {
      errorMessage = communityText(locale, 'providerUnavailable');
    } finally {
      busy = false;
    }
  }

  async function signOut() {
    if (!amplifyClient || busy) return;
    errorMessage = '';
    busy = true;
    try {
      const result = await amplifyClient.auth.signOut();
      if (result.error) {
        errorMessage = communityText(locale, 'providerUnavailable');
        return;
      }
      window.location.assign(localizePath(locale, '/community'));
    } catch {
      errorMessage = communityText(locale, 'providerUnavailable');
    } finally {
      busy = false;
    }
  }
</script>

<section class="amplify-account" aria-labelledby="amplify-account-title">
  <div class="account-heading">
    <div>
      <p class="eyebrow">{communityText(locale, 'amplifyAccountTitle')}</p>
      <h2 id="amplify-account-title">
        {account?.displayName || communityText(locale, 'amplifyAccountTitle')}
      </h2>
    </div>
    {#if account}
      <button class="button button--quiet" type="button" onclick={signOut} disabled={busy}>
        {communityText(locale, 'signOut')}
      </button>
    {/if}
  </div>

  <p class="subtle-copy">{communityText(locale, 'amplifyAccountIntro')}</p>
  <p class="migration-note">{communityText(locale, 'amplifyMigrationNotice')}</p>

  {#if account}
    {#if account.email}
      <p class="account-email">
        {communityText(locale, 'signedIn')}: <strong>{account.email}</strong>
      </p>
    {/if}
    {#if account.profileReady}
      <a class="profile-link" href={localizePath(locale, '/community/profile')}>
        {communityText(locale, 'amplifyProfileLink')}
      </a>
    {:else}
      <p class="feedback note" role="status">
        {communityText(locale, 'amplifyProfileUnavailable')}
      </p>
    {/if}
  {:else if !configured}
    <p class="feedback note" role="status">
      {communityText(locale, 'authUnavailable')}
    </p>
  {:else if !methodsReady}
    <p class="feedback note" role="status">{communityText(locale, 'loading')}</p>
  {:else if !googleEnabled && !emailPasswordEnabled && !emailMagicLinkEnabled}
    <p class="feedback note" role="status">
      {communityText(locale, 'providerUnavailable')}
    </p>
  {:else}
    <div class="sign-in-methods">
      {#if googleEnabled}
        <button
          class="button button--google"
          type="button"
          onclick={signInWithGoogle}
          disabled={busy}
        >
          <span class="google-mark" aria-hidden="true">G</span>
          {communityText(locale, 'google')}
        </button>
      {/if}

      {#if googleEnabled && (emailPasswordEnabled || emailMagicLinkEnabled)}
        <div class="divider"><span>{communityText(locale, 'email')}</span></div>
      {/if}

      {#if emailPasswordEnabled}
        <form class="email-form" onsubmit={signInWithPassword}>
          <label for="amplify-community-password-email">
            {communityText(locale, 'email')}
          </label>
          <input
            id="amplify-community-password-email"
            type="email"
            autocomplete="username"
            bind:value={email}
            placeholder={communityText(locale, 'emailPlaceholder')}
            maxlength="254"
            required
          />
          <label for="amplify-community-password">
            {communityText(locale, 'password')}
          </label>
          <input
            id="amplify-community-password"
            type="password"
            autocomplete="current-password"
            bind:value={password}
            maxlength="256"
            required
          />
          <button class="button button--primary" type="submit" disabled={busy}>
            {communityText(locale, 'emailPasswordSignIn')}
          </button>
        </form>
      {/if}

      {#if emailPasswordEnabled && emailMagicLinkEnabled}
        <div class="divider"><span>{communityText(locale, 'email')}</span></div>
      {/if}

      {#if emailMagicLinkEnabled}
        <form class="email-form" onsubmit={requestMagicLink}>
          <label for="amplify-community-email">
            {communityText(locale, 'email')}
          </label>
          <input
            id="amplify-community-email"
            type="email"
            autocomplete="email"
            bind:value={email}
            placeholder={communityText(locale, 'emailPlaceholder')}
            maxlength="254"
            required
          />
          <button class="button button--primary" type="submit" disabled={busy}>
            {communityText(locale, 'sendLink')}
          </button>
        </form>
      {/if}
    </div>
  {/if}

  {#if notice}
    <p class="feedback success" role="status">{notice}</p>
  {/if}
  {#if errorMessage}
    <p class="feedback error" role="alert">{errorMessage}</p>
  {/if}
</section>

<style>
  .amplify-account {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 0.85rem;
    border: 1px solid var(--border);
    border-radius: 1.25rem;
    padding: clamp(1.15rem, 3vw, 2rem);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
  }
  .account-heading {
    display: flex;
    min-width: 0;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }
  .eyebrow {
    margin: 0 0 0.45rem;
    color: var(--color-bronze);
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.11em;
    text-transform: uppercase;
  }
  h2 {
    margin: 0;
    color: var(--ink);
    font: 500 clamp(1.35rem, 3vw, 2rem)/1.2 var(--font-display), Georgia, serif;
    overflow-wrap: anywhere;
  }
  .subtle-copy,
  .account-email,
  .migration-note {
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.88rem;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  .migration-note {
    border-left: 3px solid var(--color-bronze);
    padding: 0.45rem 0.75rem;
    background: var(--surface-highlight);
  }
  .account-email strong {
    color: var(--ink);
    overflow-wrap: anywhere;
  }
  .sign-in-methods {
    display: grid;
    max-width: 34rem;
    gap: 0.85rem;
  }
  .email-form {
    display: grid;
    gap: 0.6rem;
  }
  .email-form label {
    color: var(--ink);
    font-size: 0.84rem;
    font-weight: 700;
  }
  .email-form input {
    width: 100%;
    min-height: 2.85rem;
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
    min-height: 2.85rem;
    align-items: center;
    justify-content: center;
    gap: 0.55rem;
    border: 0;
    border-radius: 999px;
    padding: 0.65rem 1rem;
    font-size: 0.85rem;
    font-weight: 750;
    cursor: pointer;
  }
  .button:disabled {
    cursor: wait;
    opacity: 0.62;
  }
  .button--primary {
    color: var(--button-foreground);
    background: var(--color-gold);
  }
  .button--google {
    border: 1px solid var(--border);
    color: var(--ink);
    background: var(--surface);
  }
  .button--quiet {
    flex: 0 0 auto;
    border: 1px solid var(--border);
    color: var(--ink);
    background: transparent;
  }
  .google-mark {
    display: grid;
    width: 1.25rem;
    height: 1.25rem;
    place-items: center;
    border-radius: 50%;
    color: #4285f4;
    background: white;
    font-weight: 900;
  }
  .divider {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: var(--ink-subtle, var(--ink-muted));
    font-size: 0.7rem;
  }
  .divider::before,
  .divider::after {
    height: 1px;
    flex: 1;
    background: var(--border);
    content: '';
  }
  .profile-link {
    width: fit-content;
    color: var(--color-bronze);
    font-size: 0.86rem;
    font-weight: 750;
  }
  .feedback {
    margin: 0;
    border-radius: 0.7rem;
    padding: 0.7rem 0.85rem;
    font-size: 0.83rem;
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
  @media (max-width: 420px) {
    .account-heading {
      align-items: flex-start;
    }
  }
</style>
