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
  .search-form { display:flex; min-height:4rem; align-items:center; gap:.8rem; border:1px solid var(--border-strong); border-radius:999px; padding:.45rem .55rem .45rem 1.1rem; color:var(--ink-muted); background:var(--surface-raised); box-shadow:var(--shadow-soft); }
  input { min-width:0; flex:1; border:0; outline:0; color:var(--ink); background:transparent; font-size:1rem; }
  input::placeholder { color:var(--ink-soft); opacity:1; }
  button { min-height:2.9rem; border:0; border-radius:999px; padding:.7rem 1.2rem; color:#172233; background:var(--color-gold); font-weight:700; cursor:pointer; }
  .clear { display:grid; width:2.2rem; height:2.2rem; flex:0 0 auto; place-items:center; border-radius:50%; color:var(--ink-muted); }
  .clear:hover { background:rgba(127,127,127,.12); }
  @media (max-width:500px) { .search-form { min-height:3.6rem; gap:.5rem; padding-left:.85rem; } button { min-height:2.65rem; padding:.55rem .85rem; font-size:.85rem; } input { font-size:.9rem; } }
</style>
