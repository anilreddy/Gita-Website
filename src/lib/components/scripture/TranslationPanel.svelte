<script lang="ts">
  import { Languages } from '@lucide/svelte';
  import type { Locale } from '$lib/types/locale';
  import { LOCALE_NATIVE_NAMES } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let text: string | null = null;
  export let source: string | null = null;
  export let translator: string | null = null;
  export let license: string | null = null;
  export let attribution: string | null = null;
  export let aiAssisted = false;
</script>
<section class="translation-panel" aria-labelledby="translation-heading">
  <div class="panel-label"><Languages size={17} strokeWidth={1.6} aria-hidden="true" /><h2 id="translation-heading">{LOCALE_NATIVE_NAMES[locale]} · {translate(locale, 'ui.verse')}</h2></div>
  {#if text}
    <p class="translation" lang={locale}>{text}</p>
    <dl class="provenance">
      {#if translator}<div><dt>{translate(locale, 'ui.translator')}</dt><dd>{translator}</dd></div>{/if}
      {#if source}<div><dt>{translate(locale, 'ui.source')}</dt><dd>{source}</dd></div>{/if}
      {#if license}<div><dt>{translate(locale, 'ui.license')}</dt><dd>{license}</dd></div>{/if}
      {#if attribution}<div><dt>{translate(locale, 'ui.attribution')}</dt><dd>{attribution}</dd></div>{/if}
    </dl>
    {#if aiAssisted}<p class="ai-note">{translate(locale, 'ui.aiAssisted')}</p>{/if}
  {:else}
    <p class="missing" lang={locale}>{translate(locale, 'ui.contentUnavailable')}</p>
  {/if}
</section>
<style>
  .translation-panel { padding:1.35rem 0 1.5rem; border-bottom:1px solid var(--border); }
  .panel-label { display:flex; align-items:center; gap:.6rem; color:var(--color-bronze); }
  h2 { margin:0; font-size:.75rem; font-weight:750; letter-spacing:.1em; text-transform:uppercase; }
  .translation { margin:1rem 0; color:var(--ink); font-family:var(--font-display),sans-serif; font-size:clamp(1.28rem,3vw,1.65rem); line-height:1.7; }
  .translation:lang(en) { font-family:var(--font-editorial),Georgia,serif; font-weight:500; }
  .missing { margin:1rem 0 0; color:var(--ink-muted); font-size:1rem; line-height:1.75; }
  .provenance { display:flex; flex-wrap:wrap; gap:.4rem 1rem; margin:1rem 0 0; color:var(--ink-soft); font-size:.78rem; line-height:1.5; }
  .provenance div { display:flex; flex-wrap:wrap; gap:.3rem; }
  .provenance dt { font-weight:700; }
  .provenance dd { margin:0; }
  .ai-note { margin:.75rem 0 0; color:var(--ink-soft); font-size:.76rem; line-height:1.5; }
</style>
