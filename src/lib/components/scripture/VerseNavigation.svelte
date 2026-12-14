<script lang="ts">
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import { localizePath, type Locale } from '$lib/types/locale';
  import { translate } from '$lib/i18n/messages';
  export let locale: Locale;
  export let previous: { chapter: number; verse: number } | null;
  export let next: { chapter: number; verse: number } | null;
</script>
<nav class="verse-nav" aria-label={translate(locale, 'ui.verseNavigation')}>
  {#if previous}<a class="prev" href={localizePath(locale, `/gita/chapter-${previous.chapter}/verse-${previous.verse}`)}><ArrowLeft size={16} /><span><small>{translate(locale, 'ui.previous')}</small><strong>{previous.chapter}:{previous.verse}</strong></span></a>{:else}<span></span>{/if}
  {#if next}<a class="next" href={localizePath(locale, `/gita/chapter-${next.chapter}/verse-${next.verse}`)}><span><small>{translate(locale, 'ui.next')}</small><strong>{next.chapter}:{next.verse}</strong></span><ArrowRight size={16} /></a>{/if}
</nav>
<style>
  .verse-nav { display:flex; justify-content:space-between; gap:1rem; margin:2.4rem 0; }
  a { display:flex; min-width:8rem; align-items:center; gap:.7rem; border:1px solid var(--border); border-radius:var(--radius-md); padding:.7rem .85rem; text-decoration:none; transition:border-color var(--motion-base),background var(--motion-base); }
  a:hover { border-color:var(--color-gold); background:var(--surface-highlight); }
  .next { text-align:right; }
  span:not(.prev span,.next span) { flex:1; }
  a span { display:grid; line-height:1.3; }
  small { color:var(--ink-soft); font-size:.72rem; }
  strong { color:var(--ink); font-size:.9rem; }
</style>
