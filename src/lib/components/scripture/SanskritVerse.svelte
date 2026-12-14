<script lang="ts">
  import { BookOpenText } from '@lucide/svelte';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let sanskrit: string | null = null;
  export let transliteration: string | null = null;
  export let emptyMessage: string;
</script>
<section class="sanskrit-panel" aria-labelledby="sanskrit-heading">
  <div class="panel-label"><BookOpenText size={17} strokeWidth={1.6} aria-hidden="true" /><h2 id="sanskrit-heading">{translate(locale, 'ui.originalSanskrit')}</h2></div>
  {#if sanskrit}
    <p class="verse-text font-sanskrit" lang="sa">{sanskrit}</p>
    {#if transliteration}<p class="transliteration" lang="sa-Latn">{transliteration}</p>{/if}
  {:else}
    <div class="pending" role="status"><span aria-hidden="true">✦</span><p>{emptyMessage}</p></div>
  {/if}
</section>
<style>
  .sanskrit-panel { padding:clamp(1.25rem,4vw,2rem); border:1px solid rgba(215,180,106,.34); border-radius:var(--radius-lg); background:var(--surface-scripture); }
  .panel-label { display:flex; align-items:center; gap:.6rem; color:var(--color-bronze); }
  h2 { margin:0; font-size:.76rem; font-weight:750; letter-spacing:.1em; text-transform:uppercase; }
  .verse-text { margin:1.35rem 0 .8rem; color:var(--ink); font-size:clamp(1.5rem,4vw,2.2rem); line-height:1.85; text-align:center; }
  .transliteration { margin:1rem auto 0; max-width:42rem; color:var(--ink-muted); font-size:1rem; line-height:1.8; text-align:center; }
  .pending { display:grid; justify-items:center; gap:.35rem; max-width:34rem; margin:1.3rem auto .25rem; color:var(--ink-muted); text-align:center; }
  .pending span { color:var(--color-bronze); font-size:1.35rem; }
  .pending p { margin:0; font-size:.95rem; }
</style>
