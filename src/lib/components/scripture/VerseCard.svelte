<script lang="ts">
  import { ArrowUpRight } from '@lucide/svelte';
  import { localizePath, type Locale } from '$lib/types/locale';
  import type { ApiVerse } from '$lib/services/api';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  export let featured = false;
  export let compact = false;
  export let publishedContent: ApiVerse | null = null;
  $: preview = publishedContent?.translation || publishedContent?.sanskrit || '';
  $: previewLanguage = publishedContent?.translation ? publishedContent.language : 'sa';
  $: accessibleLabel = `${chapter}:${verse} · ${translate(locale, 'ui.chapter')} ${chapter}, ${translate(locale, 'ui.verse')} ${verse}. ${preview || translate(locale, 'ui.contentPending')}`;
</script>
<a class={`verse-card ${featured ? 'verse-card--featured' : ''} ${compact ? 'verse-card--compact' : ''}`} href={localizePath(locale, `/gita/chapter-${chapter}/verse-${verse}`)} aria-label={compact ? accessibleLabel : undefined}>
  <span class="verse-ref">{chapter}:{verse}</span>
  {#if !compact}
    <span class="verse-copy"><strong>{translate(locale, 'ui.chapter')} {chapter} · {translate(locale, 'ui.verse')} {verse}</strong><small class:sanskrit-preview={previewLanguage === 'sa'} lang={preview ? previewLanguage : locale}>{preview || translate(locale, 'ui.contentPending')}</small></span>
  {:else if preview}
    <span class="verse-preview" lang={previewLanguage}>{preview}</span>
  {/if}
  <ArrowUpRight size={18} class="arrow" aria-hidden="true" />
</a>
<style>
  .verse-card { display:flex; align-items:center; gap:1rem; border-bottom:1px solid var(--border); padding:.95rem .2rem; color:inherit; text-decoration:none; transition:background var(--motion-fast),border-color var(--motion-fast); }
  .verse-card:focus-visible { border-color:var(--accent); }
  @media (hover:hover) { .verse-card:hover { background:var(--surface-highlight); } }
  .verse-ref { display:grid; min-width:3rem; min-height:3rem; place-items:center; border-radius:50%; color:var(--color-bronze); background:var(--surface-highlight); font-family:var(--font-display),Georgia,serif; font-size:.9rem; }
  .verse-copy { display:grid; gap:.12rem; flex:1; min-width:0; }
  strong { font-size:.94rem; font-weight:650; }
  small { overflow:hidden; color:var(--ink-muted); font-size:.78rem; line-height:1.45; text-overflow:ellipsis; }
  .sanskrit-preview { font-family:var(--font-sanskrit),serif; }
  .verse-preview { display:-webkit-box; min-width:0; flex:1; overflow:hidden; color:var(--ink-muted); font-size:.75rem; line-height:1.4; text-align:left; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-clamp:2; }
  .verse-preview[lang='sa'] { font-family:var(--font-sanskrit),serif; }
  .arrow { flex:0 0 auto; color:var(--color-bronze); }
  .verse-card--featured { border:1px solid var(--border); border-radius:var(--radius-md); padding:.85rem; }
  .verse-card--compact { justify-content:space-between; gap:.35rem; border:1px solid var(--border); border-radius:.7rem; padding:.55rem .65rem; background:var(--surface-raised); }
  .verse-card--compact .verse-ref { min-width:0; min-height:0; border-radius:0; color:var(--ink); background:transparent; font-size:.95rem; }
  .verse-card--compact :global(.arrow) { width:14px; height:14px; }
  @media (max-width:500px) { .verse-card { align-items:flex-start; } .verse-card--compact { align-items:center; } .verse-ref { min-width:2.65rem; min-height:2.65rem; } }
</style>
