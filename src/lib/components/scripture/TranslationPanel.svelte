<script lang="ts">
  import { Languages } from '@lucide/svelte';
  import type { Locale } from '$lib/types/locale';
  import { LOCALE_NATIVE_NAMES } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let text: string | null = null;
  export let source: string | null = null;
</script>
<section class="translation-panel" aria-labelledby="translation-heading">
  <div class="panel-label"><Languages size={17} strokeWidth={1.6} aria-hidden="true" /><h2 id="translation-heading">{LOCALE_NATIVE_NAMES[locale]} · {translate(locale, 'ui.verse')}</h2></div>
  {#if text}
    <p class="translation" lang={locale}>{text}</p>
    {#if source}<p class="source">Source: {source}</p>{/if}
  {:else}
    <p class="missing" lang={locale}>{translate(locale, 'ui.contentUnavailable')}</p>
  {/if}
</section>
<style>
  .translation-panel { padding:1.35rem 0 1.5rem; border-bottom:1px solid var(--border); }
  .panel-label { display:flex; align-items:center; gap:.6rem; color:var(--color-bronze); }
  h2 { margin:0; font-size:.75rem; font-weight:750; letter-spacing:.1em; text-transform:uppercase; }
  .translation { margin:1rem 0; color:var(--ink); font-family:var(--font-display),Georgia,serif; font-size:clamp(1.28rem,3vw,1.65rem); line-height:1.7; }
  .missing { margin:1rem 0 0; color:var(--ink-muted); font-size:1rem; line-height:1.75; }
  .source { color:var(--ink-soft); font-size:.8rem; }
</style>
