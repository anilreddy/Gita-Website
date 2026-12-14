<script lang="ts">
  import { page } from '$app/state';
  import { isLocale, type Locale, localizePath } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  import Brand from '$lib/components/layout/Brand.svelte';
  $: locale = isLocale(page.params.locale) ? page.params.locale : 'en';
  $: status = page.status;
  $: description = translate(locale, 'ui.contentUnavailable');
</script>
<svelte:head><title>{status} · GITA</title><meta name="robots" content="noindex" /></svelte:head>
<main class="error-page" id="main-content">
  <Brand {locale} />
  <span class="status">{status}</span>
  <h1>{translate(locale, 'ui.notAvailable')}</h1>
  <p>{description}</p>
  <a href={localizePath(locale, '/')}>{translate(locale, 'nav.home')} ↗</a>
</main>
<style>
  .error-page { display:grid; min-height:70vh; align-content:center; justify-items:center; padding:2rem; color:var(--ink); background:var(--surface-parchment); text-align:center; }
  .status { margin-top:3rem; color:var(--color-bronze); font:500 1rem/1 var(--font-display),Georgia,serif; }
  h1 { margin:.8rem 0; font:500 clamp(2rem,5vw,3rem)/1.1 var(--font-display),Georgia,serif; }
  p { max-width:35rem; color:var(--ink-muted); }
  a { margin-top:1rem; color:var(--color-bronze); font-weight:700; text-decoration:none; }
</style>
