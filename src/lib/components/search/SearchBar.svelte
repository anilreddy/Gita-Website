<script lang="ts">
  import { Search, X } from '@lucide/svelte';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let value = '';
  export let action = '';
</script>
<form class="search-form" method="GET" {action} role="search">
  <label class="sr-only" for="site-search">{translate(locale, 'search.placeholder')}</label>
  <Search size={19} aria-hidden="true" />
  <input id="site-search" type="search" name="q" bind:value placeholder={translate(locale, 'search.placeholder')} autocomplete="off" />
  {#if value}<a class="clear" href={action} aria-label={translate(locale, 'ui.close')}><X size={17} /></a>{/if}
  <button type="submit">{translate(locale, 'search.button')}</button>
</form>
<style>
  .search-form {
    display: flex;
    min-width: 0;
    min-height: 3.9rem;
    align-items: center;
    gap: 0.65rem;
    border: 1px solid var(--border-strong);
    border-radius: 1.125rem;
    padding: 0.4rem 0.45rem 0.4rem 1rem;
    color: var(--ink-soft);
    background: var(--surface-raised);
    box-shadow: var(--shadow-soft);
    transition: border-color var(--motion-fast), box-shadow var(--motion-fast);
  }
  .search-form:focus-within { border-color: var(--accent); outline: 3px solid var(--focus-ring); outline-offset: 3px; }
  input { min-width: 0; min-height: 2.9rem; flex: 1; border: 0; outline: 0; color: var(--ink); background: transparent; font-size: 1rem; }
  input::placeholder { color: var(--ink-soft); opacity: 1; }
  button {
    min-height: 2.9rem;
    flex: 0 0 auto;
    border: 0;
    border-radius: 0.875rem;
    padding: 0.65rem 1.1rem;
    color: var(--button-foreground);
    background: var(--color-gold);
    font-size: 0.88rem;
    font-weight: 700;
    cursor: pointer;
    transition: background var(--motion-fast), transform var(--motion-fast);
  }
  button:hover { background: #e3c57f; }
  button:active { transform: scale(0.98); }
  .clear { display: grid; width: 2.75rem; height: 2.75rem; flex: 0 0 auto; place-items: center; border-radius: 0.7rem; color: var(--ink-muted); }
  .clear:hover { color: var(--ink); background: var(--surface-sand); }
  @media (max-width: 500px) {
    .search-form { min-height: 3.6rem; gap: 0.45rem; padding-left: 0.8rem; }
    button { min-height: 2.65rem; padding: 0.5rem 0.75rem; font-size: 0.82rem; }
    input { font-size: 0.9rem; }
    .clear { width: 2.5rem; height: 2.5rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    button:active { transform: none; }
  }
</style>
