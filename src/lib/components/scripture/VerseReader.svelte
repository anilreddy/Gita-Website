<script lang="ts">
  import SanskritVerse from './SanskritVerse.svelte';
  import TranslationPanel from './TranslationPanel.svelte';
  import type { ApiVerse } from '$lib/services/api';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import type { Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let chapter: number;
  export let verse: number;
  export let publishedVerse: ApiVerse | null = null;
</script>
<div class="reader-stack">
  <SanskritVerse {locale} sanskrit={publishedVerse?.sanskrit ?? null} transliteration={publishedVerse?.transliteration ?? null} emptyMessage={translate(locale, 'ui.contentPending')} />
  <TranslationPanel {locale} text={publishedVerse?.translation ?? null} source={publishedVerse?.source ?? null} />
  <section class="editorial-section"><h2>{translate(locale, 'ui.wordMeaning')}</h2><EmptyState compact title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} /></section>
  <section class="editorial-section"><h2>{translate(locale, 'ui.explanation')}</h2><EmptyState compact title={translate(locale, 'ui.notAvailable')} description={translate(locale, 'ui.contentUnavailable')} /></section>
  <section class="editorial-section"><h2>{translate(locale, 'ui.reflection')}</h2><p>{translate(locale, 'ui.contentPending')}</p></section>
  <p class="reference-note">{translate(locale, 'wisdom.referenceNote')} · {chapter}:{verse}</p>
</div>
<style>
  .reader-stack { display:grid; gap:1.5rem; }
  .editorial-section { display:grid; gap:.8rem; }
  .editorial-section h2 { margin:0; font:500 1.42rem/1.25 var(--font-display),Georgia,serif; }
  .editorial-section p { margin:0; color:var(--ink-muted); line-height:1.8; }
  .reference-note { margin:0; border-left:2px solid var(--color-gold); padding-left:.85rem; color:var(--ink-soft); font-size:.85rem; line-height:1.7; }
</style>
