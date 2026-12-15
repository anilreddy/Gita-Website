<script lang="ts">
  import { ArrowUpRight } from '@lucide/svelte';
  import type { Chapter } from '$lib/data/chapters';
  import { chapterDescription, chapterDisplayTitle } from '$lib/data/chapters';
  import { translate } from '$lib/i18n/messages';
  import { localizePath, type Locale } from '$lib/types/locale';
  export let chapter: Chapter;
  export let locale: Locale;
  export let compact = false;
</script>
<a class={`chapter-card ${compact ? 'chapter-card--compact' : ''}`} href={localizePath(locale, `/gita/chapter-${chapter.number}`)}>
  <div class="card-top"><span class="chapter-number">{String(chapter.number).padStart(2, '0')}</span><span class="chapter-count">{chapter.verseCount} {translate(locale, 'ui.verses')}</span></div>
  <div class="chapter-title-block">
    <p class="sanskrit-title" lang="sa">{chapter.sanskritTitle}</p>
    <h3>{chapterDisplayTitle(chapter, locale)}</h3>
    <p class="transliteration" lang="sa-Latn">{chapter.transliteration}</p>
  </div>
  {#if !compact}
    {#if chapterDescription(chapter, locale)}<p class="summary">{chapterDescription(chapter, locale)}</p>{:else}<p class="summary">{translate(locale, 'ui.summaryPending')}</p>{/if}
  {/if}
  <span class="card-action">{translate(locale, 'ui.readChapter')} <ArrowUpRight size={16} /></span>
</a>
<style>
  .chapter-card { position:relative; display:flex; min-height:18rem; flex-direction:column; border:1px solid var(--border); border-radius:var(--radius-card); padding:1.3rem; color:inherit; background:var(--surface-raised); text-decoration:none; transition:transform var(--motion-base) var(--motion-ease),box-shadow var(--motion-base),border-color var(--motion-base); }
  .chapter-card:focus-visible { border-color:var(--accent); }
  @media (hover: hover) { .chapter-card:hover { transform:translateY(-3px); border-color:var(--border-strong); box-shadow:var(--shadow-soft); } }
  .card-top { display:flex; justify-content:space-between; align-items:center; gap:.5rem; }
  .chapter-number { color:var(--color-bronze); font-family:var(--font-display),Georgia,serif; font-size:1.45rem; }
  .chapter-count { border-radius:999px; padding:.3rem .55rem; color:var(--ink-muted); background:var(--surface-sand); font-size:.68rem; font-weight:700; white-space:nowrap; }
  .chapter-title-block { min-width:0; margin:.8rem 0 .65rem; overflow-wrap:anywhere; }
  .sanskrit-title { margin:0 0 .25rem; color:var(--color-bronze); font-family:var(--font-sanskrit),serif; font-size:1.08rem; line-height:1.6; overflow-wrap:anywhere; }
  h3 { margin:0; font:650 1.22rem/1.28 var(--font-display),sans-serif; letter-spacing:-.035em; overflow-wrap:anywhere; }
  .transliteration { margin:.25rem 0 0; color:var(--ink-soft); font-size:.77rem; line-height:1.5; }
  .summary { margin:0 0 1.2rem; color:var(--ink-muted); font-size:.88rem; line-height:1.6; }
  .card-action { display:flex; align-items:center; gap:.35rem; margin-top:auto; color:var(--color-bronze); font-size:.84rem; font-weight:700; }
  .chapter-card--compact { min-height:15rem; }
  .chapter-card--compact h3 { font-size:1.15rem; }
  @media (prefers-reduced-motion:reduce) { .chapter-card:hover { transform:none; } }
</style>
